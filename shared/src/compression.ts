import { isPetItemId, parsePetPoolKey } from './pets.js';
import type {
  AppLanguage,
  CompressionFamily,
  CompressionTier,
  ItemDefinition,
  RecipeDefinition,
  StorageCategory,
} from './types.js';

export const COMPRESSION_FAMILIES: Record<string, CompressionFamily> = {
  mithril: {
    id: 'mithril',
    baseItemId: 'mithril',
    displayName: 'Mithril',
    category: 'ore',
    tiers: [
      { id: 'base', label: 'Mithril', shortLabel: 'Base', itemId: 'mithril', baseUnits: 1 },
      { id: 'enchanted', label: 'Enchanted Mithril', shortLabel: 'Ench', itemId: 'enchanted_mithril', baseUnits: 160 },
      { id: 'refined', label: 'Refined Mithril', shortLabel: 'Ref', itemId: 'refined_mithril', baseUnits: 25600, isForgedEquivalent: true },
    ],
  },
  titanium: {
    id: 'titanium',
    baseItemId: 'titanium',
    displayName: 'Titanium',
    category: 'ore',
    tiers: [
      { id: 'base', label: 'Titanium', shortLabel: 'Base', itemId: 'titanium', baseUnits: 1 },
      { id: 'enchanted', label: 'Enchanted Titanium', shortLabel: 'Ench', itemId: 'enchanted_titanium', baseUnits: 160 },
      { id: 'refined', label: 'Refined Titanium', shortLabel: 'Ref', itemId: 'refined_titanium', baseUnits: 2560, isForgedEquivalent: true },
    ],
  },
  diamond: {
    id: 'diamond',
    baseItemId: 'diamond',
    displayName: 'Diamond',
    category: 'ore',
    tiers: [
      { id: 'base', label: 'Diamond', shortLabel: 'Base', itemId: 'diamond', baseUnits: 1 },
      { id: 'enchanted', label: 'Enchanted Diamond', shortLabel: 'Ench', itemId: 'enchanted_diamond', baseUnits: 160 },
      { id: 'block', label: 'Enchanted Diamond Block', shortLabel: 'Block', itemId: 'enchanted_diamond_block', baseUnits: 25600 },
      { id: 'refined', label: 'Refined Diamond', shortLabel: 'Ref', itemId: 'refined_diamond', baseUnits: 51200, isForgedEquivalent: true },
    ],
  },
  gold: {
    id: 'gold',
    baseItemId: 'gold_ingot',
    displayName: 'Gold Ingot',
    category: 'ore',
    tiers: [
      { id: 'base', label: 'Gold Ingot', shortLabel: 'Base', itemId: 'gold_ingot', baseUnits: 1 },
      { id: 'enchanted', label: 'Enchanted Gold', shortLabel: 'Ench', itemId: 'enchanted_gold', baseUnits: 160 },
      { id: 'block', label: 'Enchanted Gold Block', shortLabel: 'Block', itemId: 'enchanted_gold_block', baseUnits: 25600 },
    ],
  },
  iron: {
    id: 'iron',
    baseItemId: 'iron_ingot',
    displayName: 'Iron Ingot',
    category: 'ore',
    tiers: [
      { id: 'base', label: 'Iron Ingot', shortLabel: 'Base', itemId: 'iron_ingot', baseUnits: 1 },
      { id: 'enchanted', label: 'Enchanted Iron Ingot', shortLabel: 'Ench', itemId: 'enchanted_iron_ingot', baseUnits: 160 },
      { id: 'block', label: 'Enchanted Iron Block', shortLabel: 'Block', itemId: 'enchanted_iron_block', baseUnits: 25600 },
    ],
  },
  coal: {
    id: 'coal',
    baseItemId: 'coal',
    displayName: 'Coal',
    category: 'ore',
    tiers: [
      { id: 'base', label: 'Coal', shortLabel: 'Base', itemId: 'coal', baseUnits: 1 },
      { id: 'enchanted', label: 'Enchanted Coal', shortLabel: 'Ench', itemId: 'enchanted_coal', baseUnits: 160 },
      { id: 'block', label: 'Enchanted Coal Block', shortLabel: 'Block', itemId: 'enchanted_coal_block', baseUnits: 25600 },
    ],
  },
  redstone: {
    id: 'redstone',
    baseItemId: 'redstone',
    displayName: 'Redstone',
    category: 'ore',
    tiers: [
      { id: 'base', label: 'Redstone', shortLabel: 'Base', itemId: 'redstone', baseUnits: 1 },
      { id: 'enchanted', label: 'Enchanted Redstone', shortLabel: 'Ench', itemId: 'enchanted_redstone', baseUnits: 160 },
      { id: 'block', label: 'Enchanted Redstone Block', shortLabel: 'Block', itemId: 'enchanted_redstone_block', baseUnits: 25600 },
    ],
  },
  emerald: {
    id: 'emerald',
    baseItemId: 'emerald',
    displayName: 'Emerald',
    category: 'ore',
    tiers: [
      { id: 'base', label: 'Emerald', shortLabel: 'Base', itemId: 'emerald', baseUnits: 1 },
      { id: 'enchanted', label: 'Enchanted Emerald', shortLabel: 'Ench', itemId: 'enchanted_emerald', baseUnits: 160 },
      { id: 'block', label: 'Enchanted Emerald Block', shortLabel: 'Block', itemId: 'enchanted_emerald_block', baseUnits: 25600 },
    ],
  },
  tungsten: {
    id: 'tungsten',
    baseItemId: 'tungsten',
    displayName: 'Tungsten',
    category: 'ore',
    tiers: [
      { id: 'base', label: 'Tungsten', shortLabel: 'Base', itemId: 'tungsten', baseUnits: 1 },
      { id: 'enchanted', label: 'Enchanted Tungsten', shortLabel: 'Ench', itemId: 'enchanted_tungsten', baseUnits: 160 },
      { id: 'refined', label: 'Refined Tungsten', shortLabel: 'Ref', itemId: 'refined_tungsten', baseUnits: 25600, isForgedEquivalent: true },
    ],
  },
  umber: {
    id: 'umber',
    baseItemId: 'umber',
    displayName: 'Umber',
    category: 'ore',
    tiers: [
      { id: 'base', label: 'Umber', shortLabel: 'Base', itemId: 'umber', baseUnits: 1 },
      { id: 'enchanted', label: 'Enchanted Umber', shortLabel: 'Ench', itemId: 'enchanted_umber', baseUnits: 160 },
      { id: 'refined', label: 'Refined Umber', shortLabel: 'Ref', itemId: 'refined_umber', baseUnits: 25600, isForgedEquivalent: true },
    ],
  },
  glacite: {
    id: 'glacite',
    baseItemId: 'glacite',
    displayName: 'Glacite',
    category: 'ore',
    tiers: [
      { id: 'base', label: 'Glacite', shortLabel: 'Base', itemId: 'glacite', baseUnits: 1 },
      { id: 'enchanted', label: 'Enchanted Glacite', shortLabel: 'Ench', itemId: 'enchanted_glacite', baseUnits: 160 },
    ],
  },
  hard_stone: {
    id: 'hard_stone',
    baseItemId: 'hard_stone',
    displayName: 'Hard Stone',
    category: 'ore',
    tiers: [
      { id: 'base', label: 'Hard Stone', shortLabel: 'Base', itemId: 'hard_stone', baseUnits: 1 },
      { id: 'enchanted', label: 'Enchanted Hard Stone', shortLabel: 'Ench', itemId: 'enchanted_hard_stone', baseUnits: 576 },
      { id: 'concentrated', label: 'Concentrated Stone', shortLabel: 'Conc', itemId: 'concentrated_stone', baseUnits: 331776 },
    ],
  },
  red_sand: {
    id: 'red_sand',
    baseItemId: 'red_sand',
    displayName: 'Red Sand',
    category: 'ore',
    tiers: [
      { id: 'base', label: 'Red Sand', shortLabel: 'Base', itemId: 'red_sand', baseUnits: 1 },
      { id: 'enchanted', label: 'Enchanted Red Sand', shortLabel: 'Ench', itemId: 'enchanted_red_sand', baseUnits: 160 },
    ],
  },
};

