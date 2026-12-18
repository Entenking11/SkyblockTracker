import type {
  RawSkyBlockArmorSlotItem,
  SkyBlockContainerItemInput,
  SkyBlockForgeProcessInput,
  SkyBlockMiningStatsInput,
  SkyBlockPetInput,
  SkyBlockProfileSummary,
} from '@skyblock-tracker/shared';

const ELITE_API_BASE = 'https://api.eliteskyblock.com';
const USER_AGENT = 'SkyBlockMiningTracker/1.0 (Local Desktop App)';
const REQUEST_TIMEOUT_MS = 12000;

export class ProfileApiError extends Error {
  constructor(
    message: string,
    public readonly code: 'not_found' | 'rate_limit' | 'timeout' | 'unreachable' | 'invalid_response',
    public readonly status?: number
  ) {
    super(message);
    this.name = 'ProfileApiError';
  }
}

async function fetchEliteJson<T>(endpointPath: string, timeoutMs = REQUEST_TIMEOUT_MS): Promise<T> {
  const url = `${ELITE_API_BASE}${endpointPath}`;
  const controller = new AbortController();
  const effectiveTimeout = Math.max(1_000, Math.min(REQUEST_TIMEOUT_MS, timeoutMs));
  const timeout = setTimeout(() => controller.abort(), effectiveTimeout);

  try {
    const res = await fetch(url, {
      headers: {
        'User-Agent': USER_AGENT,
        Accept: 'application/json',
      },
      signal: controller.signal,
    });

    if (res.status === 404) {
      throw new ProfileApiError('Spieler oder Profil nicht gefunden.', 'not_found', 404);
    }
    if (res.status === 429) {
      throw new ProfileApiError('API-Rate-Limit erreicht. Bitte in 1–2 Minuten erneut versuchen.', 'rate_limit', 429);
    }
    if (!res.ok) {
      throw new ProfileApiError(`SkyBlock-API Fehler (HTTP ${res.status}).`, 'unreachable', res.status);
    }

    return (await res.json()) as T;
  } catch (err) {
    if (err instanceof ProfileApiError) throw err;
    if (err instanceof Error && err.name === 'AbortError') {
      throw new ProfileApiError('Zeitüberschreitung beim Abrufen der SkyBlock-API.', 'timeout');
    }
    throw new ProfileApiError(
      err instanceof Error ? `SkyBlock-API nicht erreichbar: ${err.message}` : 'SkyBlock-API nicht erreichbar.',
      'unreachable'
    );
  } finally {
    clearTimeout(timeout);
  }
}

export interface SkyBlockProfileDataPayload {
  profileId: string;
  profileName: string;
  gameMode: string | null;
  inventoryApiEnabled: boolean;
  containersFetched?: boolean;
  containersIncomplete?: boolean;
  containerRateLimited?: boolean;
  apiLastUpdated?: number | null;
  apiLastDataChanged?: number | null;
  unchanged?: boolean;
  sackCounts: Record<string, number>;
  containerItems: SkyBlockContainerItemInput[];
  rawArmorItems: Record<string, RawSkyBlockArmorSlotItem> | null;
  rawWardrobeItems: Record<string, RawSkyBlockArmorSlotItem> | null;
  rawWardrobeMetadata: Record<string, unknown> | null;
  pets: SkyBlockPetInput[];
  miningStats: SkyBlockMiningStatsInput | null;
  forgeProcesses: SkyBlockForgeProcessInput[];
}

