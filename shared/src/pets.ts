import type { PetRarity, RecipeIngredient } from './types.js';

export const PET_RARITY_ORDER: PetRarity[] = [
  'common',
  'uncommon',
  'rare',
  'epic',
  'legendary',
  'mythic',
];

export const PET_RARITY_LABELS: Record<PetRarity, string> = {
  common: 'Common',
  uncommon: 'Uncommon',
  rare: 'Rare',
  epic: 'Epic',
  legendary: 'Legendary',
  mythic: 'Mythic',
};

export interface KatUpgradeStep {
  from: PetRarity;
  to: PetRarity;
  durationSec: number;
  ingredients: RecipeIngredient[];
}

export interface PetDefinition {
  itemId: string;
  petType: string;
  name: string;
  rarities: PetRarity[];
  defaultRarity: PetRarity;
  katUpgrades: KatUpgradeStep[];
}

const HOUR = 3600;
const DAY = 24 * HOUR;

export const MINING_PETS: Record<string, PetDefinition> = {
  scatha_pet: {
    itemId: 'scatha_pet',
    petType: 'SCATHA',
    name: 'Scatha Pet',
    rarities: ['common', 'uncommon', 'rare', 'epic', 'legendary'],
    defaultRarity: 'legendary',
    katUpgrades: [
      { from: 'common', to: 'uncommon', durationSec: 1 * HOUR, ingredients: [{ itemId: 'gemstone_mixture', qty: 4 }] },
      { from: 'uncommon', to: 'rare', durationSec: 6 * HOUR, ingredients: [{ itemId: 'gemstone_mixture', qty: 8 }] },
      { from: 'rare', to: 'epic', durationSec: 1 * DAY, ingredients: [{ itemId: 'gemstone_mixture', qty: 16 }] },
      { from: 'epic', to: 'legendary', durationSec: 7 * DAY, ingredients: [{ itemId: 'gemstone_mixture', qty: 32 }] },
    ],
  },
  bal_pet: {
    itemId: 'bal_pet',
    petType: 'BAL',
    name: 'Bal Pet',
    rarities: ['common', 'uncommon', 'rare', 'epic', 'legendary'],
    defaultRarity: 'legendary',
    katUpgrades: [
      { from: 'common', to: 'uncommon', durationSec: 1 * HOUR, ingredients: [{ itemId: 'yoggie', qty: 16 }] },
      { from: 'uncommon', to: 'rare', durationSec: 6 * HOUR, ingredients: [{ itemId: 'yoggie', qty: 32 }] },
      { from: 'rare', to: 'epic', durationSec: 1 * DAY, ingredients: [{ itemId: 'yoggie', qty: 128 }] },
      { from: 'epic', to: 'legendary', durationSec: 7 * DAY, ingredients: [{ itemId: 'yoggie', qty: 256 }] },
    ],
  },
  armadillo_pet: {
    itemId: 'armadillo_pet',
    petType: 'ARMADILLO',
    name: 'Armadillo Pet',
    rarities: ['common', 'uncommon', 'rare', 'epic', 'legendary', 'mythic'],
    defaultRarity: 'mythic',
    katUpgrades: [
      { from: 'common', to: 'uncommon', durationSec: 3 * HOUR, ingredients: [] },
      { from: 'uncommon', to: 'rare', durationSec: 10 * HOUR, ingredients: [] },
      { from: 'rare', to: 'epic', durationSec: 2 * DAY, ingredients: [] },
      { from: 'epic', to: 'legendary', durationSec: 5 * DAY, ingredients: [] },
      { from: 'legendary', to: 'mythic', durationSec: 1 * HOUR, ingredients: [{ itemId: 'frozen_scute', qty: 1 }] },
    ],
  },
  snail_pet: {
    itemId: 'snail_pet',
    petType: 'SNAIL',
    name: 'Snail Pet',
    rarities: ['common', 'uncommon', 'rare', 'epic', 'legendary'],
    defaultRarity: 'legendary',
    katUpgrades: [
      { from: 'common', to: 'uncommon', durationSec: 1 * HOUR, ingredients: [{ itemId: 'enchanted_red_sand', qty: 16 }] },
      { from: 'uncommon', to: 'rare', durationSec: 3 * HOUR, ingredients: [{ itemId: 'enchanted_red_sand', qty: 32 }] },
      {
        from: 'rare',
        to: 'epic',
        durationSec: 6 * HOUR,
        ingredients: [
          { itemId: 'enchanted_red_sand', qty: 64 },
          { itemId: 'burning_eye', qty: 32 },
        ],
      },
      {
        from: 'epic',
        to: 'legendary',
        durationSec: 12 * HOUR,
        ingredients: [
          { itemId: 'enchanted_red_sand', qty: 128 },
          { itemId: 'burning_eye', qty: 64 },
        ],
      },
    ],
  },
  glacite_golem_pet: {
    itemId: 'glacite_golem_pet',
    petType: 'GLACITE_GOLEM',
    name: 'Glacite Golem Pet',
    rarities: ['common', 'uncommon', 'rare', 'epic', 'legendary'],
    defaultRarity: 'legendary',
    katUpgrades: [
      { from: 'common', to: 'uncommon', durationSec: 1 * DAY, ingredients: [{ itemId: 'enchanted_glacite', qty: 128 }] },
      { from: 'uncommon', to: 'rare', durationSec: 2 * DAY, ingredients: [{ itemId: 'enchanted_glacite', qty: 256 }] },
      { from: 'rare', to: 'epic', durationSec: 3 * DAY, ingredients: [{ itemId: 'enchanted_glacite', qty: 512 }] },
      { from: 'epic', to: 'legendary', durationSec: 5 * DAY, ingredients: [{ itemId: 'glacite_amalgamation', qty: 8 }] },
    ],
  },
};