const GEMSTONE_NAMES: Array<{ id: string; label: string }> = [
  { id: 'jade', label: 'Jade Gemstone' },
  { id: 'amber', label: 'Amber Gemstone' },
  { id: 'topaz', label: 'Topaz Gemstone' },
  { id: 'ruby', label: 'Ruby Gemstone' },
  { id: 'sapphire', label: 'Sapphire Gemstone' },
  { id: 'amethyst', label: 'Amethyst Gemstone' },
  { id: 'jasper', label: 'Jasper Gemstone' },
  { id: 'opal', label: 'Opal Gemstone' },
  { id: 'onyx', label: 'Onyx Gemstone' },
  { id: 'citrine', label: 'Citrine Gemstone' },
  { id: 'aquamarine', label: 'Aquamarine Gemstone' },
  { id: 'peridot', label: 'Peridot Gemstone' },
];

for (const gem of GEMSTONE_NAMES) {
  const cap = gem.id.charAt(0).toUpperCase() + gem.id.slice(1);
  COMPRESSION_FAMILIES[gem.id] = {
    id: gem.id,
    baseItemId: `rough_${gem.id}_gemstone`,
    displayName: gem.label,
    category: 'gemstone',
    tiers: [
      { id: 'rough', label: `Rough ${cap} Gemstone`, shortLabel: 'Rough', itemId: `rough_${gem.id}_gemstone`, baseUnits: 1 },
      { id: 'flawed', label: `Flawed ${cap} Gemstone`, shortLabel: 'Flawed', itemId: `flawed_${gem.id}_gemstone`, baseUnits: 80 },
      { id: 'fine', label: `Fine ${cap} Gemstone`, shortLabel: 'Fine', itemId: `fine_${gem.id}_gemstone`, baseUnits: 6400 },
      { id: 'flawless', label: `Flawless ${cap} Gemstone`, shortLabel: 'Flawless', itemId: `flawless_${gem.id}_gemstone`, baseUnits: 512000 },
    ],
  };
}