export class SkyBlockProfileClient {
  public async lookupProfiles(username: string): Promise<{
    uuid: string;
    username: string;
    profiles: SkyBlockProfileSummary[];
  }> {
    const cleaned = username.trim();
    if (!cleaned || !/^[a-zA-Z0-9_]{1,32}$/.test(cleaned)) {
      throw new ProfileApiError('Bitte gib einen gültigen Minecraft-Namen ein.', 'not_found');
    }

    const acc = await fetchEliteJson<any>(`/account/${encodeURIComponent(cleaned)}`);
    const uuid = String(acc?.id ?? '').trim();
    const resolvedName = String(acc?.name ?? cleaned).trim();
    if (!uuid) {
      throw new ProfileApiError(`Minecraft-Spieler „${cleaned}“ nicht gefunden.`, 'not_found');
    }

    const rawProfiles: any[] = Array.isArray(acc?.profiles) ? acc.profiles : [];
    const activeProfiles = rawProfiles.filter((p) => {
      if (p?.deleted) return false;
      if (Array.isArray(p?.members)) {
        return p.members.some((m: any) => m?.uuid === uuid && m?.active !== false);
      }
      return true;
    });

    const summaries: SkyBlockProfileSummary[] = activeProfiles.map((p) => ({
      profileId: String(p.profileId),
      profileName: String(p.profileName || p.cuteName || 'SkyBlock'),
      gameMode: p.gameMode ? String(p.gameMode) : null,
      selected: Boolean(p.selected),
    }));

    summaries.sort((a, b) => Number(b.selected) - Number(a.selected) || a.profileName.localeCompare(b.profileName));

    if (summaries.length === 0) {
      throw new ProfileApiError(`Keine aktiven SkyBlock-Profile für „${resolvedName}“ gefunden.`, 'not_found');
    }

    return {
      uuid,
      username: resolvedName,
      profiles: summaries,
    };
  }

  public async fetchCoopMembers(
    uuidOrUsername: string,
    profileId: string,
    selfUuid: string,
    fallbackUsername?: string
  ): Promise<Array<{ uuid: string; username: string }>> {
    const candidates = [uuidOrUsername.trim(), fallbackUsername?.trim()].filter(
      (v, idx, arr): v is string => Boolean(v) && arr.indexOf(v) === idx
    );

    let acc: any = null;
    for (const key of candidates) {
      try {
        acc = await fetchEliteJson<any>(`/account/${encodeURIComponent(key)}`);
        if (Array.isArray(acc?.profiles)) break;
      } catch {
        // Try fallback identifier if primary lookup fails
      }
    }

    const rawProfiles: any[] = Array.isArray(acc?.profiles) ? acc.profiles : [];
    const target = rawProfiles.find(
      (p) => !p?.deleted && String(p?.profileId ?? '').toLowerCase() === profileId.trim().toLowerCase()
    );
    if (!target || !Array.isArray(target.members)) return [];

    const normalizedSelf = selfUuid.trim().toLowerCase().replace(/-/g, '');
    const result: Array<{ uuid: string; username: string }> = [];
    const seen = new Set<string>();

    for (const m of target.members) {
      if (!m || m.active === false) continue;
      const mUuid = String(m.uuid ?? '').trim();
      const normUuid = mUuid.toLowerCase().replace(/-/g, '');
      if (!normUuid || normUuid === normalizedSelf || seen.has(normUuid)) continue;
      seen.add(normUuid);
      const mName = String(m.username ?? '').trim() || mUuid.slice(0, 8);
      result.push({ uuid: mUuid, username: mName });
    }

    return result;
  }

