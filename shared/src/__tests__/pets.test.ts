import { describe, expect, it } from 'vitest';
import { calculateTrackerView } from '../calculator.js';
import {
  countOwnedPetsAtLeastRarity,
  getHighestOwnedPetRarity,
  getKatUpgradeSummary,
  getPetDefinition,
} from '../pets.js';
import { DEFAULT_SETTINGS, SEED_ITEMS, SEED_RECIPES } from '../seedData.js';
import type { GoalItem } from '../types.js';

describe('Mining Pets: Rarities, Kat Upgrades & Rarity-aware Tracking', () => {
  const itemsById = new Map(SEED_ITEMS.map((i) => [i.id, i]));
  const recipesById = new Map(SEED_RECIPES.map((r) => [r.itemId, r]));

  it('defines exact Wiki rarities and aggregates Kat upgrade materials across multi-tier jumps', () => {
    const scatha = getPetDefinition('scatha_pet')!;
    expect(scatha.rarities).toEqual(['common', 'uncommon', 'rare', 'epic', 'legendary']);

    // Rare -> Epic (16 Gemstone Mixture) + Epic -> Legendary (32 Gemstone Mixture) = 48 Gemstone Mixture
    const scathaKat = getKatUpgradeSummary('scatha_pet', 'rare', 'legendary');
    expect(scathaKat.ingredients).toEqual([{ itemId: 'gemstone_mixture', qty: 48 }]);
    expect(scathaKat.totalDurationSec).toBe((1 + 7) * 24 * 3600);

    // Armadillo: Common -> Mythic includes Mythic rarity and only Frozen Scute for Leg -> Mythic
    const armadillo = getPetDefinition('armadillo_pet')!;
    expect(armadillo.rarities).toEqual(['common', 'uncommon', 'rare', 'epic', 'legendary', 'mythic']);
    const armadilloKat = getKatUpgradeSummary('armadillo_pet', 'common', 'mythic');
    expect(armadilloKat.ingredients).toEqual([{ itemId: 'frozen_scute', qty: 1 }]);

    // Glacite Golem: Rare -> Legendary = 512 Enchanted Glacite + 8 Glacite Amalgamation
    const glaciteKat = getKatUpgradeSummary('glacite_golem_pet', 'rare', 'legendary');
    expect(glaciteKat.ingredients).toEqual([
      { itemId: 'enchanted_glacite', qty: 512 },
      { itemId: 'glacite_amalgamation', qty: 8 },
    ]);

    // Snail: Rare -> Legendary = 192 Enchanted Red Sand + 96 Burning Eye
    const snailKat = getKatUpgradeSummary('snail_pet', 'rare', 'legendary');
    expect(snailKat.ingredients).toEqual([
      { itemId: 'enchanted_red_sand', qty: 192 },
      { itemId: 'burning_eye', qty: 96 },
    ]);
  });

  it('counts owned pets only if their synced rarity is at least the target rarity', () => {
    const epicPool = { scatha_pet: 1, scatha_pet__epic: 1 };
    expect(countOwnedPetsAtLeastRarity('scatha_pet', 'rare', epicPool)).toBe(1);
    expect(countOwnedPetsAtLeastRarity('scatha_pet', 'epic', epicPool)).toBe(1);
    expect(countOwnedPetsAtLeastRarity('scatha_pet', 'legendary', epicPool)).toBe(0);
    expect(getHighestOwnedPetRarity('scatha_pet', epicPool)).toBe('epic');

    const legPool = { scatha_pet: 1, scatha_pet__legendary: 1 };
    expect(countOwnedPetsAtLeastRarity('scatha_pet', 'legendary', legPool)).toBe(1);
  });

  it('expands Kat upgrade goal ingredients into Forge steps and credits completion once target rarity is owned', () => {
    const goal: GoalItem = {
      id: 'g_scatha_kat',
      listId: 'list_1',
      itemId: 'scatha_pet',
      quantity: 1,
      upgradeOnly: false,
      targetRarity: 'legendary',
      katFromRarity: 'rare',
      completed: false,
      completedAt: null,
      sortOrder: 0,
    };

    const withEpicOnly = calculateTrackerView({
      goals: [goal],
      items: SEED_ITEMS,
      recipes: SEED_RECIPES,
      inventoryPool: { scatha_pet: 1, scatha_pet__epic: 1 },
      activeForgeSlots: [],
      settings: DEFAULT_SETTINGS,
    });
    const mixtureStep = withEpicOnly.forgeSteps.find((s) => s.itemId === 'gemstone_mixture');
    expect(mixtureStep?.required).toBe(48);
    expect(mixtureStep?.remainingToForge).toBe(48);
    expect(withEpicOnly.rawMaterials.some((m) => m.itemId === 'sludge_juice')).toBe(true);

    const withLegendaryOwned = calculateTrackerView({
      goals: [goal],
      items: SEED_ITEMS,
      recipes: SEED_RECIPES,
      inventoryPool: { scatha_pet: 1, scatha_pet__legendary: 1 },
      activeForgeSlots: [],
      settings: DEFAULT_SETTINGS,
    });
    const completedStep = withLegendaryOwned.forgeSteps.find((s) => s.itemId === 'gemstone_mixture');
    expect(completedStep?.remainingToForge).toBe(0);
    expect(withLegendaryOwned.kpis.overallProgressPct).toBe(100);
  });
});