const ITEM_TO_BASE_POOL = new Map<string, { baseItemId: string; multiplier: number; familyId: string; tierId: string }>();

for (const family of Object.values(COMPRESSION_FAMILIES)) {
  for (const tier of family.tiers) {
    if (!tier.isForgedEquivalent) {
      ITEM_TO_BASE_POOL.set(tier.itemId, {
        baseItemId: family.baseItemId,
        multiplier: tier.baseUnits,
        familyId: family.id,
        tierId: tier.id,
      });
    }
  }
}

// Wiki page title aliases for items whose Wiki title differs from in-game SkyBlock name
ITEM_TO_BASE_POOL.set('redstone_dust', { baseItemId: 'redstone', multiplier: 1, familyId: 'redstone', tierId: 'base' });
ITEM_TO_BASE_POOL.set('enchanted_redstone_dust', { baseItemId: 'redstone', multiplier: 160, familyId: 'redstone', tierId: 'enchanted' });
ITEM_TO_BASE_POOL.set('enchanted_gold_ingot', { baseItemId: 'gold_ingot', multiplier: 160, familyId: 'gold', tierId: 'enchanted' });
ITEM_TO_BASE_POOL.set('enchanted_iron', { baseItemId: 'iron_ingot', multiplier: 160, familyId: 'iron', tierId: 'enchanted' });

export function getCompressionFamily(familyId: string | null | undefined): CompressionFamily | null {
  if (!familyId) return null;
  return COMPRESSION_FAMILIES[familyId] ?? null;
}

export function getCompressionFamilyByItem(itemId: string, item?: ItemDefinition): CompressionFamily | null {
  if (item?.compressionFamily && COMPRESSION_FAMILIES[item.compressionFamily]) {
    return COMPRESSION_FAMILIES[item.compressionFamily];
  }
  const mapped = ITEM_TO_BASE_POOL.get(itemId);
  if (mapped) {
    return COMPRESSION_FAMILIES[mapped.familyId] ?? null;
  }
  for (const family of Object.values(COMPRESSION_FAMILIES)) {
    if (family.tiers.some((t) => t.itemId === itemId)) {
      return family;
    }
  }
  return null;
}

export function resolveRawPoolKey(
  itemId: string,
  itemsById?: Map<string, ItemDefinition>
): { baseItemId: string; multiplier: number } {
  const staticEntry = ITEM_TO_BASE_POOL.get(itemId);
  if (staticEntry) {
    return { baseItemId: staticEntry.baseItemId, multiplier: staticEntry.multiplier };
  }
  const item = itemsById?.get(itemId);
  if (item?.compressionFamily && COMPRESSION_FAMILIES[item.compressionFamily]) {
    const fam = COMPRESSION_FAMILIES[item.compressionFamily];
    const tier = fam.tiers.find((t) => t.itemId === itemId || t.id === item.compressionTier);
    if (tier && !tier.isForgedEquivalent) {
      return { baseItemId: fam.baseItemId, multiplier: tier.baseUnits };
    }
  }
  return { baseItemId: itemId, multiplier: 1 };
}

