/**
 * Heart of the Mountain perk upgrade costs.
 *
 * Source: Hypixel SkyBlock Wiki (hypixelskyblock.minecraft.wiki), checked 2026-12-18:
 *   - Template:Heart_of_the_Mountain/List/Tier_1 … Tier_10 (formulas, max levels, cost tables)
 *   - Module:Heart_of_the_Mountain (exponents, powder per perk)
 * The wiki writes the cost of reaching a level as LevelCost = floor((NextLevel + offset) ^ exponent).
 * Level 1 is unlocked with a Token of the Mountain, so powder is only paid from level 2 on.
 * Spot checks against the wiki tables: Mining Speed levels 2–10 = 4,347 Mithril; Quick Forge
 * levels 2–9 = 4,595 Mithril; Mining Master level 2 = 59,049 Glacite.
 * Max levels are the wiki's "max level with Blue Cheese Goblin Omelette".
 * Left out on purpose: Core of the Mountain (module and template disagree), pickaxe abilities and
 * one-level perks (no powder cost documented).
 * Node ids are the keys in the profile API's mining_core.nodes (several confirmed on a live profile).
 */
export type PowderKind = 'mithril' | 'gemstone' | 'glacite';

export interface HotmPerk {
  id: string;
  name: string;
  tier: number;
  maxLevel: number;
  powder: PowderKind;
  exponent: number;
  /** Added to the level before the power; 1 for every perk except Mining Master (7). */
  offset?: number;
}

export const HOTM_WIKI_URL = 'https://hypixelskyblock.minecraft.wiki/w/Heart_of_the_Mountain';

export const HOTM_PERKS: HotmPerk[] = [
  { id: 'mining_speed', name: 'Mining Speed', tier: 1, maxLevel: 51, powder: 'mithril', exponent: 3 },
  { id: 'mining_fortune', name: 'Mining Fortune', tier: 2, maxLevel: 51, powder: 'mithril', exponent: 3.05 },
  { id: 'titanium_insanium', name: 'Titanium Insanium', tier: 2, maxLevel: 51, powder: 'mithril', exponent: 3.1 },
  { id: 'random_event', name: 'Luck of the Cave', tier: 3, maxLevel: 46, powder: 'mithril', exponent: 3.07 },
  { id: 'efficient_miner', name: 'Efficient Miner', tier: 3, maxLevel: 101, powder: 'mithril', exponent: 2.6 },
  { id: 'forge_time', name: 'Quick Forge', tier: 3, maxLevel: 21, powder: 'mithril', exponent: 3.2 },
  { id: 'mining_experience', name: 'Seasoned Mineman', tier: 4, maxLevel: 101, powder: 'gemstone', exponent: 2.3 },
  { id: 'old_school', name: 'Old-School', tier: 4, maxLevel: 21, powder: 'gemstone', exponent: 4 },
  { id: 'professional', name: 'Professional', tier: 4, maxLevel: 141, powder: 'gemstone', exponent: 2.3 },
  { id: 'mole', name: 'Mole', tier: 4, maxLevel: 201, powder: 'gemstone', exponent: 2.17883 },
  { id: 'gem_lover', name: 'Gem Lover', tier: 4, maxLevel: 21, powder: 'gemstone', exponent: 4 },
  { id: 'blockhead', name: 'Blockhead', tier: 6, maxLevel: 21, powder: 'gemstone', exponent: 4 },
  { id: 'subterranean_fisher', name: 'Subterranean Fisher', tier: 6, maxLevel: 41, powder: 'gemstone', exponent: 3.07 },
  { id: 'keep_it_cool', name: 'Keep It Cool', tier: 6, maxLevel: 51, powder: 'gemstone', exponent: 3.07 },
  { id: 'lonesome_miner', name: 'Lonesome Miner', tier: 6, maxLevel: 46, powder: 'gemstone', exponent: 3.07 },
  { id: 'great_explorer', name: 'Great Explorer', tier: 6, maxLevel: 21, powder: 'gemstone', exponent: 4 },
  { id: 'speedy_mineman', name: 'Speedy Mineman', tier: 7, maxLevel: 51, powder: 'gemstone', exponent: 3.2 },
  { id: 'powder_buff', name: 'Powder Buff', tier: 7, maxLevel: 51, powder: 'gemstone', exponent: 3.2 },
  { id: 'fortunate_mineman', name: 'Fortunate Mineman', tier: 7, maxLevel: 51, powder: 'gemstone', exponent: 3.2 },
  { id: 'no_stone_unturned', name: 'No Stone Unturned', tier: 8, maxLevel: 51, powder: 'glacite', exponent: 3.05 },
  { id: 'steady_hand', name: 'Steady Hand', tier: 8, maxLevel: 101, powder: 'glacite', exponent: 2.6 },
  { id: 'strong_arm', name: 'Strong Arm', tier: 8, maxLevel: 101, powder: 'glacite', exponent: 2.3 },
  { id: 'warm_heart', name: 'Warm Heart', tier: 8, maxLevel: 51, powder: 'glacite', exponent: 3.1 },
  { id: 'surveyor', name: 'Surveyor', tier: 8, maxLevel: 21, powder: 'glacite', exponent: 4 },
  { id: 'metal_head', name: 'Metal Head', tier: 9, maxLevel: 21, powder: 'glacite', exponent: 4 },
  { id: 'rags_to_riches', name: 'Rags to Riches', tier: 9, maxLevel: 51, powder: 'glacite', exponent: 3.05 },
  { id: 'eager_adventurer', name: 'Eager Adventurer', tier: 9, maxLevel: 101, powder: 'glacite', exponent: 2.3 },
  { id: 'crystalline', name: 'Crystalline', tier: 10, maxLevel: 51, powder: 'glacite', exponent: 3.3 },
  { id: 'dead_mans_chest', name: "Dead Man's Chest", tier: 10, maxLevel: 51, powder: 'glacite', exponent: 3.2 },
  { id: 'gifts_from_the_departed', name: 'Gifts from the Departed', tier: 10, maxLevel: 101, powder: 'glacite', exponent: 2.45 },
  { id: 'mining_master', name: 'Mining Master', tier: 10, maxLevel: 11, powder: 'glacite', exponent: 5, offset: 7 },
  { id: 'vanguard_seeker', name: 'Vanguard Seeker', tier: 10, maxLevel: 51, powder: 'glacite', exponent: 3.1 },
];

export function getHotmPerk(id: string): HotmPerk | undefined {
  return HOTM_PERKS.find((p) => p.id === id);
}

/** Powder to reach `level` from the level below it. Level 1 costs a token, not powder. */
export function hotmLevelCost(perk: HotmPerk, level: number): number {
  if (level < 2 || level > perk.maxLevel) return 0;
  return Math.floor(Math.pow(level + (perk.offset ?? 1), perk.exponent));
}

/** Total powder from `fromLevel` up to and including `toLevel`. */
export function hotmUpgradeCost(perk: HotmPerk, fromLevel: number, toLevel: number): number {
  const from = Math.max(0, Math.floor(fromLevel));
  const to = Math.min(perk.maxLevel, Math.floor(toLevel));
  let sum = 0;
  for (let lvl = from + 1; lvl <= to; lvl++) sum += hotmLevelCost(perk, lvl);
  return sum;
}
