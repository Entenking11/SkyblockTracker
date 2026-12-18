import { describe, expect, it } from 'vitest';
import { activeGoalsKey, estimateRemaining, localDayKey, type DailySnapshot } from '../history.js';
import type { GoalItem } from '../types.js';

const snap = (day: string, progressPct: number | null, goalsKey = 'a'): DailySnapshot => ({
  day,
  progressPct,
  goalsKey,
  mithrilPowder: null,
  gemstonePowder: null,
  glacitePowder: null,
  updatedAt: 0,
});

describe('daily history', () => {
  it('builds local day keys', () => {
    expect(localDayKey(new Date(2026, 0, 5, 23, 59).getTime())).toBe('2026-01-05');
  });

  it('keys goals by what is active, not by order', () => {
    const g = (itemId: string, quantity: number, extra: Partial<GoalItem> = {}) => ({ itemId, quantity, upgradeOnly: false, ...extra }) as GoalItem;
    expect(activeGoalsKey([g('b', 1), g('a', 2)])).toBe(activeGoalsKey([g('a', 2), g('b', 1)]));
    expect(activeGoalsKey([g('a', 2), g('c', 1, { active: false })])).toBe('a:2:0:');
  });

  it('gives no estimate with fewer than three days', () => {
    expect(estimateRemaining([snap('2026-01-01', 10), snap('2026-01-02', 20)])).toBeNull();
  });

  it('extrapolates the pace of the comparable days', () => {
    const est = estimateRemaining([snap('2026-01-01', 10), snap('2026-01-03', 20), snap('2026-01-05', 30)]);
    expect(est?.pctPerDay).toBe(5);
    expect(est?.remainingDays).toBe(14);
    expect(est?.basedOnDays).toBe(3);
  });

  it('ignores days before the goals changed', () => {
    const history = [snap('2026-01-01', 80, 'old'), snap('2026-01-02', 10), snap('2026-01-03', 12)];
    expect(estimateRemaining(history)).toBeNull();
    expect(estimateRemaining([...history, snap('2026-01-04', 16)])?.pctPerDay).toBe(3);
  });

  it('gives no estimate without progress or when done', () => {
    expect(estimateRemaining([snap('2026-01-01', 30), snap('2026-01-02', 30), snap('2026-01-03', 29)])).toBeNull();
    expect(estimateRemaining([snap('2026-01-01', 90), snap('2026-01-02', 95), snap('2026-01-03', 100)])).toBeNull();
  });
});