export function pickBestReadableTier(
  familyId: string | null | undefined,
  requiredBase: number,
  ownedBase: number
): CompressionTier | null {
  const family = getCompressionFamily(familyId);
  if (!family) return null;

  const reference = Math.max(requiredBase, ownedBase, 1);
  // Only select craftable (non-forged) tiers for automatic raw display unless user toggles manually
  const craftTiers = family.tiers.filter((t) => !t.isForgedEquivalent);
  let best = craftTiers[0] ?? family.tiers[0];
  for (const tier of craftTiers) {
    if (reference >= tier.baseUnits) {
      best = tier;
    }
  }
  return best;
}

export function convertBaseToTier(baseQuantity: number, tierBaseUnits: number): number {
  if (tierBaseUnits <= 1) return baseQuantity;
  return baseQuantity / tierBaseUnits;
}

export function convertTierToBase(tierQuantity: number, tierBaseUnits: number): number {
  return tierQuantity * tierBaseUnits;
}

export function formatQuantityDe(value: number, maxDecimals = 2): string {
  const safe = Math.abs(value) < 1e-9 ? 0 : value;
  const isInt = Math.abs(safe - Math.round(safe)) < 1e-6;
  return new Intl.NumberFormat('de-DE', {
    minimumFractionDigits: 0,
    maximumFractionDigits: isInt ? 0 : maxDecimals,
  }).format(isInt ? Math.round(safe) : safe);
}

export function formatQuantity(value: number, lang: AppLanguage = 'de', maxDecimals = 2): string {
  const safe = Math.abs(value) < 1e-9 ? 0 : value;
  const isInt = Math.abs(safe - Math.round(safe)) < 1e-6;
  return new Intl.NumberFormat(lang === 'en' ? 'en-US' : 'de-DE', {
    minimumFractionDigits: 0,
    maximumFractionDigits: isInt ? 0 : maxDecimals,
  }).format(isInt ? Math.round(safe) : safe);
}

/**
 * Builds an exact multi-tier breakdown string for hover tooltips, e.g.:
 * "15× Enchanted Gold Block + 16× Enchanted Gold"
 * or when exact with no remainder in a higher tier: "15× Enchanted Gold Block (384.000 Gold Ingot)".
 */
export function formatMultiTierBreakdown(
  qtyBase: number,
  family: CompressionFamily | null | undefined,
  lang: AppLanguage = 'de',
  fallbackName?: string
): string {
  const roundedBase = Math.max(0, Math.round(qtyBase));
  if (!family) {
    const qtyStr = formatQuantity(roundedBase, lang, 0);
    return fallbackName ? `${qtyStr}× ${fallbackName}` : qtyStr;
  }

  const craftTiers = [...family.tiers]
    .filter((t) => !t.isForgedEquivalent)
    .sort((a, b) => b.baseUnits - a.baseUnits);
  const baseTier = craftTiers[craftTiers.length - 1];
  if (!baseTier || roundedBase === 0) {
    return baseTier ? `0× ${baseTier.label}` : '0';
  }

  let remaining = roundedBase;
  const parts: Array<{ tier: CompressionTier; count: number }> = [];
  for (const tier of craftTiers) {
    const units = Math.max(1, tier.baseUnits);
    const count = Math.floor(remaining / units);
    if (count > 0) {
      parts.push({ tier, count });
      remaining -= count * units;
    }
  }

  if (parts.length === 0) {
    return `${formatQuantity(roundedBase, lang, 0)}× ${baseTier.label}`;
  }
  if (parts.length === 1 && parts[0].tier.baseUnits > 1) {
    const only = parts[0];
    return `${formatQuantity(only.count, lang, 0)}× ${only.tier.label} (${formatQuantity(roundedBase, lang, 0)} ${baseTier.label})`;
  }
  return parts.map((p) => `${formatQuantity(p.count, lang, 0)}× ${p.tier.label}`).join(' + ');
}

/**
 * Formats a tier amount as a floored (or ceiled) whole integer without confusing decimals.
 */
