import type { GoalItem } from './types.js';

/** One row per local day, overwritten during the day so it holds the day's last value. */
export interface DailySnapshot {
  day: string; // YYYY-MM-DD, local time
  /** Overall progress of the active goals, null when no goal was active. */
  progressPct: number | null;
  /** Identifies the set of active goals, so progress is only compared while the goals stay the same. */
  goalsKey: string;
  mithrilPowder: number | null;
  gemstonePowder: number | null;
  glacitePowder: number | null;
  updatedAt: number;
}

export const HISTORY_DAYS = 30;
/** Need progress on this many different days before a remaining-time estimate is shown. */
export const ESTIMATE_MIN_DAYS = 3;
const ESTIMATE_WINDOW_DAYS = 14;
const DAY_MS = 86_400_000;

export function localDayKey(ts: number): string {
  const d = new Date(ts);
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  return `${d.getFullYear()}-${mm}-${dd}`;
}

function dayIndex(day: string): number {
  const [y, m, d] = day.split('-').map(Number);
  return Math.round(Date.UTC(y, m - 1, d) / DAY_MS);
}

export function activeGoalsKey(goals: GoalItem[]): string {
  return goals
    .filter((g) => g.active !== false && !g.completed)
    .map((g) => `${g.itemId}:${g.quantity}:${g.upgradeOnly ? 1 : 0}:${g.targetRarity ?? ""}`)
    .sort()
    .join('|');
}

export interface ProgressEstimate {
  /** Progress points per day over the compared days. */
  pctPerDay: number;
  /** Days until 100 % at that pace. */
  remainingDays: number;
  basedOnDays: number;
}

/**
 * Rough remaining time: straight line from the oldest to the newest comparable day.
 * Comparable means the same active goals, within the last two weeks. No estimate
 * without enough days or without forward progress.
 */
export function estimateRemaining(history: DailySnapshot[]): ProgressEstimate | null {
  const sorted = [...history].filter((s) => s.progressPct !== null).sort((a, b) => a.day.localeCompare(b.day));
  const last = sorted[sorted.length - 1];
  if (!last || last.progressPct === null || last.progressPct >= 100) return null;
  const lastIdx = dayIndex(last.day);
  const run: DailySnapshot[] = [];
  for (let i = sorted.length - 1; i >= 0; i--) {
    const s = sorted[i];
    if (s.goalsKey !== last.goalsKey || lastIdx - dayIndex(s.day) > ESTIMATE_WINDOW_DAYS) break;
    run.unshift(s);
  }
  if (run.length < ESTIMATE_MIN_DAYS) return null;
  const first = run[0];
  const spanDays = lastIdx - dayIndex(first.day);
  const gained = (last.progressPct ?? 0) - (first.progressPct ?? 0);
  if (spanDays <= 0 || gained <= 0) return null;
  const pctPerDay = gained / spanDays;
  return { pctPerDay, remainingDays: (100 - last.progressPct) / pctPerDay, basedOnDays: run.length };
}
