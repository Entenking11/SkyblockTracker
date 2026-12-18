import { describe, expect, it } from 'vitest';
import { calculateTrackerView, getForgeSlotRemainingSec } from '../calculator.js';
import { applyQuickForge, formatDurationDe, getQuickForgeReduction } from '../forgeTime.js';
import { DEFAULT_SETTINGS, SEED_ITEMS, SEED_RECIPES } from '../seedData.js';
import type { ActiveForgeSlot, GoalItem } from '../types.js';

describe('forge time, quick forge, dependencies & recommendations', () => {
  it('computes exact SkyBlock Quick Forge reduction curve', () => {
    expect(getQuickForgeReduction(0)).toBe(0);
    expect(getQuickForgeReduction(1)).toBeCloseTo(0.105, 5);
    expect(getQuickForgeReduction(10)).toBeCloseTo(0.15, 5);
    expect(getQuickForgeReduction(19)).toBeCloseTo(0.195, 5);
    expect(getQuickForgeReduction(20)).toBeCloseTo(0.3, 5);

    // 10 hours = 36,000s -> -30% = 25,200s (7 hours)
    expect(applyQuickForge(36000, 20)).toBe(25200);
    expect(formatDurationDe(25200)).toBe('7Std');
  });

  it('models dependency chains sequentially even when multiple slots are free', () => {
    // 1x Golden Plate depends on 1x Refined Diamond (8h -> 5.6h at QF 20) + Golden Plate (6h -> 4.2h at QF 20)
    // Realistic min remaining MUST be 5.6h + 4.2h = 9.8h = 35,280s, NOT max(5.6h, 4.2h)!
    const goal: GoalItem = {
      id: 'g_gp',
      listId: 'l1',
      itemId: 'golden_plate',
      quantity: 1,
      upgradeOnly: false,
      completed: false,
      completedAt: null,
      sortOrder: 0,
    };

    const res = calculateTrackerView({
      goals: [goal],
      items: SEED_ITEMS,
      recipes: SEED_RECIPES,
      inventoryPool: {},
      activeForgeSlots: [],
      settings: { ...DEFAULT_SETTINGS, quickForgeLevel: 20, unlockedForgeSlots: 5 },
    });

    expect(res.kpis.realisticMinRemainingSec).toBe(35280);
    expect(res.kpis.totalSequentialRemainingSec).toBe(35280);
  });

  it('schedules independent jobs in parallel across unlocked slots and prioritizes critical path', () => {
    // 5x Refined Mithril (6h -> 4.2h = 15,120s each)
    const goal: GoalItem = {
      id: 'g_rm',
      listId: 'l1',
      itemId: 'refined_mithril',
      quantity: 5,
      upgradeOnly: false,
      completed: false,
      completedAt: null,
      sortOrder: 0,
    };

    const res5Slots = calculateTrackerView({
      goals: [goal],
      items: SEED_ITEMS,
      recipes: SEED_RECIPES,
      inventoryPool: { mithril: 200000 },
      activeForgeSlots: [],
      settings: { ...DEFAULT_SETTINGS, quickForgeLevel: 20, unlockedForgeSlots: 5 },
    });

    // All 5 run in parallel -> 15,120s realistic vs 75,600s sequential
    expect(res5Slots.kpis.realisticMinRemainingSec).toBe(15120);
    expect(res5Slots.kpis.totalSequentialRemainingSec).toBe(75600);

    // With 2 slots -> 3 waves -> 3 * 15,120 = 45,360s
    const res2Slots = calculateTrackerView({
      goals: [goal],
      items: SEED_ITEMS,
      recipes: SEED_RECIPES,
      inventoryPool: { mithril: 200000 },
      activeForgeSlots: [],
      settings: { ...DEFAULT_SETTINGS, quickForgeLevel: 20, unlockedForgeSlots: 2 },
    });
    expect(res2Slots.kpis.realisticMinRemainingSec).toBe(45360);
  });

  it('accounts for active running forge slots and recommends ready bottleneck steps first', () => {
    const goal: GoalItem = {
      id: 'g_mp',
      listId: 'l1',
      itemId: 'mithril_plate',
      quantity: 1,
      upgradeOnly: false,
      completed: false,
      completedAt: null,
      sortOrder: 0,
    };

    const now = 1_000_000;
    const activeSlot: ActiveForgeSlot = {
      id: 's1',
      slotNumber: 1,
      itemId: 'refined_diamond',
      quantity: 1,
      startedAt: now,
      endsAt: now + 3600 * 1000, // 1h remaining
      baseDurationSec: 28800,
      effectiveDurationSec: 20160,
      quickForgeLevel: 20,
      notified: false,
    };

    const res = calculateTrackerView({
      goals: [goal],
      items: SEED_ITEMS,
      recipes: SEED_RECIPES,
      inventoryPool: {
        mithril: 200000, // enough for Refined Mithril
        titanium: 5000,  // enough for Refined Titanium
      },
      activeForgeSlots: [activeSlot],
      settings: { ...DEFAULT_SETTINGS, quickForgeLevel: 20, unlockedForgeSlots: 5 },
      nowMs: now,
    });

    // Both Refined Mithril & Refined Titanium can be forged now; Refined Titanium has longer duration (8.4h vs 4.2h)
    expect(res.recommendations.length).toBeGreaterThanOrEqual(2);
    expect(res.recommendations[0].itemId).toBe('refined_titanium');
    expect(res.kpis.activeSlotsCount).toBe(1);
  });

  it('supports up to 7 parallel Forge slots (1 wave at 7 slots vs 2 waves at 5 slots)', () => {
    const goal: GoalItem = {
      id: 'g_rm7',
      listId: 'l1',
      itemId: 'refined_mithril',
      quantity: 7,
      upgradeOnly: false,
      completed: false,
      completedAt: null,
      sortOrder: 0,
    };

    const res7 = calculateTrackerView({
      goals: [goal],
      items: SEED_ITEMS,
      recipes: SEED_RECIPES,
      inventoryPool: { mithril: 300000 },
      activeForgeSlots: [],
      settings: { ...DEFAULT_SETTINGS, quickForgeLevel: 20, unlockedForgeSlots: 7 },
    });
    expect(res7.kpis.realisticMinRemainingSec).toBe(15120);

    const res5 = calculateTrackerView({
      goals: [goal],
      items: SEED_ITEMS,
      recipes: SEED_RECIPES,
      inventoryPool: { mithril: 300000 },
      activeForgeSlots: [],
      settings: { ...DEFAULT_SETTINGS, quickForgeLevel: 20, unlockedForgeSlots: 5 },
    });
    expect(res5.kpis.realisticMinRemainingSec).toBe(30240);
  });

  it('stacks Mayor Cole Molten Forge (-25%) multiplicatively with Quick Forge', () => {
    // 10h = 36,000s; Quick Forge 20 (30%) * Molten Forge (25%) => 0.70 * 0.75 = 0.525 (-47.5%) -> 18,900s (5h 15m)
    expect(applyQuickForge(36000, 20, true)).toBe(18900);
    expect(formatDurationDe(18900)).toBe('5Std 15Min');
    // 18h Mithril Plate => 18h * 0.70 * 0.75 = 9h 27m (34,020s)
    expect(applyQuickForge(18 * 3600, 20, true)).toBe(34020);
    expect(formatDurationDe(34020)).toBe('9Std 27Min');
  });

  it('computes exact remaining time from persisted UTC timestamps for expired and running offline Forge slots', () => {
    const now = 10_000_000_000;
    const expiredSlot: ActiveForgeSlot = {
      id: 'slot_expired',
      slotNumber: 1,
      itemId: 'refined_titanium',
      quantity: 1,
      startedAt: now - 50_000 * 1000,
      endsAt: now - 120 * 1000, // Finished 2 minutes ago while offline
      baseDurationSec: 43200,
      effectiveDurationSec: 30240,
      quickForgeLevel: 20,
      notified: false,
    };
    const runningSlot: ActiveForgeSlot = {
      id: 'slot_running',
      slotNumber: 2,
      itemId: 'refined_titanium',
      quantity: 1,
      startedAt: now - 10_800 * 1000, // Started 3h ago while offline
      endsAt: now + 3600 * 1000, // 1h remaining
      baseDurationSec: 43200,
      effectiveDurationSec: 14400,
      quickForgeLevel: 20,
      notified: false,
    };

    expect(getForgeSlotRemainingSec(expiredSlot, now)).toBe(0);
    expect(getForgeSlotRemainingSec(runningSlot, now)).toBe(3600);

    const goal: GoalItem = {
      id: 'g_rt_off',
      listId: 'l1',
      itemId: 'refined_titanium',
      quantity: 2,
      upgradeOnly: false,
      completed: false,
      completedAt: null,
      sortOrder: 0,
    };

    const res = calculateTrackerView({
      goals: [goal],
      items: SEED_ITEMS,
      recipes: SEED_RECIPES,
      inventoryPool: {},
      activeForgeSlots: [expiredSlot, runningSlot],
      settings: { ...DEFAULT_SETTINGS, unlockedForgeSlots: 2 },
      nowMs: now,
    });

    expect(res.kpis.realisticMinRemainingSec).toBe(3600);
  });
});
