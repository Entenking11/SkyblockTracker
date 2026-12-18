import { describe, expect, it } from 'vitest';
import { getHotmPerk, hotmLevelCost, hotmUpgradeCost, HOTM_PERKS } from '../hotmCosts.js';

const perk = (id: string) => {
  const p = getHotmPerk(id);
  if (!p) throw new Error(id);
  return p;
};

describe('HotM perk costs (checked against the wiki tables)', () => {
  it('Mining Speed levels 2–10 cost 4,347 Mithril', () => {
    expect(hotmUpgradeCost(perk('mining_speed'), 1, 10)).toBe(4_347);
  });

  it('Quick Forge levels 2–9 cost 4,595 Mithril', () => {
    expect(hotmUpgradeCost(perk('forge_time'), 1, 9)).toBe(4_595);
  });

  it('Mining Master level 2 costs 59,049 Glacite', () => {
    expect(hotmLevelCost(perk('mining_master'), 2)).toBe(59_049);
  });

  it('level 1 is free (token) and nothing is charged past max or downwards', () => {
    const ms = perk('mining_speed');
    expect(hotmLevelCost(ms, 1)).toBe(0);
    expect(hotmUpgradeCost(ms, 0, 1)).toBe(0);
    expect(hotmUpgradeCost(ms, 51, 60)).toBe(0);
    expect(hotmUpgradeCost(ms, 20, 10)).toBe(0);
    expect(hotmUpgradeCost(ms, 10, 11)).toBe(12 ** 3);
  });

  it('has unique ids and sane data', () => {
    expect(new Set(HOTM_PERKS.map((p) => p.id)).size).toBe(HOTM_PERKS.length);
    for (const p of HOTM_PERKS) {
      expect(p.maxLevel).toBeGreaterThan(1);
      expect(p.tier).toBeGreaterThanOrEqual(1);
      expect(p.tier).toBeLessThanOrEqual(10);
    }
  });
});
