import type { SyncStatus } from '@skyblock-tracker/shared';
import type { TrackerDatabase } from '../db/database.js';
import type { IconCache } from './iconCache.js';
import type { WikiImporter } from './wikiImporter.js';

const ONE_HOUR_MS = 60 * 60 * 1000;
const ONE_DAY_MS = 24 * ONE_HOUR_MS;
const ONE_WEEK_MS = 7 * ONE_DAY_MS;

export class SyncScheduler {
  private timer: NodeJS.Timeout | null = null;
  private running = false;

  constructor(
    private readonly db: TrackerDatabase,
    private readonly importer: WikiImporter,
    private readonly iconCache: IconCache
  ) {}

  public start(): void {
    if (this.timer) return;
    // Check periodically whether scheduled sync is due
    this.timer = setInterval(() => {
      void this.checkAndRunIfDue();
    }, ONE_HOUR_MS);
    this.timer.unref();
  }

  public stop(): void {
    if (this.timer) {
      clearInterval(this.timer);
      this.timer = null;
    }
  }

  public async checkAndRunIfDue(): Promise<void> {
    const settings = this.db.getSettings();
    if (settings.wikiSyncInterval === 'manual') return;

    const status = this.db.getSyncStatus();
    const intervalMs = settings.wikiSyncInterval === 'daily' ? ONE_DAY_MS : ONE_WEEK_MS;
    if (!status.lastWikiSyncAt || Date.now() - status.lastWikiSyncAt >= intervalMs) {
      await this.runSyncNow();
    }
  }

  public async runSyncNow(): Promise<SyncStatus> {
    if (this.running) {
      return this.db.getSyncStatus();
    }
    this.running = true;
    const prev = this.db.getSyncStatus();
    this.db.saveSyncStatus({
      ...prev,
      lastWikiSyncStatus: 'running',
      lastWikiSyncMessage: 'Synchronisiere Wiki-Rezepte und Icons...',
    });

    try {
      const durations = await this.importer.ensureForgeDurationsLoaded(true);

      // Refresh wiki-sourced non-manual root items that are used in goals or recipes
      const goals = this.db.getAllGoals();
      const goalItemIds = new Set(goals.map((g) => g.itemId));
      const recipes = this.db.getAllRecipes();
      const items = this.db.getAllItems();

      let refreshedRecipes = 0;
      for (const rec of recipes) {
        if (rec.source === 'wiki' && !rec.isManualOverride && goalItemIds.has(rec.itemId)) {
          const item = items.find((i) => i.id === rec.itemId);
          if (item) {
            try {
              const res = await this.importer.importFromUrlOrTitle(item.wikiTitle || item.name);
              refreshedRecipes += res.updatedRecipesCount;
            } catch {
              // Skip individual transient error
            }
          }
        }
      }

      // Cache any missing icons across all items (Armor of Divan, Gemstones, etc.)
      const cachedIcons = await this.iconCache.warmMissingIcons();

      const nextStatus: SyncStatus = {
        lastWikiSyncAt: Date.now(),
        lastWikiSyncStatus: 'ok',
        lastWikiSyncMessage: `${durations.size} Forge-Zeiten geprüft, ${refreshedRecipes} Wiki-Rezepte aktualisiert, ${cachedIcons} neue Icons gecacht.`,
      };
      this.db.saveSyncStatus(nextStatus);
      return nextStatus;
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Unbekannter Wiki-Fehler';
      const errStatus: SyncStatus = {
        lastWikiSyncAt: prev.lastWikiSyncAt,
        lastWikiSyncStatus: 'error',
        lastWikiSyncMessage: `Sync fehlgeschlagen: ${message}`,
      };
      this.db.saveSyncStatus(errStatus);
      return errStatus;
    } finally {
      this.running = false;
    }
  }
}
