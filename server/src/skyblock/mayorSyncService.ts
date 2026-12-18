import {
  parseHypixelElectionForMoltenForge,
  type MayorStatus,
} from '@skyblock-tracker/shared';
import type { TrackerDatabase } from '../db/database.js';
import type { ServerEventBus } from '../events/eventBus.js';

const ELECTION_URL = 'https://api.hypixel.net/v2/resources/skyblock/election';
const MAYOR_REFRESH_MS = 15 * 60 * 1000;
const REQUEST_TIMEOUT_MS = 10_000;

export class MayorSyncService {
  private timer: NodeJS.Timeout | null = null;
  private inFlight: Promise<MayorStatus> | null = null;

  constructor(
    private readonly db: TrackerDatabase,
    private readonly eventBus?: ServerEventBus,
    private readonly fetchFn: typeof fetch = fetch
  ) {}

  public start(): void {
    if (this.timer) return;
    const startupTimer = setTimeout(() => {
      void this.refreshIfStale();
    }, 1500);
    startupTimer.unref();

    this.timer = setInterval(() => {
      void this.refreshIfStale();
    }, MAYOR_REFRESH_MS);
    this.timer.unref();
  }

  public stop(): void {
    if (this.timer) {
      clearInterval(this.timer);
      this.timer = null;
    }
  }

  public async refreshIfStale(maxAgeMs = MAYOR_REFRESH_MS - 30_000): Promise<MayorStatus> {
    const current = this.db.getMayorStatus();
    if (current.checkedAt !== null && Date.now() - current.checkedAt < maxAgeMs) {
      return current;
    }
    return this.refreshNow();
  }

  public async refreshNow(): Promise<MayorStatus> {
    if (this.inFlight) return this.inFlight;
    const run = this.executeRefresh();
    this.inFlight = run;
    try {
      return await run;
    } finally {
      if (this.inFlight === run) {
        this.inFlight = null;
      }
    }
  }

  private async executeRefresh(): Promise<MayorStatus> {
    const prevStatus = this.db.getMayorStatus();
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

    try {
      const res = await this.fetchFn(ELECTION_URL, {
        headers: {
          'User-Agent': 'SkyBlockMiningTracker/1.0',
          Accept: 'application/json',
        },
        signal: controller.signal,
      });
      if (!res.ok) {
        return prevStatus;
      }

      const payload = (await res.json()) as unknown;
      const nextStatus = parseHypixelElectionForMoltenForge(payload, Date.now());
      this.db.saveMayorStatus(nextStatus);

      const settings = this.db.getSettings();
      let changed =
        prevStatus.moltenForgeDetected !== nextStatus.moltenForgeDetected ||
        prevStatus.mayorName !== nextStatus.mayorName ||
        prevStatus.source !== nextStatus.source;

      if (
        (settings.moltenForgeManualOverride === null || settings.moltenForgeManualOverride === undefined) &&
        settings.moltenForgeActive !== nextStatus.moltenForgeDetected
      ) {
        const updated = this.db.saveSettings({
          moltenForgeActive: nextStatus.moltenForgeDetected,
          moltenForgeManualOverride: null,
        });
        this.db.recalculateActiveForgeSlots(updated.quickForgeLevel, updated.moltenForgeActive);
        changed = true;
      }

      if (changed) {
        this.eventBus?.emitStateUpdated('mayor-sync');
      }

      return nextStatus;
    } catch {
      return prevStatus;
    } finally {
      clearTimeout(timeout);
    }
  }
}