export function isPetItemId(itemId: string): boolean {
  return Boolean(MINING_PETS[itemId]);
}

export function getPetDefinition(itemId: string): PetDefinition | null {
  return MINING_PETS[itemId] ?? null;
}

export function normalizePetRarity(raw: string | null | undefined): PetRarity | null {
  if (!raw) return null;
  const lower = raw.trim().toLowerCase() as PetRarity;
  return PET_RARITY_ORDER.includes(lower) ? lower : null;
}

export function getPetRarityRank(rarity: string | null | undefined): number {
  const normalized = normalizePetRarity(rarity);
  return normalized ? PET_RARITY_ORDER.indexOf(normalized) : -1;
}

export function formatPetRarityLabel(rarity: PetRarity): string {
  return PET_RARITY_LABELS[rarity] ?? rarity;
}

export function getPetPoolKey(itemId: string, rarity: PetRarity): string {
  return `${itemId}__${rarity}`;
}

export function parsePetPoolKey(key: string): { itemId: string; rarity: PetRarity } | null {
  const sep = key.indexOf('__');
  if (sep <= 0) return null;
  const itemId = key.slice(0, sep);
  const rarity = normalizePetRarity(key.slice(sep + 2));
  if (!rarity || !isPetItemId(itemId)) return null;
  return { itemId, rarity };
}

/**
 * Counts owned pets of at least `minRarity`. If the player stored rarity-specific
 * keys (e.g. `scatha_pet__epic`), only rarities `>= minRarity` satisfy the requirement.
 */
export function countOwnedPetsAtLeastRarity(
  itemId: string,
  minRarity: PetRarity | null | undefined,
  inventoryPool: Record<string, number>
): number {
  const pet = getPetDefinition(itemId);
  if (!pet) return Math.max(0, inventoryPool[itemId] ?? 0);

  let hasRaritySpecificKeys = false;
  let totalAllRarities = 0;
  let totalAtLeast = 0;
  const minRank = minRarity ? getPetRarityRank(minRarity) : 0;

  for (const rarity of pet.rarities) {
    const val = Math.max(0, inventoryPool[getPetPoolKey(itemId, rarity)] ?? 0);
    if (val > 0) hasRaritySpecificKeys = true;
    totalAllRarities += val;
    if (getPetRarityRank(rarity) >= minRank) {
      totalAtLeast += val;
    }
  }

  if (hasRaritySpecificKeys) {
    return totalAtLeast;
  }

  // Fallback for legacy/untyped pool key only when no specific higher rarity is requested
  const untyped = Math.max(0, inventoryPool[itemId] ?? 0);
  if (!minRarity || minRarity === 'common') return untyped;
  return 0;
}

export function getHighestOwnedPetRarity(
  itemId: string,
  inventoryPool: Record<string, number>
): PetRarity | null {
  const pet = getPetDefinition(itemId);
  if (!pet) return null;
  for (let i = pet.rarities.length - 1; i >= 0; i--) {
    const r = pet.rarities[i];
    if ((inventoryPool[getPetPoolKey(itemId, r)] ?? 0) > 0) {
      return r;
    }
  }
  return null;
}

export function getKatUpgradeSummary(
  itemId: string,
  fromRarity: PetRarity,
  toRarity: PetRarity
): {
  steps: KatUpgradeStep[];
  ingredients: RecipeIngredient[];
  totalDurationSec: number;
} {
  const pet = getPetDefinition(itemId);
  if (!pet) return { steps: [], ingredients: [], totalDurationSec: 0 };

  const fromIdx = pet.rarities.indexOf(fromRarity);
  const toIdx = pet.rarities.indexOf(toRarity);
  if (fromIdx < 0 || toIdx <= fromIdx) {
    return { steps: [], ingredients: [], totalDurationSec: 0 };
  }

  const steps: KatUpgradeStep[] = [];
  const qtyByItem = new Map<string, number>();
  let totalDurationSec = 0;

  for (let i = fromIdx; i < toIdx; i++) {
    const cur = pet.rarities[i];
    const nxt = pet.rarities[i + 1];
    const step = pet.katUpgrades.find((k) => k.from === cur && k.to === nxt);
    if (!step) continue;
    steps.push(step);
    totalDurationSec += step.durationSec;
    for (const ing of step.ingredients) {
      if (ing.qty > 0) {
        qtyByItem.set(ing.itemId, (qtyByItem.get(ing.itemId) ?? 0) + ing.qty);
      }
    }
  }

  const ingredients: RecipeIngredient[] = [...qtyByItem.entries()].map(([ingId, qty]) => ({
    itemId: ingId,
    qty,
  }));

  return { steps, ingredients, totalDurationSec };
}
