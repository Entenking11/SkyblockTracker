import {
  aggregateSkyBlockInventory,
  deriveMaxForgeSlots,
  extractMiningPetsFromProfile,
  extractMiningProfileStats,
  extractQuickForgeLevel,
  extractSyncedDrills,
  extractWardrobeSets,
  getPetPoolKey,
  mapSkyBlockIdToTrackerItemId,
  isPowderItemId,
  mergeSyncedInventoryPool,
  MINING_PETS,
  parseSkyBlockForgeProcesses,
  PET_TYPE_TO_TRACKER_ID,
  resolveRawPoolKey,
  type CoopMemberSnapshot,
  type ProfileSyncMode,
  type ProfileSyncStatus,
  type SkyBlockForgeProcessInput,
  type SkyBlockProfileSummary,
} from '@skyblock-tracker/shared';
import { normalizeWikiKey } from '../wiki/wikitextParser.js';

/** Elite reports lastUpdated in seconds; accept milliseconds too in case that ever changes. */
function apiSecondsToMs(value: number | null | undefined): number | null {
  if (typeof value !== 'number' || !Number.isFinite(value) || value <= 0) return null;
  return value > 1e12 ? value : value * 1000;
}

/** Hypixel IDs whose in-game name is not just the ID in title case. */
const FORGE_ID_NAME_ALIASES: Record<string, string> = {
  DIVAN_PENDANT: 'Pendant of Divan',
  DWARVEN_METAL: 'Dwarven Metal Talisman',
  POWER_RELIC: 'Relic of Power',
};
import type { TrackerDatabase } from '../db/database.js';
import type { ServerEventBus } from '../events/eventBus.js';
import { getLastKnownMinecraftRunning, isMinecraftRunningLocally } from './minecraftProcessDetector.js';
import { ProfileApiError, SkyBlockProfileClient } from './profileClient.js';

// The free Elite API re-reads a profile from Hypixel only every few minutes (≈10 min observed).
// We learn that rhythm from `lastUpdated` and probe densely right when the next refresh is due,
// so new data shows up within seconds of reaching the API instead of up to a minute later.
const CHECK_TICK_MS = 10 * 1000;
const AUTO_SYNC_INTERVAL_MS = 60 * 1000;
const IDLE_AUTO_SYNC_INTERVAL_MS = 5 * 60 * 1000;
const DEFAULT_ACTIVE_API_INTERVAL_MS = 3 * 60 * 1000;
const MIN_API_INTERVAL_MS = 60 * 1000;
const MAX_API_INTERVAL_MS = 10 * 60 * 1000;
const API_REFRESH_BUFFER_MS = 3 * 1000;
const UNCHANGED_RETRY_ACTIVE_MS = 20 * 1000;
const UNCHANGED_RETRY_IDLE_MS = 60 * 1000;
const FOCUS_SYNC_COOLDOWN_MS = 45 * 1000;
const COOP_CACHE_TTL_MS = 180 * 1000;
const SYNC_STALE_LOCK_MS = 45 * 1000;
const CONTAINER_RATE_LIMIT_COOLDOWN_MS = 120 * 1000;

const EN_API_ERRORS: Partial<Record<ProfileApiError['code'], string>> = {
  not_found: 'Player or SkyBlock profile not found.',
  rate_limit: 'API rate limit reached. Please try again in 1–2 minutes.',
  timeout: 'Request timed out while contacting SkyBlock API.',
};

interface ApiSyncClockState {
  lastApiUpdatedSec: number | null;
  lastApiDataChangedSec: number | null;
  observedApiIntervalMs: number | null;
  lastSyncHadFullContainers: boolean;
  nextScheduledProbeAt: number | null;
}

export type SyncNowOverride = {
  uuid?: string;
  username?: string;
  profileId?: string;
  profileName?: string;
  profileGameMode?: string;
  syncMode?: ProfileSyncMode;
  isAutoSync?: boolean;
  lightMode?: boolean;
};

export class ProfileSyncService {
  private timer: NodeJS.Timeout | null = null;
  private activeSyncPromise: Promise<ProfileSyncStatus> | null = null;
  private activeSyncKey: string | null = null;
  private runningStartedAt = 0;
  private pendingOverride: SyncNowOverride | null = null;
  private containerRateLimitedUntil = 0;
  private lastMinecraftRunning: boolean | null = null;
  private lastFocusCheckAt = 0;
  private readonly coopCache = new Map<string, { snapshot: CoopMemberSnapshot; fetchedAt: number }>();
  private readonly apiClockByProfile = new Map<string, ApiSyncClockState>();

