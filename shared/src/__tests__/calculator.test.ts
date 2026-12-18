import { describe, expect, it } from 'vitest';
import {
  calculateGoalCompletionPreview,
  calculateTrackerView,
} from '../calculator.js';
import {
  buildDivanArmorPresetGoals,
  DEFAULT_SETTINGS,
  SEED_ITEMS,
  SEED_RECIPES,
} from '../seedData.js';
import type { GoalItem } from '../types.js';

describe('recursive recipe resolution, shared pool & goal completion', () => {
  it('calculates exact DR-X655 raw totals from scratch vs upgradeOnly from DR-X555', () => {
    const fullGoal: GoalItem = {
      id: 'g1',
      listId: 'l1',
      itemId: 'titanium_drill_dr_x655',
      quantity: 1,
      upgradeOnly: false,
      completed: false,
      completedAt: null,
      sortOrder: 0,
    };

    const fullRes = calculateTrackerView({
      goals: [fullGoal],
      items: SEED_ITEMS,
      recipes: SEED_RECIPES,
      inventoryPool: {},
      activeForgeSlots: [],
      settings: DEFAULT_SETTINGS,
    });

    const fullTitanium = fullRes.rawMaterials.find((m) => m.itemId === 'titanium');
    const fullMithril = fullRes.rawMaterials.find((m) => m.itemId === 'mithril');
    const fullRefTi = fullRes.forgeSteps.find((f) => f.itemId === 'refined_titanium');
    // 8 + 12 + 16 + 32 = 68 direct + (5 + 10 + 10 = 25) from Mithril Plates = 93 Refined Titanium = 238,080 Titanium
    expect(fullRefTi?.required).toBe(93);
    expect(fullTitanium?.requiredBase).toBe(238080);
    expect(fullMithril?.requiredBase).toBe(3404800);

    const upgGoal: GoalItem = { ...fullGoal, upgradeOnly: true };
    const upgRes = calculateTrackerView({
      goals: [upgGoal],
      items: SEED_ITEMS,
      recipes: SEED_RECIPES,
      inventoryPool: {},
      activeForgeSlots: [],
      settings: DEFAULT_SETTINGS,
    });

    const upgRefTi = upgRes.forgeSteps.find((f) => f.itemId === 'refined_titanium');
    const upgTitanium = upgRes.rawMaterials.find((m) => m.itemId === 'titanium');
    // 32 direct + 10 from Mithril Plates = 42 Refined Titanium = 107,520 Titanium
    expect(upgRefTi?.required).toBe(42);
    expect(upgTitanium?.requiredBase).toBe(107520);
  });

  it('aggregates multiple active lists against the shared pool without double counting', () => {
    const divanSpecs = buildDivanArmorPresetGoals({
      pieces: { helmet: true, chestplate: true, leggings: true, boots: true },
      chambers: 20,
      gemstones: {
        jade: { quality: 'perfect', count: 8 },
        amber: { quality: 'none', count: 0 },
        topaz: { quality: 'none', count: 0 },
      },
    });

    const goals: GoalItem[] = divanSpecs.map((spec, idx) => ({
      id: `div_${idx}`,
      listId: idx < 4 ? 'list_armor' : 'list_gems',
      itemId: spec.itemId,
      quantity: spec.quantity,
      upgradeOnly: false,
      completed: false,
      completedAt: null,
      sortOrder: idx,
    }));

    const res = calculateTrackerView({
      goals,
      items: SEED_ITEMS,
      recipes: SEED_RECIPES,
      inventoryPool: { divan_fragment: 10 },
      activeForgeSlots: [],
      settings: DEFAULT_SETTINGS,
    });

    const divanFrag = res.rawMaterials.find((m) => m.itemId === 'divan_fragment');
    expect(divanFrag?.requiredBase).toBe(24);
    expect(divanFrag?.missingBase).toBe(14);
    expect(divanFrag?.usedBy.length).toBe(4);
    const mixture = res.forgeSteps.find((f) => f.itemId === 'gemstone_mixture');
    // 4 armor pieces * 10 = 40 + 20 chambers * 1 = 20 -> 60 Gemstone Mixtures
    expect(mixture?.required).toBe(60);
    expect(mixture?.usedBy.some((u) => u.listId === 'list_armor')).toBe(true);
    expect(mixture?.usedBy.some((u) => u.listId === 'list_gems')).toBe(true);
  });

  it('credits owned forged parts and running forge slots toward raw materials when enabled', () => {
    const goal: GoalItem = {
      id: 'g_ti',
      listId: 'l1',
      itemId: 'mithril_plate',
      quantity: 1,
      upgradeOnly: false,
      completed: false,
      completedAt: null,
      sortOrder: 0,
    };

    const withCredit = calculateTrackerView({
      goals: [goal],
      items: SEED_ITEMS,
      recipes: SEED_RECIPES,
      inventoryPool: { refined_titanium: 1 },
      activeForgeSlots: [],
      settings: { ...DEFAULT_SETTINGS, countFinishedPartsTowardRaw: true },
    });

    const tiWith = withCredit.rawMaterials.find((m) => m.itemId === 'titanium');
    expect(tiWith?.creditedFromPartsBase).toBe(2560);
    expect(tiWith?.missingBase).toBe(0);

    const withoutCredit = calculateTrackerView({
      goals: [goal],
      items: SEED_ITEMS,
      recipes: SEED_RECIPES,
      inventoryPool: { refined_titanium: 1 },
      activeForgeSlots: [],
      settings: { ...DEFAULT_SETTINGS, countFinishedPartsTowardRaw: false },
    });

    const tiWithout = withoutCredit.rawMaterials.find((m) => m.itemId === 'titanium');
    expect(tiWithout?.creditedFromPartsBase).toBe(0);
    expect(tiWithout?.missingBase).toBe(2560);
  });

  it('computes goal completion preview deductions consuming forged parts first', () => {
    const goal: GoalItem = {
      id: 'g_x355',
      listId: 'l1',
      itemId: 'titanium_drill_dr_x355',
      quantity: 1,
      upgradeOnly: false,
      completed: false,
      completedAt: null,
      sortOrder: 0,
    };

    const preview = calculateGoalCompletionPreview(goal, SEED_ITEMS, SEED_RECIPES, {
      fuel_canister: 1,
      titanium: 30000,
    });

    const fuelDed = preview.deductions.find((d) => d.itemId === 'fuel_canister');
    const coalDed = preview.deductions.find((d) => d.itemId === 'coal');
    const tiDed = preview.deductions.find((d) => d.itemId === 'titanium');

    expect(fuelDed?.amount).toBe(1);
    expect(coalDed).toBeUndefined(); // Fuel canister already covered coal!
    expect(tiDed?.amount).toBe(8 * 2560);
  });

  it('resolves Amber-Polished Drill Engine and Titanium Relic chains (full vs upgradeOnly)', () => {
    const relicFull = calculateTrackerView({
      goals: [
        {
          id: 'g_relic',
          listId: 'l1',
          itemId: 'titanium_relic',
          quantity: 1,
          upgradeOnly: false,
          completed: false,
          completedAt: null,
          sortOrder: 0,
        },
      ],
      items: SEED_ITEMS,
      recipes: SEED_RECIPES,
      inventoryPool: {},
      activeForgeSlots: [],
      settings: DEFAULT_SETTINGS,
    });
    // 2 + 6 + 12 + 20 = 40 Refined Titanium
    expect(relicFull.forgeSteps.find((f) => f.itemId === 'refined_titanium')?.required).toBe(40);

    const relicUpgrade = calculateTrackerView({
      goals: [
        {
          id: 'g_relic_u',
          listId: 'l1',
          itemId: 'titanium_relic',
          quantity: 1,
          upgradeOnly: true,
          completed: false,
          completedAt: null,
          sortOrder: 0,
        },
      ],
      items: SEED_ITEMS,
      recipes: SEED_RECIPES,
      inventoryPool: {},
      activeForgeSlots: [],
      settings: DEFAULT_SETTINGS,
    });
    expect(relicUpgrade.forgeSteps.find((f) => f.itemId === 'refined_titanium')?.required).toBe(20);

    const engineFull = calculateTrackerView({
      goals: [
        {
          id: 'g_eng',
          listId: 'l1',
          itemId: 'amber_polished_drill_engine',
          quantity: 1,
          upgradeOnly: false,
          completed: false,
          completedAt: null,
          sortOrder: 0,
        },
      ],
      items: SEED_ITEMS,
      recipes: SEED_RECIPES,
      inventoryPool: {},
      activeForgeSlots: [],
      settings: DEFAULT_SETTINGS,
    });
    // 2 + 2 + 5 + 5 + 5 = 19 Drill Motors, 4 + 8 + 16 = 28 Precursor Apparatus, 16 + 32 = 48 Plasma
    expect(engineFull.forgeSteps.find((f) => f.itemId === 'drill_motor')?.required).toBe(19);
    expect(engineFull.rawMaterials.find((m) => m.itemId === 'precursor_apparatus')?.requiredBase).toBe(28);
    expect(engineFull.rawMaterials.find((m) => m.itemId === 'plasma')?.requiredBase).toBe(48);
  });

  it('excludes paused goals (active: false) from totals while counting active goals', () => {
    const res = calculateTrackerView({
      goals: [
        {
          id: 'g_act',
          listId: 'l1',
          itemId: 'refined_titanium',
          quantity: 1,
          upgradeOnly: false,
          active: true,
          completed: false,
          completedAt: null,
          sortOrder: 0,
        },
        {
          id: 'g_paused',
          listId: 'l1',
          itemId: 'refined_mithril',
          quantity: 1,
          upgradeOnly: false,
          active: false,
          completed: false,
          completedAt: null,
          sortOrder: 1,
        },
      ],
      items: SEED_ITEMS,
      recipes: SEED_RECIPES,
      inventoryPool: {},
      activeForgeSlots: [],
      settings: DEFAULT_SETTINGS,
    });

    expect(res.rawMaterials.some((m) => m.itemId === 'titanium')).toBe(true);
    expect(res.rawMaterials.some((m) => m.itemId === 'mithril')).toBe(false);
    expect(res.kpis.activeGoalsCount).toBe(1);
  });

  it('reports 0% progress and activeGoalsCount=0 when no active goals exist, and uses updated DEFAULT_SETTINGS', () => {
    expect(DEFAULT_SETTINGS.unlockedForgeSlots).toBe(2);
    expect(DEFAULT_SETTINGS.notificationsEnabled).toBe(true);
    expect(DEFAULT_SETTINGS.minimizeToTrayOnClose).toBe(true);
    expect(DEFAULT_SETTINGS.language).toBe('de');

    const emptyRes = calculateTrackerView({
      goals: [],
      items: SEED_ITEMS,
      recipes: SEED_RECIPES,
      inventoryPool: {},
      activeForgeSlots: [],
      settings: DEFAULT_SETTINGS,
    });
    expect(emptyRes.kpis.activeGoalsCount).toBe(0);
    expect(emptyRes.kpis.overallProgressPct).toBe(0);
  });

  it('keeps forged items (e.g. refined_diamond) separate from craftable raw blocks in Forge recommendations and sets preferredTierId', () => {
    const goal: GoalItem = {
      id: 'g_rd_sep',
      listId: 'l1',
      itemId: 'golden_plate',
      quantity: 2,
      upgradeOnly: false,
      completed: false,
      completedAt: null,
      sortOrder: 0,
    };

    // User owns 1 finished Refined Diamond, 0 raw diamonds.
    // Still needs 1 more Refined Diamond -> should NOT think 1x Refined Diamond can be forged from itself!
    const res = calculateTrackerView({
      goals: [goal],
      items: SEED_ITEMS,
      recipes: SEED_RECIPES,
      inventoryPool: { refined_diamond: 1, diamond: 0 },
      activeForgeSlots: [],
      settings: { ...DEFAULT_SETTINGS, countFinishedPartsTowardRaw: true },
    });

    const rdStep = res.forgeSteps.find((f) => f.itemId === 'refined_diamond');
    expect(rdStep?.required).toBe(2);
    expect(rdStep?.owned).toBe(1);
    expect(rdStep?.remainingToForge).toBe(1);
    expect(rdStep?.canForgeNowCount).toBe(0);
    expect(res.recommendations.some((r) => r.itemId === 'refined_diamond')).toBe(false);

    const diamondNeed = res.rawMaterials.find((m) => m.itemId === 'diamond');
    expect(diamondNeed?.preferredTierId).toBe('refined');
    expect(diamondNeed?.rawOwnedBase).toBe(0);
    expect(diamondNeed?.creditedFromPartsBase).toBe(51200);
    expect(diamondNeed?.missingBase).toBe(51200);

    const goldNeed = res.rawMaterials.find((m) => m.itemId === 'gold_ingot');
    expect(goldNeed?.preferredTierId).toBe('block');
  });
});
