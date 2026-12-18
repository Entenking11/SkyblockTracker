import { activeGoalsKey, calculateTrackerView, localDayKey, type DailySnapshot } from '@skyblock-tracker/shared';
import type { TrackerDatabase } from '../db/database.js';

const MIN_INTERVAL_MS = 5 * 60_000;

/**
 * Writes today's row (progress of the active goals + powder totals) at most every few minutes.
 * Called from the state endpoint, so it runs whenever the app is open, linked or not.
 */
export class DailySnapshotRecorder {
  private lastWriteAt = 0;
  private lastDay = '';

  constructor(private readonly db: TrackerDatabase) {}

  public maybeRecord(now = Date.now()): void {
    const day = localDayKey(now);
    if (day === this.lastDay && now - this.lastWriteAt < MIN_INTERVAL_MS) return;
    try {
      this.db.upsertDailySnapshot(this.build(now, day));
      this.lastWriteAt = now;
      this.lastDay = day;
    } catch {
      // History is a nice-to-have; never let it break the state response.
    }
  }

  private build(now: number, day: string): DailySnapshot {
    const goals = this.db.getAllGoals();
    const calc = calculateTrackerView({
      goals,
      items: this.db.getAllItems(),
      recipes: this.db.getAllRecipes(),
      inventoryPool: this.db.getInventoryPool(),
      activeForgeSlots: this.db.getActiveForgeSlots(),
      settings: this.db.getSettings(),
      nowMs: now,
    });
    const mining = this.db.getMiningProfile();
    return {
      day,
      progressPct: calc.kpis.activeGoalsCount > 0 ? Math.round(calc.kpis.overallProgressPct * 10) / 10 : null,
      goalsKey: activeGoalsKey(goals),
      mithrilPowder: mining?.mithrilPowder?.total ?? null,
      gemstonePowder: mining?.gemstonePowder?.total ?? null,
      glacitePowder: mining?.glacitePowder?.total ?? null,
      updatedAt: now,
    };
  }
}