  constructor(
    private readonly db: TrackerDatabase,
    private readonly client: SkyBlockProfileClient = new SkyBlockProfileClient(),
    private readonly eventBus?: ServerEventBus,
    private readonly isMinecraftRunningFn: (forceRefresh?: boolean) => Promise<boolean> = isMinecraftRunningLocally
  ) {}

  /**
   * The Forge can hold items the tracker has no definition for (e.g. Amber Necklace, Sapphire Cloak,
   * Jade Belt, Amethyst Gauntlet). Instead of dropping those jobs, register the item with its Forge
   * duration from the wiki's Forge table so the slot shows up with a correct timer.
   * Returns true when anything was added or updated.
   */
  private registerUnknownForgeItems(processes: SkyBlockForgeProcessInput[]): boolean {
    if (!processes.length) return false;
    const items = this.db.getAllItems();
    const knownIds = new Set(items.map((it) => it.id));
    const recipesById = new Map(this.db.getAllRecipes().map((r) => [r.itemId, r]));
    let durations: ReturnType<TrackerDatabase['getForgeDurationsMap']> | null = null;
    let changed = false;

    for (const proc of processes) {
      const rawId = String(proc.id ?? '').trim();
      if (!/^[A-Z0-9_:]+$/i.test(rawId)) continue;
      if (mapSkyBlockIdToTrackerItemId(rawId, null, knownIds)) continue;

      const itemId = rawId.toLowerCase().replace(/[^a-z0-9_]/g, '_');
      const guessedName =
        FORGE_ID_NAME_ALIASES[rawId.toUpperCase()] ??
        itemId
          .split('_')
          .filter(Boolean)
          .map((w) => w[0].toUpperCase() + w.slice(1))
          .join(' ');
      durations ??= this.db.getForgeDurationsMap();
      const wikiEntry = durations.get(normalizeWikiKey(guessedName));
      const name = wikiEntry?.itemName ?? guessedName;
      const forgeTimeSec = wikiEntry?.forgeTimeSec ?? 0;
      const now = Date.now();

      if (!knownIds.has(itemId)) {
        this.db.upsertItem({
          id: itemId,
          name,
          wikiTitle: name,
          wikiUrl: `https://hypixelskyblock.minecraft.wiki/w/${encodeURIComponent(name.replace(/ /g, '_'))}`,
          category: 'gear',
          rarity: 'rare',
          compressionFamily: null,
          compressionTier: null,
          baseUnits: 1,
          iconFile: null,
          updatedAt: now,
        });
        knownIds.add(itemId);
        changed = true;
      }
      const existing = recipesById.get(itemId);
      if (!existing || (existing.forgeTimeSec <= 0 && forgeTimeSec > 0)) {
        const rec = {
          itemId,
          recipeType: 'forge' as const,
          forgeTimeSec,
          outputQty: 1,
          upgradesFrom: null,
          hotmReq: null,
          ingredients: existing?.ingredients ?? [],
          source: 'wiki' as const,
          isManualOverride: false,
          updatedAt: now,
        };
        this.db.upsertRecipe(rec);
        recipesById.set(itemId, rec);
        changed = true;
      }
    }
    return changed;
  }

  public start(): void {
    if (this.timer) return;
    const initTimer = setTimeout(() => {
      void this.refreshMinecraftStatus();
    }, 1_000);
    initTimer.unref();

    this.timer = setInterval(() => {
      void this.checkAndRunAutoSync();
    }, CHECK_TICK_MS);
    this.timer.unref();
  }

  private getEffectiveIntervalMs(clock: ApiSyncClockState | undefined, isActiveMode: boolean): number {
    if (clock?.observedApiIntervalMs !== null && clock?.observedApiIntervalMs !== undefined) {
      return isActiveMode
        ? clock.observedApiIntervalMs
        : Math.max(IDLE_AUTO_SYNC_INTERVAL_MS, clock.observedApiIntervalMs);
    }
    return isActiveMode ? DEFAULT_ACTIVE_API_INTERVAL_MS : IDLE_AUTO_SYNC_INTERVAL_MS;
  }