export function formatWholeTierAmount(
  qtyBase: number,
  tierBaseUnits: number,
  lang: AppLanguage = 'de',
  mode: 'floor' | 'ceil' = 'floor'
): { whole: number; formatted: string; hasRemainder: boolean } {
  const safeUnits = Math.max(1, tierBaseUnits);
  const ratio = Math.max(0, qtyBase) / safeUnits;
  const nearInt = Math.abs(ratio - Math.round(ratio)) < 1e-4;
  const whole = nearInt
    ? Math.round(ratio)
    : mode === 'ceil'
      ? Math.ceil(ratio - 1e-6)
      : Math.floor(ratio + 1e-6);
  return {
    whole,
    formatted: formatQuantity(whole, lang, 0),
    hasRemainder: !nearInt && Math.abs(ratio - whole) > 1e-4,
  };
}

/**
 * Compact powder/large number formatter (e.g. "14.6M" / "14,6M", "840k").
 */
export function formatCompactNumber(value: number, lang: AppLanguage = 'de'): string {
  const safe = Math.max(0, Math.round(value));
  const locale = lang === 'en' ? 'en-US' : 'de-DE';
  if (safe >= 1_000_000) {
    const m = Math.round((safe / 1_000_000) * 10) / 10;
    return `${m.toLocaleString(locale, { minimumFractionDigits: 0, maximumFractionDigits: 1 })}M`;
  }
  if (safe >= 10_000) {
    const k = Math.round((safe / 1_000) * 10) / 10;
    return `${k.toLocaleString(locale, { minimumFractionDigits: 0, maximumFractionDigits: 1 })}k`;
  }
  return safe.toLocaleString(locale);
}

/**
 * Formats a storage quantity in the cleanest whole-number tier without noisy decimals.
 * Steps down one tier when a high tier produces an awkward small fraction (< 5x),
 * and provides the exact multi-tier breakdown for tooltips.
 */
export function formatCompactPoolEntry(
  qtyBase: number,
  family: CompressionFamily | null | undefined,
  lang: AppLanguage = 'de'
): { tier: CompressionTier | null; displayQty: number; formattedQty: string; breakdownTooltip: string } {
  if (!family) {
    const whole = Math.abs(qtyBase - Math.round(qtyBase)) < 1e-4 ? Math.round(qtyBase) : Math.floor(qtyBase + 1e-6);
    const formattedQty = formatQuantity(whole, lang, 0);
    return {
      tier: null,
      displayQty: whole,
      formattedQty,
      breakdownTooltip: formattedQty,
    };
  }

  const craftTiers = family.tiers.filter((t) => !t.isForgedEquivalent);
  let chosenIdx = 0;
  for (let i = 0; i < craftTiers.length; i++) {
    if (qtyBase >= craftTiers[i].baseUnits) {
      chosenIdx = i;
    }
  }

  let chosen = craftTiers[chosenIdx] ?? family.tiers[0];
  if (chosen && chosenIdx > 0) {
    const val = qtyBase / chosen.baseUnits;
    const isNearInt = Math.abs(val - Math.round(val)) < 0.03;
    if (!isNearInt && val < 5) {
      const lowerTier = craftTiers[chosenIdx - 1];
      if (lowerTier && qtyBase / lowerTier.baseUnits <= 9999) {
        chosen = lowerTier;
      }
    }
  }

  const rawQty = chosen ? qtyBase / chosen.baseUnits : qtyBase;
  const nearInt = Math.abs(rawQty - Math.round(rawQty)) < 1e-4;
  const displayQty = nearInt ? Math.round(rawQty) : Math.floor(rawQty + 1e-6);
  const formattedQty = formatQuantity(displayQty, lang, 0);
  const breakdownTooltip = formatMultiTierBreakdown(qtyBase, family, lang);

  return { tier: chosen ?? null, displayQty, formattedQty, breakdownTooltip };
}

export const STORAGE_CATEGORY_ORDER: StorageCategory[] = [
  'ores',
  'gemstones',
  'forge_items',
  'drills',
  'drill_parts',
  'pets',
  'misc',
];

/**
 * Classifies a storage pool entry into one of the 7 clean single-word Storage categories.
 */