  public async fetchProfileData(
    uuid: string,
    profileId: string,
    options?: {
      containerDeadlineMs?: number;
      maxContainers?: number;
      concurrency?: number;
      includeContainers?: boolean;
      skipIfUnchanged?: {
        lastUpdated: number | null;
        lastDataChanged: number | null;
      };
    }
  ): Promise<SkyBlockProfileDataPayload> {
    const prof = await fetchEliteJson<any>(
      `/profile/${encodeURIComponent(uuid.trim())}/${encodeURIComponent(profileId.trim())}`
    );

    const inventoryApiEnabled = prof?.api?.inventories !== undefined ? Boolean(prof.api.inventories) : false;
    const apiLastUpdated =
      typeof prof?.lastUpdated === 'number' && Number.isFinite(prof.lastUpdated) ? prof.lastUpdated : null;
    const apiLastDataChanged =
      typeof prof?.lastDataChanged === 'number' && Number.isFinite(prof.lastDataChanged)
        ? prof.lastDataChanged
        : null;

    const prevUpdated = options?.skipIfUnchanged?.lastUpdated ?? null;
    const prevDataChanged = options?.skipIfUnchanged?.lastDataChanged ?? null;
    const isUnchangedByUpdated =
      apiLastUpdated !== null && prevUpdated !== null && apiLastUpdated === prevUpdated;
    const isUnchangedByData =
      apiLastDataChanged !== null &&
      prevDataChanged !== null &&
      apiLastDataChanged === prevDataChanged &&
      (apiLastUpdated === null || prevUpdated === null || apiLastUpdated >= prevUpdated);

    if (options?.skipIfUnchanged && (isUnchangedByUpdated || isUnchangedByData)) {
      return {
        profileId: String(prof?.profileId ?? profileId),
        profileName: String(prof?.profileName ?? ''),
        gameMode: prof?.gameMode ? String(prof.gameMode) : null,
        inventoryApiEnabled,
        containersFetched: false,
        containersIncomplete: false,
        containerRateLimited: false,
        apiLastUpdated,
        apiLastDataChanged,
        unchanged: true,
        sackCounts: {},
        containerItems: [],
        rawArmorItems: null,
        rawWardrobeItems: null,
        rawWardrobeMetadata: null,
        pets: [],
        miningStats: null,
        forgeProcesses: [],
      };
    }
    const sackCounts: Record<string, number> = {};
    if (prof?.sacks && typeof prof.sacks === 'object') {
      for (const [k, v] of Object.entries(prof.sacks)) {
        const num = Number(v);
        if (Number.isFinite(num) && num > 0) {
          sackCounts[k] = num;
        }
      }
    }

    const mining = prof?.stats?.mining ?? null;
    const miningStats: SkyBlockMiningStatsInput | null = mining
      ? {
          hotmLevel: typeof mining.hotmLevel === 'number' ? mining.hotmLevel : null,
          experience: typeof mining.experience === 'number' ? mining.experience : null,
          peakOfTheMountainLevel:
            typeof mining.peakOfTheMountainLevel === 'number' ? mining.peakOfTheMountainLevel : null,
          powder: mining.powder && typeof mining.powder === 'object' ? mining.powder : null,
          glacite: mining.glacite && typeof mining.glacite === 'object' ? mining.glacite : null,
          crystalHollowsLastAccess:
            typeof mining.crystalHollowsLastAccess === 'number' ? mining.crystalHollowsLastAccess : null,
          crystalNucleusRuns: typeof mining.crystalNucleusRuns === 'number' ? mining.crystalNucleusRuns : null,
          nodes: mining.nodes && typeof mining.nodes === 'object' ? mining.nodes : undefined,
          nodeToggles: mining.nodeToggles && typeof mining.nodeToggles === 'object' ? mining.nodeToggles : undefined,
        }
      : null;

    const forgeProcesses: SkyBlockForgeProcessInput[] = Array.isArray(mining?.forgeProcesses)
      ? mining.forgeProcesses
      : [];

    const pets: SkyBlockPetInput[] = Array.isArray(prof?.pets)
      ? prof.pets.map((p: any) => ({
          type: p?.type ? String(p.type) : null,
          tier: p?.tier ? String(p.tier) : null,
          level: typeof p?.level === 'number' ? p.level : null,
        }))
      : [];

    const containerItems: SkyBlockContainerItemInput[] = [];
    const seenUuids = new Set<string>();
    let rawArmorItems: Record<string, RawSkyBlockArmorSlotItem> | null = null;
    let rawWardrobeItems: Record<string, RawSkyBlockArmorSlotItem> | null = null;
    let rawWardrobeMetadata: Record<string, unknown> | null = null;
    const includeContainers = options?.includeContainers !== false;
    let containersFetched = false;
    let containersIncomplete = false;
    let containerRateLimited = false;

    if (includeContainers && inventoryApiEnabled && Array.isArray(prof?.inventories)) {
      containersFetched = true;
      const PRIORITY_ORDER = [
        'inventory',
        'ender_chest',
        'personal_vault',
        'armor',
        'equipment',
        'equipment_wardrobe',
        'talisman_bag',
        'wardrobe',
      ];
      const relevantContainers = prof.inventories
        .filter((inv: any) => {
          const name = String(inv?.name ?? '').toLowerCase();
          return (
            inv?.id &&
            (PRIORITY_ORDER.includes(name) || name.startsWith('backpack_'))
          );
        })
        .sort((a: any, b: any) => {
          const nameA = String(a?.name ?? '').toLowerCase();
          const nameB = String(b?.name ?? '').toLowerCase();
          const idxA = PRIORITY_ORDER.indexOf(nameA);
          const idxB = PRIORITY_ORDER.indexOf(nameB);
          if (idxA !== -1 || idxB !== -1) {
            if (idxA === -1) return 1;
            if (idxB === -1) return -1;
            return idxA - idxB;
          }
          const numA = Number(nameA.replace('backpack_', '')) || 0;
          const numB = Number(nameB.replace('backpack_', '')) || 0;
          return numA - numB;
        });

      const maxContainers = options?.maxContainers ?? relevantContainers.length;
      const selectedContainers = relevantContainers.slice(0, maxContainers);
      const concurrency = Math.max(1, options?.concurrency ?? 6);
      const containerDeadline = Date.now() + (options?.containerDeadlineMs ?? 12_000);
      let rateLimited = false;

      for (let i = 0; i < selectedContainers.length; i += concurrency) {
        const remainingMs = containerDeadline - Date.now();
        if (rateLimited || remainingMs <= 150) {
          containersIncomplete = true;
          break;
        }
        const chunk = selectedContainers.slice(i, i + concurrency);
        const settled = await Promise.allSettled(
          chunk.map(async (inv: any) => {
            const invData = await fetchEliteJson<any>(
              `/profile/${encodeURIComponent(uuid.trim())}/${encodeURIComponent(profileId.trim())}/inventories/${encodeURIComponent(String(inv.id))}`,
              remainingMs
            );
            const rawItems = invData?.items;
            const list: any[] = Array.isArray(rawItems)
              ? rawItems
              : rawItems && typeof rawItems === 'object'
                ? Object.values(rawItems)
                : [];
            return {
              containerName: String(inv?.name ?? '').toLowerCase(),
              rawItemsMap: rawItems && typeof rawItems === 'object' && !Array.isArray(rawItems) ? rawItems : null,
              metadata: invData?.metadata && typeof invData.metadata === 'object' ? invData.metadata : null,
              list,
            };
          })
        );

        for (const outcome of settled) {
          if (outcome.status === 'rejected') {
            containersIncomplete = true;
            const reason = outcome.reason;
            if (reason instanceof ProfileApiError && reason.code === 'rate_limit') {
              rateLimited = true;
              containerRateLimited = true;
            }
            continue;
          }
          const { containerName, rawItemsMap, metadata, list } = outcome.value;
          if (containerName === 'armor' && rawItemsMap) {
            rawArmorItems = rawItemsMap;
          } else if (containerName === 'wardrobe' && rawItemsMap) {
            rawWardrobeItems = rawItemsMap;
            rawWardrobeMetadata = metadata;
          }

          for (const slotItem of list) {
            if (!slotItem || typeof slotItem !== 'object') continue;
            const itemUuid = slotItem.uuid ? String(slotItem.uuid).trim() : null;
            if (itemUuid) {
              if (seenUuids.has(itemUuid)) continue;
              seenUuids.add(itemUuid);
            }
            const skyblockId = slotItem.skyblockId ? String(slotItem.skyblockId) : null;
            const count = Number(slotItem.count ?? 0);
            const name = slotItem.name ? String(slotItem.name) : null;
            if ((skyblockId || name) && Number.isFinite(count) && count > 0) {
              const upperId = skyblockId ? skyblockId.toUpperCase() : '';
              const isDrillLike = upperId.includes('_DRILL') || upperId === 'DIVAN_DRILL';
              containerItems.push(
                isDrillLike
                  ? {
                      skyblockId,
                      count,
                      name,
                      uuid: itemUuid,
                      lore: Array.isArray(slotItem.lore) ? slotItem.lore.map(String) : null,
                      enchantments:
                        slotItem.enchantments && typeof slotItem.enchantments === 'object'
                          ? slotItem.enchantments
                          : null,
                      attributes:
                        slotItem.attributes && typeof slotItem.attributes === 'object'
                          ? slotItem.attributes
                          : null,
                      gems: slotItem.gems && typeof slotItem.gems === 'object' ? slotItem.gems : null,
                    }
                  : { skyblockId, count, name, uuid: itemUuid }
              );
            }
          }
        }
      }
    }

    return {
      profileId: String(prof?.profileId ?? profileId),
      profileName: String(prof?.profileName ?? ''),
      gameMode: prof?.gameMode ? String(prof.gameMode) : null,
      inventoryApiEnabled,
      containersFetched,
      containersIncomplete,
      containerRateLimited,
      apiLastUpdated,
      apiLastDataChanged,
      unchanged: false,
      sackCounts,
      containerItems,
      rawArmorItems,
      rawWardrobeItems,
      rawWardrobeMetadata,
      pets,
      miningStats,
      forgeProcesses,
    };
  }
}