  private computeNextAlignedCheckAt(
    profileKey: string,
    isActiveMode: boolean,
    fallbackIntervalMs: number,
    lastSyncAt: number | null
  ): number {
    const clock = this.apiClockByProfile.get(profileKey);
    if (clock?.nextScheduledProbeAt !== null && clock?.nextScheduledProbeAt !== undefined) {
      return clock.nextScheduledProbeAt;
    }
    if (clock?.lastApiUpdatedSec !== null && clock?.lastApiUpdatedSec !== undefined) {
      const effectiveInterval = this.getEffectiveIntervalMs(clock, isActiveMode);
      const aligned = clock.lastApiUpdatedSec * 1000 + effectiveInterval + API_REFRESH_BUFFER_MS;
      if (lastSyncAt && aligned <= lastSyncAt) {
        return lastSyncAt + (isActiveMode ? UNCHANGED_RETRY_ACTIVE_MS : UNCHANGED_RETRY_IDLE_MS);
      }
      return aligned;
    }
    return lastSyncAt ? lastSyncAt + fallbackIntervalMs : Date.now() + fallbackIntervalMs;
  }

  private updateApiClock(
    profileKey: string,
    apiLastUpdated: number | null | undefined,
    apiLastDataChanged: number | null | undefined,
    hasFullContainers: boolean | null
  ): { state: ApiSyncClockState; apiUpdatedAdvanced: boolean } {
    const prev = this.apiClockByProfile.get(profileKey) ?? {
      lastApiUpdatedSec: null,
      lastApiDataChangedSec: null,
      observedApiIntervalMs: null,
      lastSyncHadFullContainers: false,
      nextScheduledProbeAt: null,
    };

    let apiUpdatedAdvanced = false;
    let observedApiIntervalMs = prev.observedApiIntervalMs;
    let nextLastApiUpdatedSec = prev.lastApiUpdatedSec;

    if (typeof apiLastUpdated === 'number' && Number.isFinite(apiLastUpdated)) {
      if (prev.lastApiUpdatedSec !== null && apiLastUpdated > prev.lastApiUpdatedSec) {
        apiUpdatedAdvanced = true;
        const deltaMs = (apiLastUpdated - prev.lastApiUpdatedSec) * 1000;
        observedApiIntervalMs = Math.max(MIN_API_INTERVAL_MS, Math.min(MAX_API_INTERVAL_MS, deltaMs));
      }
      nextLastApiUpdatedSec = apiLastUpdated;
    }

    const nextLastApiDataChangedSec =
      typeof apiLastDataChanged === 'number' && Number.isFinite(apiLastDataChanged)
        ? apiLastDataChanged
        : prev.lastApiDataChangedSec;

    const next: ApiSyncClockState = {
      lastApiUpdatedSec: nextLastApiUpdatedSec,
      lastApiDataChangedSec: nextLastApiDataChangedSec,
      observedApiIntervalMs,
      lastSyncHadFullContainers:
        hasFullContainers !== null ? hasFullContainers : prev.lastSyncHadFullContainers,
      nextScheduledProbeAt: prev.nextScheduledProbeAt,
    };
    this.apiClockByProfile.set(profileKey, next);
    return { state: next, apiUpdatedAdvanced };
  }

  private async refreshMinecraftStatus(): Promise<void> {
    const settings = this.db.getSettings();
    if (!settings.skyblockAutoSync || !settings.skyblockUuid || !settings.skyblockProfileId) {
      return;
    }
    if (settings.skyblockAdaptiveAutoSync === false) return;
    const prev = this.lastMinecraftRunning;
    const running = await this.isMinecraftRunningFn(true);
    this.lastMinecraftRunning = running;
    if (prev !== running) {
      this.eventBus?.emitStateUpdated('profile-sync');
    }
  }