export function classifyStorageCategory(
  itemId: string,
  item?: ItemDefinition,
  _recipe?: RecipeDefinition
): StorageCategory {
  if (isPetItemId(itemId) || Boolean(parsePetPoolKey(itemId))) {
    return 'pets';
  }
  if (
    itemId.endsWith('_drill_engine') ||
    itemId.endsWith('_fuel_tank') ||
    itemId.includes('goblin_omelette')
  ) {
    return 'drill_parts';
  }
  if (itemId.includes('_drill') || itemId === 'divans_drill') {
    return 'drills';
  }
  if (item?.category === 'gemstone' || itemId.endsWith('_gemstone')) {
    return 'gemstones';
  }
  if (item?.category === 'ore') {
    return 'ores';
  }
  if (item?.category === 'forged') {
    return 'forge_items';
  }
  return 'misc';
}

export interface ParsedQuantityResult {
  valid: boolean;
  newBaseQuantity: number;
  deltaBase: number;
  mode: 'add' | 'subtract' | 'set';
}

/**
 * Parses quick quantity inputs in the currently selected tier:
 * - "+32" -> adds 32 * tierBaseUnits
 * - "-16" -> subtracts 16 * tierBaseUnits (clamped >= 0)
 * - "=100" -> sets to 100 * tierBaseUnits
 * - "32" -> adds in 'add' mode, sets in 'set' mode
 * Supports German decimal comma (e.g. "+1,5").
 */
export function parseSmartQuantityInput(
  rawInput: string,
  currentBase: number,
  tierBaseUnits: number,
  defaultMode: 'add' | 'set' = 'add'
): ParsedQuantityResult {
  const trimmed = rawInput.trim().replace(/\s+/g, '');
  if (!trimmed) {
    return { valid: false, newBaseQuantity: currentBase, deltaBase: 0, mode: defaultMode };
  }

  let mode: 'add' | 'subtract' | 'set' = defaultMode;
  let numPart = trimmed;

  if (trimmed.startsWith('+')) {
    mode = 'add';
    numPart = trimmed.slice(1);
  } else if (trimmed.startsWith('-')) {
    mode = 'subtract';
    numPart = trimmed.slice(1);
  } else if (trimmed.startsWith('=')) {
    mode = 'set';
    numPart = trimmed.slice(1);
  }

  let suffixMultiplier = 1;
  const suffix = numPart.slice(-1).toLowerCase();
  if (suffix === 'k') {
    suffixMultiplier = 1_000;
    numPart = numPart.slice(0, -1);
  } else if (suffix === 'm') {
    suffixMultiplier = 1_000_000;
    numPart = numPart.slice(0, -1);
  }

  // Normalize German comma / thousands separators carefully
  const normalized = numPart.includes(',') && numPart.includes('.')
    ? numPart.replace(/\./g, '').replace(',', '.')
    : numPart.replace(',', '.');

  const amount = Number(normalized);
  if (!numPart || !Number.isFinite(amount) || amount < 0) {
    return { valid: false, newBaseQuantity: currentBase, deltaBase: 0, mode };
  }

  const amountBase = amount * suffixMultiplier * tierBaseUnits;
  let nextBase = currentBase;

  if (mode === 'add') {
    nextBase = currentBase + amountBase;
  } else if (mode === 'subtract') {
    nextBase = Math.max(0, currentBase - amountBase);
  } else {
    nextBase = Math.max(0, amountBase);
  }

  nextBase = Math.round(nextBase * 1000) / 1000;
  return {
    valid: true,
    newBaseQuantity: nextBase,
    deltaBase: nextBase - currentBase,
    mode,
  };
}

/**
 * Returns the currently owned quantity of `itemId` expressed in `itemId`'s own unit
 * (e.g. Enchanted Mithril returns total Mithril base units / 160; Refined Mithril returns forged count).
 */
export function getItemOwnedQuantityInUnit(
  itemId: string,
  inventoryPool: Record<string, number>,
  itemsById: Map<string, ItemDefinition>,
  recipesById?: Map<string, RecipeDefinition>
): number {
  const item = itemsById.get(itemId);
  const rec = recipesById?.get(itemId);
  const isForgedOrGear = rec?.recipeType === 'forge' || item?.category === 'forged' || item?.category === 'gear';
  if (isForgedOrGear) {
    return Math.max(0, inventoryPool[itemId] ?? 0);
  }
  const poolKey = resolveRawPoolKey(itemId, itemsById);
  const baseOwned = Math.max(0, inventoryPool[poolKey.baseItemId] ?? 0);
  return poolKey.multiplier > 0 ? baseOwned / poolKey.multiplier : baseOwned;
}