  public getRuntimeProfileSyncStatus(): ProfileSyncStatus {
    const base = this.db.getProfileSyncStatus();
    const settings = this.db.getSettings();
    const linked = Boolean(settings.skyblockUuid && settings.skyblockProfileId);
    const mcRunning = this.lastMinecraftRunning ?? getLastKnownMinecraftRunning();

    if (!linked || !settings.skyblockAutoSync) {
      return {
        ...base,
        autoSyncMode: 'off',
        minecraftRunning: mcRunning,
        nextAutoSyncAt: null,
      };
    }

    const isAdaptive = settings.skyblockAdaptiveAutoSync !== false;
    const mode: 'active_1m' | 'standby_5m' = !isAdaptive || mcRunning === true ? 'active_1m' : 'standby_5m';
    const intervalMs = mode === 'active_1m' ? AUTO_SYNC_INTERVAL_MS : IDLE_AUTO_SYNC_INTERVAL_MS;
    const profileKey = `${settings.skyblockUuid.trim()}:${settings.skyblockProfileId.trim()}`;
    const nextAutoSyncAt = this.computeNextAlignedCheckAt(
      profileKey,
      mode === 'active_1m',
      intervalMs,
      base.lastProfileSyncAt
    );

    return {
      ...base,
      autoSyncMode: mode,
      minecraftRunning: mcRunning,
      nextAutoSyncAt,
    };
  }

  public stop(): void {
    if (this.timer) {
      clearInterval(this.timer);
      this.timer = null;
    }
  }

  public async lookupProfiles(username: string): Promise<{
    uuid: string;
    username: string;
    profiles: SkyBlockProfileSummary[];
  }> {
    return this.client.lookupProfiles(username);
  }

  public async checkAndRunAutoSync(options?: { fromFocus?: boolean }): Promise<void> {
    const settings = this.db.getSettings();
    if (!settings.skyblockAutoSync || !settings.skyblockUuid || !settings.skyblockProfileId) {
      return;
    }

    const now = Date.now();
    if (options?.fromFocus) {
      if (now - this.lastFocusCheckAt < FOCUS_SYNC_COOLDOWN_MS) {
        return;
      }
      this.lastFocusCheckAt = now;
    }

    const lastSyncAt = this.db.getProfileSyncStatus().lastProfileSyncAt ?? 0;
    const profileKey = `${settings.skyblockUuid.trim()}:${settings.skyblockProfileId.trim()}`;

    if (settings.skyblockAdaptiveAutoSync !== false) {
      const prevMc = this.lastMinecraftRunning;
      const mcRunning = await this.isMinecraftRunningFn(Boolean(options?.fromFocus));
      const mcJustStarted = prevMc === false && mcRunning;
      this.lastMinecraftRunning = mcRunning;

      const nextCheckAt = this.computeNextAlignedCheckAt(
        profileKey,
        mcRunning,
        mcRunning ? AUTO_SYNC_INTERVAL_MS : IDLE_AUTO_SYNC_INTERVAL_MS,
        lastSyncAt || null
      );

      if (!mcJustStarted && now < nextCheckAt) {
        if (prevMc !== mcRunning) {
          this.eventBus?.emitStateUpdated('profile-sync');
        }
        return;
      }

      await this.syncNow({ isAutoSync: true, lightMode: !mcRunning });
      return;
    }

    const nextCheckAt = this.computeNextAlignedCheckAt(profileKey, true, AUTO_SYNC_INTERVAL_MS, lastSyncAt || null);
    if (now < nextCheckAt) {
      return;
    }
    await this.syncNow({ isAutoSync: true, lightMode: false });
  }

  public async syncNow(override?: SyncNowOverride): Promise<ProfileSyncStatus> {
    const settings = this.db.getSettings();
    const uuid = (override?.uuid ?? settings.skyblockUuid).trim();
    const profileId = (override?.profileId ?? settings.skyblockProfileId).trim();
    const requestKey = `${uuid}:${profileId}`;

    if (this.activeSyncPromise && Date.now() - this.runningStartedAt < SYNC_STALE_LOCK_MS) {
      if (uuid && profileId && requestKey !== this.activeSyncKey) {
        // Queue switch to the newly selected profile so it runs immediately next
        this.pendingOverride = { ...override, uuid, profileId };
        await this.activeSyncPromise.catch(() => {});
        const queued = this.pendingOverride;
        if (queued) {
          this.pendingOverride = null;
          return this.syncNow(queued);
        }
      }
      return this.activeSyncPromise;
    }

    const runPromise = this.executeSync(override);
    this.activeSyncPromise = runPromise;
    this.activeSyncKey = requestKey;
    try {
      return await runPromise;
    } finally {
      if (this.activeSyncPromise === runPromise) {
        this.activeSyncPromise = null;
        this.activeSyncKey = null;
      }
    }
  }

  private async executeSync(override?: SyncNowOverride): Promise<ProfileSyncStatus> {
    const settings = this.db.getSettings();
    const lang = settings.language === 'en' ? 'en' : 'de';

    const uuid = (override?.uuid ?? settings.skyblockUuid).trim();
    const profileId = (override?.profileId ?? settings.skyblockProfileId).trim();
    const syncMode: ProfileSyncMode = override?.syncMode ?? settings.skyblockSyncMode ?? 'replace';

    if (!uuid || !profileId) {
      const msg =
        lang === 'en'
          ? 'Please load and select a SkyBlock profile first.'
          : 'Bitte zuerst einen Minecraft-Namen und ein SkyBlock-Profil wählen.';
      const errStatus: ProfileSyncStatus = {
        ...this.db.getProfileSyncStatus(),
        lastProfileSyncStatus: 'error',
        lastProfileSyncMessage: msg,
      };
      this.db.saveProfileSyncStatus(errStatus);
      this.eventBus?.emitStateUpdated('profile-sync');
      return errStatus;
    }

    const isAutoSync = Boolean(override?.isAutoSync);
    const isLightMode = Boolean(override?.lightMode);
    const profileKey = `${uuid}:${profileId}`;
    const existingClock = this.apiClockByProfile.get(profileKey);

    this.runningStartedAt = Date.now();
    const prev = this.db.getProfileSyncStatus();
    if (!isAutoSync) {
      this.db.saveProfileSyncStatus({
        ...prev,
        lastProfileSyncStatus: 'running',
        lastProfileSyncMessage:
          lang === 'en' ? 'Syncing SkyBlock profile...' : 'Synchronisiere SkyBlock-Profil...',
      });
    }

    try {
      const skipContainers = isLightMode || (isAutoSync && Date.now() < this.containerRateLimitedUntil);
      const canSkipIfUnchanged =
        isAutoSync &&
        existingClock !== undefined &&
        (existingClock.lastApiUpdatedSec !== null || existingClock.lastApiDataChangedSec !== null) &&
        (isLightMode || existingClock.lastSyncHadFullContainers);

      const data = await this.client.fetchProfileData(uuid, profileId, {
        containerDeadlineMs: isAutoSync ? 10_000 : 12_000,
        concurrency: isAutoSync ? 4 : 6,
        includeContainers: !skipContainers,
        skipIfUnchanged: canSkipIfUnchanged
          ? {
              lastUpdated: existingClock.lastApiUpdatedSec,
              lastDataChanged: existingClock.lastApiDataChangedSec,
            }
          : undefined,
      });
      if (data.containerRateLimited) {
        this.containerRateLimitedUntil = Date.now() + CONTAINER_RATE_LIMIT_COOLDOWN_MS;
      }

      const dataChangedUnchanged =
        typeof data.apiLastDataChanged === 'number' &&
        existingClock?.lastApiDataChangedSec === data.apiLastDataChanged &&
        (isLightMode || Boolean(existingClock?.lastSyncHadFullContainers));

      if (isAutoSync && (data.unchanged || dataChangedUnchanged)) {
        const { state: updatedClock, apiUpdatedAdvanced } = this.updateApiClock(
          profileKey,
          data.apiLastUpdated,
          data.apiLastDataChanged,
          null
        );
        if (apiUpdatedAdvanced && updatedClock.lastApiUpdatedSec !== null) {
          const effectiveInterval = this.getEffectiveIntervalMs(updatedClock, !isLightMode);
          updatedClock.nextScheduledProbeAt =
            updatedClock.lastApiUpdatedSec * 1000 + effectiveInterval + API_REFRESH_BUFFER_MS;
        } else {
          updatedClock.nextScheduledProbeAt =
            Date.now() + (isLightMode ? UNCHANGED_RETRY_IDLE_MS : UNCHANGED_RETRY_ACTIVE_MS);
        }
        const freshAt = apiSecondsToMs(data.apiLastUpdated);
        if (freshAt !== null && freshAt !== prev.dataUpdatedAt) {
          const touched = { ...prev, dataUpdatedAt: freshAt };
          this.db.saveProfileSyncStatus(touched);
          this.eventBus?.emitStateUpdated('profile-sync');
          return touched;
        }
        return prev;
      }
      this.registerUnknownForgeItems(data.forgeProcesses);
      const items = this.db.getAllItems();
      const recipes = this.db.getAllRecipes();
      const itemsById = new Map(items.map((it) => [it.id, it]));
      const recipesById = new Map(recipes.map((r) => [r.itemId, r]));

      // 1. HotM Quick Forge level (0..20)
      const detectedQuickForge = extractQuickForgeLevel(data.miningStats);
      const effectiveQuickForge = detectedQuickForge ?? settings.quickForgeLevel;

      // 2. Active Forge slots & HotM/Powder stats from profile
      const existingSlots = this.db.getActiveForgeSlots();
      const parsedSlots = parseSkyBlockForgeProcesses({
        rawProcesses: data.forgeProcesses,
        items,
        recipes,
        quickForgeLevel: effectiveQuickForge,
        moltenForgeActive: settings.moltenForgeActive,
        existingSlots,
      });
      const miningProfile = extractMiningProfileStats(data.miningStats, parsedSlots);
      const derivedUnlockedSlots = deriveMaxForgeSlots({
        hotmLevel: miningProfile?.hotmLevel ?? null,
        potmLevel: miningProfile?.potmLevel ?? null,
        activeSlots: parsedSlots,
      });

      const maxSlotNum = parsedSlots.reduce((m, s) => Math.max(m, s.slotNumber), 0);
      const hasAuthoritativeHotm =
        typeof miningProfile?.hotmLevel === 'number' && Number.isFinite(miningProfile.hotmLevel);
      const nextUnlockedSlots = hasAuthoritativeHotm
        ? Math.max(maxSlotNum, derivedUnlockedSlots)
        : Math.max(settings.unlockedForgeSlots, maxSlotNum, derivedUnlockedSlots);

      // 3. Inventory + EnderChest + Backpacks + Armor/Equipment + Sacks + Pets + Powder
      const { syncedPool, poolBreakdown, sackManagedKeys } = aggregateSkyBlockInventory({
        sackCounts: data.sackCounts,
        containerItems: data.containerItems,
        pets: data.pets,
        items,
        recipes,
      });

      const hasFullContainerSnapshot =
        data.inventoryApiEnabled && data.containersFetched !== false && !data.containersIncomplete;

      const { state: syncedClock } = this.updateApiClock(
        profileKey,
        data.apiLastUpdated,
        data.apiLastDataChanged,
        !isLightMode ? hasFullContainerSnapshot : null
      );
      syncedClock.nextScheduledProbeAt = null;
      const managedKeys = new Set<string>(Object.keys(syncedPool));
      if (hasFullContainerSnapshot) {
        for (const it of items) {
          if (isPowderItemId(it.id)) continue;
          const rec = recipesById.get(it.id);
          const isForgedOrGear = rec?.recipeType === 'forge' || it.category === 'forged' || it.category === 'gear';
          if (isForgedOrGear) {
            managedKeys.add(it.id);
          } else {
            managedKeys.add(resolveRawPoolKey(it.id, itemsById).baseItemId);
          }
        }
      } else {
        for (const k of sackManagedKeys) {
          managedKeys.add(k);
        }
        for (const petTrackerId of Object.values(PET_TYPE_TO_TRACKER_ID)) {
          managedKeys.add(petTrackerId);
        }
      }
      for (const petDef of Object.values(MINING_PETS)) {
        managedKeys.add(petDef.itemId);
        for (const rarity of petDef.rarities) {
          managedKeys.add(getPetPoolKey(petDef.itemId, rarity));
        }
      }
      if (miningProfile?.mithrilPowder) {
        syncedPool.mithril_powder = miningProfile.mithrilPowder.total;
        managedKeys.add('mithril_powder');
      }
      if (miningProfile?.gemstonePowder) {
        syncedPool.gemstone_powder = miningProfile.gemstonePowder.total;
        managedKeys.add('gemstone_powder');
      }

      const currentPool = this.db.getInventoryPool();
      const effectiveMergeMode: ProfileSyncMode =
        hasFullContainerSnapshot || !data.inventoryApiEnabled ? syncMode : 'max';
      const mergedPool = mergeSyncedInventoryPool({
        currentPool,
        syncedPool,
        mode: effectiveMergeMode,
        managedKeys,
        recipes,
      });

      const knownIds = new Set(items.map((it) => it.id));
      const wardrobeSets =
        hasFullContainerSnapshot || data.rawArmorItems || data.rawWardrobeItems
          ? extractWardrobeSets({
              armorItems: data.rawArmorItems,
              wardrobeItems: data.rawWardrobeItems,
              wardrobeMetadata: data.rawWardrobeMetadata,
              knownItemIds: knownIds,
            })
          : null;
      const syncedDrills = hasFullContainerSnapshot
        ? extractSyncedDrills({
            containerItems: data.containerItems,
            items,
          })
        : null;

      // Persist all synced state atomically
      this.db.transaction(() => {
        for (const key of Object.keys(currentPool)) {
          if (!(key in mergedPool)) {
            this.db.setPoolQuantity(key, 0);
          }
        }
        if (effectiveMergeMode === 'replace') {
          for (const key of managedKeys) {
            if (!(key in mergedPool)) {
              this.db.setPoolQuantity(key, 0);
            }
          }
        }
        for (const [itemId, qty] of Object.entries(mergedPool)) {
          this.db.setPoolQuantity(itemId, qty);
        }

        this.db.replaceActiveForgeSlots(parsedSlots);
        // A partial snapshot (sacks only) would show a misleading split, so keep the last full one.
        if (hasFullContainerSnapshot) {
          this.db.savePoolBreakdown(poolBreakdown);
        }
        if (wardrobeSets !== null) {
          this.db.saveWardrobeSets(wardrobeSets);
        }
        if (syncedDrills !== null) {
          this.db.saveSyncedDrills(syncedDrills);
        }
        this.db.saveMiningProfile(miningProfile);

        const settingsPatch: Record<string, unknown> = {
          skyblockUuid: uuid,
          skyblockProfileId: profileId,
          skyblockProfileName: override?.profileName ?? data.profileName ?? settings.skyblockProfileName,
          skyblockProfileGameMode: override?.profileGameMode ?? data.gameMode ?? settings.skyblockProfileGameMode ?? '',
        };
        if (override?.username) settingsPatch.skyblockUsername = override.username;
        if (detectedQuickForge !== null) settingsPatch.quickForgeLevel = detectedQuickForge;
        if (
          hasAuthoritativeHotm
            ? Math.min(7, nextUnlockedSlots) !== settings.unlockedForgeSlots
            : nextUnlockedSlots > settings.unlockedForgeSlots
        ) {
          settingsPatch.unlockedForgeSlots = Math.min(7, Math.max(1, nextUnlockedSlots));
        }
        this.db.saveSettings(settingsPatch);
      });

      // 4. Parallel Co-op members sync via Promise.allSettled + short cache & timeout protection
      // Skipped in lightweight idle mode so background idle sync stays strictly 1 HTTP request.
      if (!isLightMode) {
        try {
          const lookupName = override?.username ?? settings.skyblockUsername;
          const otherMembers = await this.client.fetchCoopMembers(uuid, profileId, uuid, lookupName);
        if (otherMembers.length === 0) {
          this.db.saveCoopMembers([]);
        } else {
          const existingByUuid = new Map(this.db.getCoopMembers().map((m) => [m.uuid, m]));
          const capped = otherMembers.slice(0, 8);
          const now = Date.now();

          const settled = await Promise.allSettled(
            capped.map(async (member): Promise<CoopMemberSnapshot> => {
              const cacheKey = `${profileId}:${member.uuid}`;
              const cached = this.coopCache.get(cacheKey);
              if (cached && now - cached.fetchedAt < COOP_CACHE_TTL_MS) {
                return cached.snapshot;
              }

              const mData = await this.client.fetchProfileData(member.uuid, profileId, {
                containerDeadlineMs: 6_000,
                maxContainers: 10,
                concurrency: 4,
              });
              const mQuickForge = extractQuickForgeLevel(mData.miningStats);
              const addedForgeItems = this.registerUnknownForgeItems(mData.forgeProcesses);
              const mSlots = parseSkyBlockForgeProcesses({
                rawProcesses: mData.forgeProcesses,
                items: addedForgeItems ? this.db.getAllItems() : items,
                recipes: addedForgeItems ? this.db.getAllRecipes() : recipes,
                quickForgeLevel: mQuickForge ?? 0,
                moltenForgeActive: settings.moltenForgeActive,
              });
              const mPets = extractMiningPetsFromProfile(mData.pets, knownIds);
              const mMiningProfile = extractMiningProfileStats(mData.miningStats, mSlots);
              const mMaxForgeSlots = deriveMaxForgeSlots({
                hotmLevel: mMiningProfile?.hotmLevel ?? null,
                potmLevel: mMiningProfile?.potmLevel ?? null,
                activeSlots: mSlots,
              });
              const mAgg = aggregateSkyBlockInventory({
                sackCounts: mData.sackCounts,
                containerItems: mData.containerItems,
                pets: mData.pets,
                items,
                recipes,
              });
              const snapshot: CoopMemberSnapshot = {
                uuid: member.uuid,
                username: member.username,
                inventoryApiEnabled: mData.inventoryApiEnabled,
                quickForgeLevel: mQuickForge,
                maxForgeSlots: mMaxForgeSlots,
                miningProfile: mMiningProfile,
                activeForgeSlots: mSlots,
                pets: mPets,
                inventoryPool: mAgg.syncedPool,
                syncedAt: Date.now(),
              };
              this.coopCache.set(cacheKey, { snapshot, fetchedAt: Date.now() });
              return snapshot;
            })
          );

          const snapshots: CoopMemberSnapshot[] = capped.map((member, idx) => {
            const outcome = settled[idx];
            if (outcome?.status === 'fulfilled') {
              return outcome.value;
            }
            const cached = this.coopCache.get(`${profileId}:${member.uuid}`);
            if (cached) return cached.snapshot;
            const prevMember = existingByUuid.get(member.uuid);
            if (prevMember) return prevMember;
            return {
              uuid: member.uuid,
              username: member.username,
              inventoryApiEnabled: false,
              quickForgeLevel: null,
              activeForgeSlots: [],
              pets: [],
              inventoryPool: {},
              syncedAt: Date.now(),
            };
          });

          this.db.saveCoopMembers(snapshots);
        }
        } catch {
          // Preserve previous Co-op snapshot if member lookup transiently fails
        }
      }

      const syncedItemsCount = Object.values(syncedPool).filter((v) => v > 0).length;
      const msg = data.inventoryApiEnabled
        ? lang === 'en'
          ? `Synced: ${syncedItemsCount} items, ${parsedSlots.length} Forge slots${detectedQuickForge !== null ? `, Quick Forge Lv. ${detectedQuickForge}` : ''}.`
          : `Synchronisiert: ${syncedItemsCount} Items, ${parsedSlots.length} Forge-Slots${detectedQuickForge !== null ? `, Quick Forge Lv. ${detectedQuickForge}` : ''}.`
        : lang === 'en'
          ? `Synced Sacks & Forge (${parsedSlots.length} slots), but Inventory API is disabled in-game (SkyBlock Menu → Settings → API Settings → Inventory API).`
          : `Sacks & Forge (${parsedSlots.length} Slots) synchronisiert, aber Inventory-API ist im Spiel deaktiviert (SkyBlock Menu → Settings → API Settings → Inventory API).`;

      const okStatus: ProfileSyncStatus = {
        lastProfileSyncAt: Date.now(),
        lastProfileSyncStatus: 'ok',
        lastProfileSyncMessage: msg,
        inventoryApiEnabled: data.inventoryApiEnabled,
        syncedItemsCount,
        syncedForgeSlotsCount: parsedSlots.length,
        syncedQuickForgeLevel: detectedQuickForge,
        dataUpdatedAt: apiSecondsToMs(data.apiLastUpdated) ?? prev.dataUpdatedAt ?? null,
        lastErrorKind: null,
      };
      this.db.saveProfileSyncStatus(okStatus);
      this.eventBus?.emitStateUpdated('profile-sync');
      return okStatus;
    } catch (err) {
      let msg: string;
      if (err instanceof ProfileApiError) {
        // German messages come straight from the client; English ones are mapped here.
        msg =
          lang === 'en'
            ? (EN_API_ERRORS[err.code] ?? `Could not reach SkyBlock API: ${err.message}`)
            : err.message;
      } else {
        const detail = err instanceof Error ? err.message : lang === 'en' ? 'Unknown error' : 'Unbekannter Fehler';
        msg = lang === 'en' ? `Sync failed: ${detail}` : `Sync fehlgeschlagen: ${detail}`;
      }

      const errStatus: ProfileSyncStatus = {
        ...prev,
        lastProfileSyncStatus: 'error',
        lastProfileSyncMessage: msg,
        lastErrorKind: err instanceof ProfileApiError && err.code === 'rate_limit' ? 'rate_limit' : 'other',
      };
      this.db.saveProfileSyncStatus(errStatus);
      this.eventBus?.emitStateUpdated('profile-sync');
      return errStatus;
    }
  }
}
