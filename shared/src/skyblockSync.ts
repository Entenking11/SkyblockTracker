import { classifyStorageCategory, resolveRawPoolKey } from './compression.js';
import { applyQuickForge } from './forgeTime.js';
import { getPetDefinition, getPetPoolKey, getPetRarityRank, normalizePetRarity } from './pets.js';
import type {
  ActiveForgeSlot,
  ArmorSlotType,
  CoopMemberPet,
  DrillPartSlot,
  InstalledDrillPart,
  ItemDefinition,
  ItemRarity,
  MayorStatus,
  MiningProfileStats,
  PowderStat,
  ProfileSyncMode,
  RecipeDefinition,
  SyncedDrill,
  WardrobeArmorPiece,
  WardrobeGemstoneSlot,
  WardrobeSet,
} from './types.js';

/**
 * Verified mapping from official Hypixel SkyBlock internal item IDs
 * (uppercase) to tracker catalog item IDs (lowercase snake_case).
 */
export const HYPIXEL_ID_TO_TRACKER_ID: Record<string, string> = {
  // Ores & Compressed Materials
  MITHRIL_ORE: 'mithril',
  ENCHANTED_MITHRIL: 'enchanted_mithril',
  REFINED_MITHRIL: 'refined_mithril',
  TITANIUM_ORE: 'titanium',
  ENCHANTED_TITANIUM: 'enchanted_titanium',
  REFINED_TITANIUM: 'refined_titanium',
  DIAMOND: 'diamond',
  ENCHANTED_DIAMOND: 'enchanted_diamond',
  ENCHANTED_DIAMOND_BLOCK: 'enchanted_diamond_block',
  REFINED_DIAMOND: 'refined_diamond',
  GOLD_INGOT: 'gold_ingot',
  ENCHANTED_GOLD: 'enchanted_gold',
  ENCHANTED_GOLD_BLOCK: 'enchanted_gold_block',
  IRON_INGOT: 'iron_ingot',
  ENCHANTED_IRON: 'enchanted_iron_ingot',
  ENCHANTED_IRON_INGOT: 'enchanted_iron_ingot',
  ENCHANTED_IRON_BLOCK: 'enchanted_iron_block',
  COAL: 'coal',
  ENCHANTED_COAL: 'enchanted_coal',
  ENCHANTED_COAL_BLOCK: 'enchanted_coal_block',
  REDSTONE: 'redstone',
  REDSTONE_DUST: 'redstone',
  ENCHANTED_REDSTONE: 'enchanted_redstone',
  ENCHANTED_REDSTONE_DUST: 'enchanted_redstone',
  ENCHANTED_REDSTONE_BLOCK: 'enchanted_redstone_block',
  EMERALD: 'emerald',
  ENCHANTED_EMERALD: 'enchanted_emerald',
  ENCHANTED_EMERALD_BLOCK: 'enchanted_emerald_block',
  TUNGSTEN: 'tungsten',
  ENCHANTED_TUNGSTEN: 'enchanted_tungsten',
  REFINED_TUNGSTEN: 'refined_tungsten',
  UMBER: 'umber',
  ENCHANTED_UMBER: 'enchanted_umber',
  REFINED_UMBER: 'refined_umber',
  GLACITE: 'glacite',
  ENCHANTED_GLACITE: 'enchanted_glacite',

  // Drops & Rare Mining Materials
  SLUDGE_JUICE: 'sludge_juice',
  GLACITE_JEWEL: 'glacite_jewel',
  CORLEONITE: 'corleonite',
  TREASURITE: 'treasurite',
  PLASMA: 'plasma',
  DIVAN_FRAGMENT: 'divan_fragment',
  DIVAN_ALLOY: 'divans_alloy',
  WORM_MEMBRANE: 'worm_membrane',
  PRECURSOR_APPARATUS: 'precursor_apparatus',
  GOBLIN_EGG: 'goblin_egg',
  GOBLIN_EGG_BLUE: 'blue_goblin_egg',
  GOBLIN_EGG_GREEN: 'green_goblin_egg',
  GOBLIN_EGG_RED: 'red_goblin_egg',
  GOBLIN_EGG_YELLOW: 'yellow_goblin_egg',
  MAGMA_CORE: 'magma_core',
  SHATTERED_PENDANT: 'shattered_locket',

  // Forged Components
  GOLDEN_PLATE: 'golden_plate',
  MITHRIL_PLATE: 'mithril_plate',
  DRILL_ENGINE: 'drill_motor',
  FUEL_TANK: 'fuel_canister',
  GEMSTONE_MIXTURE: 'gemstone_mixture',
  GEMSTONE_CHAMBER: 'gemstone_chamber',
  BEJEWELED_HANDLE: 'bejeweled_handle',
  GLACITE_AMALGAMATION: 'glacite_amalgamation',
  TUNGSTEN_PLATE: 'tungsten_plate',
  UMBER_PLATE: 'umber_plate',
  PERFECT_PLATE: 'perfect_plate',

  // Drills & Gear
  TITANIUM_DRILL_1: 'titanium_drill_dr_x355',
  TITANIUM_DRILL_2: 'titanium_drill_dr_x455',
  TITANIUM_DRILL_3: 'titanium_drill_dr_x555',
  TITANIUM_DRILL_4: 'titanium_drill_dr_x655',
  DIVAN_DRILL: 'divans_drill',
  DIVAN_HELMET: 'helmet_of_divan',
  DIVAN_CHESTPLATE: 'chestplate_of_divan',
  DIVAN_LEGGINGS: 'leggings_of_divan',
  DIVAN_BOOTS: 'boots_of_divan',
  DIVAN_PENDANT: 'pendant_of_divan',
  MITHRIL_DRILL_1: 'mithril_drill_sx_r226',
  MITHRIL_DRILL_2: 'mithril_drill_sx_r326',
  GEMSTONE_DRILL_1: 'ruby_drill_tx_15',
  GEMSTONE_DRILL_2: 'gemstone_drill_lt_522',
  GEMSTONE_DRILL_3: 'topaz_drill_kgr_12',
  GEMSTONE_DRILL_4: 'jasper_drill_x',

  // Drill Modules, Accessories & Omelettes
  MITHRIL_DRILL_ENGINE: 'mithril_plated_drill_engine',
  TITANIUM_DRILL_ENGINE: 'titanium_plated_drill_engine',
  RUBY_POLISHED_DRILL_ENGINE: 'ruby_polished_drill_engine',
  SAPPHIRE_POLISHED_DRILL_ENGINE: 'sapphire_polished_drill_engine',
  AMBER_POLISHED_DRILL_ENGINE: 'amber_polished_drill_engine',
  MITHRIL_FUEL_TANK: 'mithril_infused_fuel_tank',
  TITANIUM_FUEL_TANK: 'titanium_infused_fuel_tank',
  GEMSTONE_FUEL_TANK: 'gemstone_fuel_tank',
  PERFECTLY_CUT_FUEL_TANK: 'perfectly_cut_fuel_tank',
  GOBLIN_OMELETTE: 'goblin_omelette',
  GOBLIN_OMELETTE_BLUE_CHEESE: 'blue_cheese_goblin_omelette',
  GOBLIN_OMELETTE_SUNNY_SIDE: 'sunny_side_goblin_omelette',
  GOBLIN_OMELETTE_PESTO: 'pesto_goblin_omelette',
  GOBLIN_OMELETTE_SPICY: 'spicy_goblin_omelette',
  TITANIUM_TALISMAN: 'titanium_talisman',
  TITANIUM_RING: 'titanium_ring',
  TITANIUM_ARTIFACT: 'titanium_artifact',
  TITANIUM_RELIC: 'titanium_relic',

  // Hard Stone, Red Sand & Drops for new armors/pets
  HARD_STONE: 'hard_stone',
  ENCHANTED_HARD_STONE: 'enchanted_hard_stone',
  CONCENTRATED_STONE: 'concentrated_stone',
  RED_SAND: 'red_sand',
  ENCHANTED_RED_SAND: 'enchanted_red_sand',
  SUPER_EGG: 'super_enchanted_egg',
  FROZEN_SCUTE: 'frozen_scute',
  BURNING_EYE: 'burning_eye',
  SORROW: 'sorrow',
  YOGGIE: 'yoggie',
  REFINED_MINERAL: 'refined_mineral',
  GLOSSY_GEMSTONE: 'glossy_gemstone',

  // Equipment & Tools
  DWARVEN_HANDWARMERS: 'dwarven_handwarmers',
  TITANIUM_BELT: 'titanium_belt',
  TITANIUM_CLOAK: 'titanium_cloak',
  TITANIUM_NECKLACE: 'titanium_necklace',
  GEMSTONE_GAUNTLET: 'gemstone_gauntlet',
  DIVAN_POWDER_COATING: 'divans_powder_coating',

  // Mining Armors (Sorrow, Flamebreaker, Yog, Hardened Diamond, Mineral, Glossy Mineral)
  SORROW_HELMET: 'sorrow_helmet',
  SORROW_CHESTPLATE: 'sorrow_chestplate',
  SORROW_LEGGINGS: 'sorrow_leggings',
  SORROW_BOOTS: 'sorrow_boots',
  FLAME_BREAKER_HELMET: 'flamebreaker_helmet',
  FLAME_BREAKER_CHESTPLATE: 'flamebreaker_chestplate',
  FLAME_BREAKER_LEGGINGS: 'flamebreaker_leggings',
  FLAME_BREAKER_BOOTS: 'flamebreaker_boots',
  ARMOR_OF_YOG_HELMET: 'yog_helmet',
  ARMOR_OF_YOG_CHESTPLATE: 'yog_chestplate',
  ARMOR_OF_YOG_LEGGINGS: 'yog_leggings',
  ARMOR_OF_YOG_BOOTS: 'yog_boots',
  HARDENED_DIAMOND_HELMET: 'hardened_diamond_helmet',
  HARDENED_DIAMOND_CHESTPLATE: 'hardened_diamond_chestplate',
  HARDENED_DIAMOND_LEGGINGS: 'hardened_diamond_leggings',
  HARDENED_DIAMOND_BOOTS: 'hardened_diamond_boots',
  MINERAL_HELMET: 'mineral_helmet',
  MINERAL_CHESTPLATE: 'mineral_chestplate',
  MINERAL_LEGGINGS: 'mineral_leggings',
  MINERAL_BOOTS: 'mineral_boots',
  GLOSSY_MINERAL_HELMET: 'glossy_mineral_helmet',
  GLOSSY_MINERAL_CHESTPLATE: 'glossy_mineral_chestplate',
  GLOSSY_MINERAL_LEGGINGS: 'glossy_mineral_leggings',
  GLOSSY_MINERAL_BOOTS: 'glossy_mineral_boots',
};

export const PET_TYPE_TO_TRACKER_ID: Record<string, string> = {
  SCATHA: 'scatha_pet',
  BAL: 'bal_pet',
  ARMADILLO: 'armadillo_pet',
  SNAIL: 'snail_pet',
  GLACITE_GOLEM: 'glacite_golem_pet',
};

const GEMSTONE_ID_REGEX = /^(ROUGH|FLAWED|FINE|FLAWLESS|PERFECT)_([A-Z]+)_GEM$/;
const CRYSTAL_ID_REGEX = /^([A-Z]+)_CRYSTAL$/;

/**
 * Resolves a Hypixel SkyBlock item ID (and optional display name) to a catalog item ID,
 * returning null if the item is not relevant to this mining/forge tracker.
 */
export function mapSkyBlockIdToTrackerItemId(
  skyblockId: string | null | undefined,
  displayName?: string | null,
  knownItemIds?: Set<string>
): string | null {
  if (!skyblockId) return null;
  const upper = skyblockId.trim().toUpperCase();
  if (!upper) return null;

  let candidate: string | null = HYPIXEL_ID_TO_TRACKER_ID[upper] ?? null;

  if (!candidate) {
    const gemMatch = upper.match(GEMSTONE_ID_REGEX);
    if (gemMatch) {
      candidate = `${gemMatch[1].toLowerCase()}_${gemMatch[2].toLowerCase()}_gemstone`;
    }
  }

  if (!candidate) {
    const crysMatch = upper.match(CRYSTAL_ID_REGEX);
    if (crysMatch) {
      candidate = `${crysMatch[1].toLowerCase()}_crystal`;
    }
  }

  if (!candidate) {
    const lower = upper.toLowerCase();
    if (knownItemIds?.has(lower)) {
      candidate = lower;
    } else if (displayName) {
      const cleanName = displayName.replace(/§[0-9a-fk-or]/gi, '').trim().toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '');
      if (knownItemIds?.has(cleanName)) {
        candidate = cleanName;
      }
    }
  }

  if (!candidate) return null;
  if (knownItemIds && !knownItemIds.has(candidate)) {
    return null;
  }
  return candidate;
}

export interface SkyBlockContainerItemInput {
  skyblockId?: string | null;
  count?: number | null;
  name?: string | null;
  uuid?: string | null;
  lore?: string[] | null;
  enchantments?: Record<string, number> | null;
  attributes?: Record<string, unknown> | null;
  gems?: Record<string, string> | null;
}

export interface SkyBlockMiningStatsInput {
  hotmLevel?: number | null;
  experience?: number | null;
  peakOfTheMountainLevel?: number | null;
  powder?: {
    mithril?: { available?: number; spent?: number; total?: number } | null;
    gemstone?: { available?: number; spent?: number; total?: number } | null;
    glacite?: { available?: number; spent?: number; total?: number } | null;
  } | null;
  glacite?: { mineshaftsEntered?: number | null; fossilsDonatedCount?: number | null } | null;
  crystalHollowsLastAccess?: number | null;
  crystalNucleusRuns?: number | null;
  nodes?: Record<string, number> | null;
  nodeToggles?: Record<string, boolean> | null;
}

export interface SkyBlockPetInput {
  type?: string | null;
  tier?: string | null;
  level?: number | null;
}

/**
 * Aggregates Sacks + Inventory/EnderChest/Backpacks/Armor/Equipment + Pet Menu into tracker inventory keys,
 * keeping craftable raw pools strictly separate from forged/gear items.
 * Never derives phantom upgrade-chain predecessors; deduplicates physical items by UUID.
 */
export function aggregateSkyBlockInventory(params: {
  sackCounts?: Record<string, number>;
  containerItems?: SkyBlockContainerItemInput[];
  pets?: SkyBlockPetInput[];
  items: ItemDefinition[];
  recipes: RecipeDefinition[];
}): {
  syncedPool: Record<string, number>;
  /** Per pool key: how many of each concrete item (in its own units) were summed into it. */
  poolBreakdown: Record<string, Record<string, number>>;
  sackManagedKeys: Set<string>;
  matchedItemIds: Set<string>;
} {
  const itemsById = new Map(params.items.map((it) => [it.id, it]));
  const recipesById = new Map(params.recipes.map((r) => [r.itemId, r]));
  const knownIds = new Set(params.items.map((it) => it.id));

  const syncedPool: Record<string, number> = {};
  const poolBreakdown: Record<string, Record<string, number>> = {};
  const sackManagedKeys = new Set<string>();
  const matchedItemIds = new Set<string>();
  const seenUuids = new Set<string>();

  const addEntry = (skyblockId: string | null | undefined, count: number, displayName: string | null | undefined, fromSack: boolean) => {
    if (!Number.isFinite(count) || count <= 0) return;
    const trackerId = mapSkyBlockIdToTrackerItemId(skyblockId, displayName, knownIds);
    if (!trackerId) return;

    matchedItemIds.add(trackerId);
    const item = itemsById.get(trackerId);
    const rec = recipesById.get(trackerId);
    const isForgedOrGear =
      rec?.recipeType === 'forge' || item?.category === 'forged' || item?.category === 'gear';

    if (isForgedOrGear) {
      // Strictly separated forged/gear stock: NEVER convert back to craftable base materials!
      syncedPool[trackerId] = (syncedPool[trackerId] ?? 0) + count;
      if (fromSack) sackManagedKeys.add(trackerId);
      return;
    }

    const poolKey = resolveRawPoolKey(trackerId, itemsById);
    syncedPool[poolKey.baseItemId] = (syncedPool[poolKey.baseItemId] ?? 0) + count * poolKey.multiplier;
    const parts = (poolBreakdown[poolKey.baseItemId] ??= {});
    parts[trackerId] = (parts[trackerId] ?? 0) + count;
    if (fromSack) sackManagedKeys.add(poolKey.baseItemId);
  };

  if (params.sackCounts) {
    for (const [sbId, qty] of Object.entries(params.sackCounts)) {
      addEntry(sbId, Number(qty), null, true);
    }
  }

  if (params.containerItems) {
    for (const entry of params.containerItems) {
      const itemUuid = typeof entry.uuid === 'string' ? entry.uuid.trim() : '';
      if (itemUuid) {
        if (seenUuids.has(itemUuid)) continue;
        seenUuids.add(itemUuid);
      }
      addEntry(entry.skyblockId, Number(entry.count ?? 0), entry.name, false);
    }
  }

  if (params.pets) {
    for (const pet of params.pets) {
      const petType = String(pet?.type ?? '').trim().toUpperCase();
      if (!petType) continue;
      const trackerId = PET_TYPE_TO_TRACKER_ID[petType];
      if (!trackerId || !knownIds.has(trackerId)) continue;
      matchedItemIds.add(trackerId);
      syncedPool[trackerId] = (syncedPool[trackerId] ?? 0) + 1;

      const petDef = getPetDefinition(trackerId);
      const rarity = normalizePetRarity(pet?.tier);
      if (petDef && rarity && petDef.rarities.includes(rarity)) {
        const rarityKey = getPetPoolKey(trackerId, rarity);
        syncedPool[rarityKey] = (syncedPool[rarityKey] ?? 0) + 1;
      }
    }
  }

  return { syncedPool, poolBreakdown, sackManagedKeys, matchedItemIds };
}

/**
 * Merges synced quantities into the existing SQLite pool according to syncMode:
 * - 'replace': replaces every key in managedKeys with syncedPool[key] ?? 0
 * - 'max': keeps the higher value between existing pool and syncedPool,
 *          and cleans up stale upgrade-chain predecessors when only the upgraded item is owned.
 */
export function mergeSyncedInventoryPool(params: {
  currentPool: Record<string, number>;
  syncedPool: Record<string, number>;
  mode: ProfileSyncMode;
  managedKeys: Set<string>;
  recipes?: RecipeDefinition[];
}): Record<string, number> {
  const next: Record<string, number> = { ...params.currentPool };

  if (params.mode === 'replace') {
    for (const key of params.managedKeys) {
      const val = Math.max(0, Math.round((params.syncedPool[key] ?? 0) * 1000) / 1000);
      if (val > 0) {
        next[key] = val;
      } else {
        delete next[key];
      }
    }
    for (const [key, rawVal] of Object.entries(params.syncedPool)) {
      const val = Math.max(0, Math.round(rawVal * 1000) / 1000);
      if (val > 0) {
        next[key] = val;
      }
    }
    return next;
  }

  // 'max' mode: never lower existing values (e.g. player keeps extra items in island chests)
  for (const [key, rawVal] of Object.entries(params.syncedPool)) {
    const val = Math.max(0, Math.round(rawVal * 1000) / 1000);
    const cur = next[key] ?? 0;
    if (val > cur) {
      next[key] = val;
    }
  }

  // Remove stale upgrade-chain predecessors that are NOT actually present in syncedPool
  if (params.recipes && params.recipes.length > 0) {
    const recipesById = new Map(params.recipes.map((r) => [r.itemId, r]));
    for (const [key, qty] of Object.entries(params.syncedPool)) {
      if (qty <= 0) continue;
      const visited = new Set<string>();
      let curId: string | null = recipesById.get(key)?.upgradesFrom ?? null;
      while (curId && !visited.has(curId)) {
        visited.add(curId);
        if ((params.syncedPool[curId] ?? 0) <= 0) {
          delete next[curId];
        }
        curId = recipesById.get(curId)?.upgradesFrom ?? null;
      }
    }
  }

  return next;
}

/**
 * Extracts HotM Quick Forge level (0..20) from mining stats.
 * Supports both Hypixel's raw HotM node key (`forge_time`) and normalized `quick_forge`.
 * Returns null if HotM tree data is not present on the profile.
 */
export function extractQuickForgeLevel(miningStats?: {
  nodes?: Record<string, number> | null;
  nodeToggles?: Record<string, boolean> | null;
} | null): number | null {
  const nodes = miningStats?.nodes;
  if (!nodes || typeof nodes !== 'object' || Object.keys(nodes).length === 0) {
    return null;
  }
  const toggles = miningStats?.nodeToggles;
  if (toggles?.forge_time === false || toggles?.quick_forge === false) {
    return 0;
  }
  const raw = typeof nodes.forge_time === 'number' ? nodes.forge_time : nodes.quick_forge;
  if (typeof raw !== 'number' || !Number.isFinite(raw)) {
    return 0;
  }
  return Math.max(0, Math.min(20, Math.round(raw)));
}

export interface SkyBlockForgeProcessInput {
  type?: string | null;
  id?: string | null;
  slot?: number | null;
  startTime?: number | null;
  starting_time?: number | null;
  notified?: boolean | null;
}

/**
 * Maps active SkyBlock Forge processes into persistent ActiveForgeSlot entries
 * using exact UTC startTime + Quick Forge duration.
 */
export function parseSkyBlockForgeProcesses(params: {
  rawProcesses: SkyBlockForgeProcessInput[];
  items: ItemDefinition[];
  recipes: RecipeDefinition[];
  quickForgeLevel: number;
  moltenForgeActive: boolean;
  existingSlots?: ActiveForgeSlot[];
}): ActiveForgeSlot[] {
  const itemsById = new Map(params.items.map((it) => [it.id, it]));
  const recipesById = new Map(params.recipes.map((r) => [r.itemId, r]));
  const knownIds = new Set(params.items.map((it) => it.id));
  const existing = params.existingSlots ?? [];

  const result: ActiveForgeSlot[] = [];
  const usedSlotNumbers = new Set<number>();

  for (const proc of params.rawProcesses) {
    const slotNum = Math.floor(Number(proc.slot ?? 0));
    const rawStart = Number(proc.startTime ?? proc.starting_time ?? 0);
    const startTime = rawStart > 0 && rawStart < 1e12 ? rawStart * 1000 : rawStart;
    if (!Number.isFinite(slotNum) || slotNum < 1 || slotNum > 7 || !Number.isFinite(startTime) || startTime <= 0) {
      continue;
    }
    if (usedSlotNumbers.has(slotNum)) continue;

    const trackerItemId = mapSkyBlockIdToTrackerItemId(proc.id, null, knownIds);
    if (!trackerItemId) continue;

    const recipe = recipesById.get(trackerItemId);
    const baseDurationSec = recipe && recipe.forgeTimeSec > 0 ? recipe.forgeTimeSec : 0;
    const effectiveDurationSec =
      baseDurationSec > 0
        ? applyQuickForge(baseDurationSec, params.quickForgeLevel, params.moltenForgeActive)
        : 0;
    const endsAt = startTime + effectiveDurationSec * 1000;

    // Preserve previous local notification status if it's the same job
    const matchedExisting = existing.find(
      (s) =>
        s.slotNumber === slotNum &&
        s.itemId === trackerItemId &&
        Math.abs(s.startedAt - startTime) < 5000
    );

    const safeName = itemsById.get(trackerItemId)?.name ?? trackerItemId;
    void safeName;

    usedSlotNumbers.add(slotNum);
    result.push({
      id: matchedExisting?.id ?? `sb_slot_${slotNum}_${startTime}`,
      slotNumber: slotNum,
      itemId: trackerItemId,
      quantity: 1,
      startedAt: startTime,
      endsAt,
      baseDurationSec,
      effectiveDurationSec,
      quickForgeLevel: params.quickForgeLevel,
      notified: Boolean(matchedExisting?.notified),
    });
  }

  result.sort((a, b) => a.slotNumber - b.slotNumber);
  return result;
}

/**
 * Extracts and sorts relevant Mining Pets from a SkyBlock profile's pet list.
 */
export function extractMiningPetsFromProfile(
  rawPets: SkyBlockPetInput[] | undefined,
  knownItemIds?: Set<string>
): CoopMemberPet[] {
  if (!Array.isArray(rawPets) || rawPets.length === 0) return [];
  const result: CoopMemberPet[] = [];

  for (const pet of rawPets) {
    const petType = String(pet?.type ?? '').trim().toUpperCase();
    if (!petType) continue;
    const itemId = PET_TYPE_TO_TRACKER_ID[petType];
    if (!itemId) continue;
    if (knownItemIds && !knownItemIds.has(itemId)) continue;

    const petDef = getPetDefinition(itemId);
    const parsedRarity = normalizePetRarity(pet?.tier);
    const rarity =
      parsedRarity && (!petDef || petDef.rarities.includes(parsedRarity))
        ? parsedRarity
        : petDef?.defaultRarity ?? 'common';
    const rawLevel = pet?.level;
    const level =
      typeof rawLevel === 'number' && Number.isFinite(rawLevel) && rawLevel > 0
        ? Math.round(rawLevel)
        : null;

    result.push({ itemId, rarity, level });
  }

  result.sort((a, b) => {
    const rankDiff = getPetRarityRank(b.rarity) - getPetRarityRank(a.rarity);
    if (rankDiff !== 0) return rankDiff;
    const lvlDiff = (b.level ?? 0) - (a.level ?? 0);
    if (lvlDiff !== 0) return lvlDiff;
    return a.itemId.localeCompare(b.itemId);
  });

  return result;
}

export interface RawSkyBlockArmorSlotItem {
  skyblockId?: string | null;
  name?: string | null;
  lore?: string[] | null;
  enchantments?: Record<string, number> | null;
  attributes?: Record<string, unknown> | null;
  gems?: Record<string, string> | null;
  slot?: string | number | null;
}

const RARITY_KEYWORDS: Array<[string, ItemRarity]> = [
  ['DIVINE', 'divine'],
  ['MYTHIC', 'mythic'],
  ['LEGENDARY', 'legendary'],
  ['EPIC', 'epic'],
  ['RARE', 'rare'],
  ['UNCOMMON', 'uncommon'],
  ['COMMON', 'common'],
];

const COLOR_CODE_TO_RARITY: Record<string, ItemRarity> = {
  b: 'divine',
  d: 'mythic',
  '6': 'legendary',
  '5': 'epic',
  '9': 'rare',
  a: 'uncommon',
  f: 'common',
};

const KNOWN_GEM_TYPES = new Set([
  'jade',
  'amber',
  'topaz',
  'ruby',
  'sapphire',
  'amethyst',
  'jasper',
  'opal',
  'onyx',
  'citrine',
  'aquamarine',
  'peridot',
]);

function stripMcFormatting(text: string): string {
  return text.replace(/§[0-9a-fk-or]/gi, '').trim();
}

function titleCaseWords(raw: string): string {
  return raw
    .trim()
    .split(/[\s_]+/)
    .filter(Boolean)
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase())
    .join(' ');
}

function parsePieceRarity(rawName: string, lore?: string[] | null): ItemRarity {
  if (Array.isArray(lore) && lore.length > 0) {
    for (let i = lore.length - 1; i >= 0; i--) {
      const cleanLine = stripMcFormatting(String(lore[i] ?? '')).toUpperCase();
      if (!cleanLine) continue;
      for (const [kw, rarity] of RARITY_KEYWORDS) {
        if (new RegExp(`\\b${kw}\\b`).test(cleanLine)) {
          return rarity;
        }
      }
    }
  }
  const colorMatch = rawName.match(/§([0-9a-f])/i);
  if (colorMatch) {
    const code = colorMatch[1].toLowerCase();
    if (COLOR_CODE_TO_RARITY[code]) {
      return COLOR_CODE_TO_RARITY[code];
    }
  }
  return 'common';
}

function parseEnchantmentsMap(rawEnch?: Record<string, number> | null): Array<{ name: string; level: number; ultimate: boolean }> {
  const enchantments: Array<{ name: string; level: number; ultimate: boolean }> = [];
  if (!rawEnch || typeof rawEnch !== 'object') return enchantments;
  for (const [enchKey, lvl] of Object.entries(rawEnch)) {
    const numLvl = Number(lvl);
    if (!Number.isFinite(numLvl) || numLvl <= 0) continue;
    const isUltimate = enchKey.toLowerCase().startsWith('ultimate_');
    const cleanedKey = isUltimate ? enchKey.slice('ultimate_'.length) : enchKey;
    enchantments.push({
      name: titleCaseWords(cleanedKey),
      level: Math.round(numLvl),
      ultimate: isUltimate,
    });
  }
  enchantments.sort((a, b) => {
    if (a.ultimate !== b.ultimate) return a.ultimate ? -1 : 1;
    return a.name.localeCompare(b.name);
  });
  return enchantments;
}

function parseGemstonesMap(rawGems?: Record<string, string> | null): WardrobeGemstoneSlot[] {
  const gemstones: WardrobeGemstoneSlot[] = [];
  if (!rawGems || typeof rawGems !== 'object') return gemstones;
  for (const [gemKey, gemVal] of Object.entries(rawGems)) {
    if (gemKey.endsWith('_gem')) continue;
    const qualityRaw = typeof gemVal === 'string' ? gemVal.trim() : '';
    if (!qualityRaw) continue;
    const keyPrefix = gemKey.split('_')[0]?.toLowerCase() ?? '';
    const siblingType = typeof rawGems[`${gemKey}_gem`] === 'string'
      ? String(rawGems[`${gemKey}_gem`]).trim().toLowerCase()
      : '';
    const gemType = KNOWN_GEM_TYPES.has(keyPrefix)
      ? keyPrefix
      : siblingType || keyPrefix || 'gemstone';
    gemstones.push({
      gemType,
      quality: qualityRaw.toLowerCase(),
    });
  }
  return gemstones;
}

function parseItemMetadata(raw: RawSkyBlockArmorSlotItem) {
  const skyblockId = String(raw?.skyblockId ?? '').trim();
  const rawName = String(raw.name ?? skyblockId);
  const cleanName = stripMcFormatting(rawName);
  const attrStars = Number(raw.attributes?.upgrade_level ?? raw.attributes?.dungeon_item_level ?? 0);
  const glyphStars = (cleanName.match(/[✪]/g) ?? []).length;
  const stars = Math.max(glyphStars, Number.isFinite(attrStars) && attrStars > 0 ? Math.round(attrStars) : 0);

  const rawMod = raw.attributes && typeof raw.attributes.modifier === 'string'
    ? raw.attributes.modifier.trim()
    : '';
  const reforge = rawMod ? titleCaseWords(rawMod) : null;

  let baseName = cleanName
    .replace(/[⚚]/g, '')
    .replace(/[✪➊➋➌➍➎]+/g, '')
    .trim();
  if (reforge && baseName.toLowerCase().startsWith(reforge.toLowerCase() + ' ')) {
    baseName = baseName.slice(reforge.length).trim();
  }

  return {
    skyblockId,
    cleanName,
    baseName: baseName || cleanName,
    reforge,
    recombobulated: Number(raw.attributes?.rarity_upgrades ?? 0) > 0,
    stars,
    rarity: parsePieceRarity(rawName, raw.lore),
    enchantments: parseEnchantmentsMap(raw.enchantments),
    gemstones: parseGemstonesMap(raw.gems),
  };
}

function parseArmorPiece(
  slot: ArmorSlotType,
  raw: RawSkyBlockArmorSlotItem,
  knownItemIds?: Set<string>
): WardrobeArmorPiece | null {
  const meta = parseItemMetadata(raw);
  if (!meta.skyblockId) return null;

  const trackerItemId = mapSkyBlockIdToTrackerItemId(meta.skyblockId, meta.baseName, knownItemIds);

  return {
    slot,
    skyblockId: meta.skyblockId,
    trackerItemId,
    name: meta.cleanName,
    baseName: meta.baseName,
    rarity: meta.rarity,
    reforge: meta.reforge,
    recombobulated: meta.recombobulated,
    stars: meta.stars,
    enchantments: meta.enchantments,
    gemstones: meta.gemstones,
  };
}

/**
 * Extracts Equipped Armor + Wardrobe Sets (with Reforge, Rarity, Enchants, Gemstone slots)
 * from raw EliteSkyBlock `armor` and `wardrobe` inventory responses.
 */
export function extractWardrobeSets(params: {
  armorItems?: Record<string, RawSkyBlockArmorSlotItem> | null;
  wardrobeItems?: Record<string, RawSkyBlockArmorSlotItem> | null;
  wardrobeMetadata?: Record<string, unknown> | null;
  knownItemIds?: Set<string>;
}): WardrobeSet[] {
  const setsBySlot = new Map<number, WardrobeSet>();
  const ensureSet = (slotNumber: number, equipped = false): WardrobeSet => {
    let existing = setsBySlot.get(slotNumber);
    if (!existing) {
      existing = { slotNumber, equipped, pieces: {} };
      setsBySlot.set(slotNumber, existing);
    } else if (equipped) {
      existing.equipped = true;
    }
    return existing;
  };

  // 1. Parse Wardrobe container
  if (params.wardrobeItems && typeof params.wardrobeItems === 'object') {
    const rowToSlot: ArmorSlotType[] = ['helmet', 'chestplate', 'leggings', 'boots'];
    for (const [key, rawItem] of Object.entries(params.wardrobeItems)) {
      if (!rawItem || typeof rawItem !== 'object') continue;
      let setNum: number | null = null;
      let armorSlot: ArmorSlotType | null = null;

      const namedMatch = key.match(/^(\d+):(HELMET|CHESTPLATE|LEGGINGS|BOOTS)$/i);
      if (namedMatch) {
        setNum = Number(namedMatch[1]);
        armorSlot = namedMatch[2].toLowerCase() as ArmorSlotType;
      } else if (/^\d+$/.test(key)) {
        const idx = Number(key);
        if (idx >= 0 && idx < 72) {
          const page = Math.floor(idx / 36);
          const rem = idx % 36;
          const row = Math.floor(rem / 9);
          const col = rem % 9;
          armorSlot = rowToSlot[row] ?? null;
          setNum = page * 9 + col + 1;
        }
      }

      if (setNum === null || setNum <= 0 || !armorSlot) continue;
      const piece = parseArmorPiece(armorSlot, rawItem, params.knownItemIds);
      if (!piece) continue;
      const targetSet = ensureSet(setNum, false);
      targetSet.pieces[armorSlot] = piece;
    }
  }

  // 2. Parse Equipped Armor (slots 3=helmet, 2=chestplate, 1=leggings, 0=boots)
  if (params.armorItems && typeof params.armorItems === 'object') {
    const armorSlotMap: Record<string, ArmorSlotType> = {
      '3': 'helmet',
      '2': 'chestplate',
      '1': 'leggings',
      '0': 'boots',
    };
    const equippedPieces: Partial<Record<ArmorSlotType, WardrobeArmorPiece>> = {};
    let hasAnyEquipped = false;

    for (const [key, rawItem] of Object.entries(params.armorItems)) {
      if (!rawItem || typeof rawItem !== 'object') continue;
      const slotKey = String(rawItem.slot ?? key);
      const armorSlot = armorSlotMap[slotKey];
      if (!armorSlot) continue;
      const piece = parseArmorPiece(armorSlot, rawItem, params.knownItemIds);
      if (piece) {
        equippedPieces[armorSlot] = piece;
        hasAnyEquipped = true;
      }
    }

    if (hasAnyEquipped) {
      const metaSlot = Number(
        params.wardrobeMetadata?.equipped_set ?? params.wardrobeMetadata?.equipped_slot ?? 0
      );
      const equippedSlotNumber = Number.isFinite(metaSlot) && metaSlot > 0 ? Math.round(metaSlot) : 0;
      const targetSet = ensureSet(equippedSlotNumber, true);
      targetSet.equipped = true;
      for (const slot of ['helmet', 'chestplate', 'leggings', 'boots'] as const) {
        if (equippedPieces[slot]) {
          targetSet.pieces[slot] = equippedPieces[slot];
        }
      }
    }
  }

  return [...setsBySlot.values()]
    .filter((set) => Object.keys(set.pieces).length > 0)
    .sort((a, b) => {
      if (a.equipped !== b.equipped) return a.equipped ? -1 : 1;
      return a.slotNumber - b.slotNumber;
    });
}

function resolveInstalledDrillPart(
  slot: DrillPartSlot,
  rawPartId: unknown,
  itemsById: Map<string, ItemDefinition>,
  knownIds: Set<string>
): InstalledDrillPart | null {
  if (typeof rawPartId !== 'string') return null;
  const cleaned = rawPartId.trim();
  if (!cleaned) return null;
  const trackerItemId = mapSkyBlockIdToTrackerItemId(cleaned, null, knownIds);
  const catalogItem = trackerItemId ? itemsById.get(trackerItemId) : undefined;
  return {
    slot,
    skyblockId: cleaned.toUpperCase(),
    trackerItemId,
    name: catalogItem?.name ?? titleCaseWords(cleaned),
    rarity: catalogItem?.rarity ?? 'rare',
  };
}

/**
 * Extracts Drills from container items including installed Drill Parts,
 * Enchantments, Gemstone Slots, Reforge, Recombobulator, Stars & Divan's Powder Coating.
 */
export function extractSyncedDrills(params: {
  containerItems?: SkyBlockContainerItemInput[];
  items: ItemDefinition[];
}): SyncedDrill[] {
  if (!Array.isArray(params.containerItems) || params.containerItems.length === 0) {
    return [];
  }
  const itemsById = new Map(params.items.map((it) => [it.id, it]));
  const knownIds = new Set(params.items.map((it) => it.id));
  const seenUuids = new Set<string>();
  const drills: SyncedDrill[] = [];

  for (const entry of params.containerItems) {
    if (!entry) continue;
    const uuid = typeof entry.uuid === 'string' && entry.uuid.trim() ? entry.uuid.trim() : null;
    if (uuid) {
      if (seenUuids.has(uuid)) continue;
      seenUuids.add(uuid);
    }

    const skyblockId = String(entry.skyblockId ?? '').trim();
    if (!skyblockId) continue;

    const meta = parseItemMetadata({
      skyblockId,
      name: entry.name ?? null,
      lore: entry.lore ?? null,
      enchantments: entry.enchantments ?? null,
      attributes: entry.attributes ?? null,
      gems: entry.gems ?? null,
    });
    const trackerItemId = mapSkyBlockIdToTrackerItemId(skyblockId, meta.baseName, knownIds);
    const catalogItem = trackerItemId ? itemsById.get(trackerItemId) : undefined;
    const isDrill =
      (trackerItemId && classifyStorageCategory(trackerItemId, catalogItem) === 'drills') ||
      skyblockId.toUpperCase().includes('_DRILL') ||
      skyblockId.toUpperCase() === 'DIVAN_DRILL';
    if (!isDrill) continue;

    const attrs = entry.attributes ?? {};
    drills.push({
      uuid,
      skyblockId: skyblockId.toUpperCase(),
      trackerItemId,
      name: meta.cleanName,
      baseName: meta.baseName,
      rarity: meta.rarity,
      reforge: meta.reforge,
      recombobulated: meta.recombobulated,
      stars: meta.stars,
      powderCoated: Number((attrs as Record<string, unknown>).divan_powder_coating ?? 0) > 0,
      enchantments: meta.enchantments,
      gemstones: meta.gemstones,
      parts: {
        fuelTank: resolveInstalledDrillPart('fuel_tank', (attrs as Record<string, unknown>).drill_part_fuel_tank, itemsById, knownIds),
        engine: resolveInstalledDrillPart('engine', (attrs as Record<string, unknown>).drill_part_engine, itemsById, knownIds),
        upgradeModule: resolveInstalledDrillPart(
          'upgrade_module',
          (attrs as Record<string, unknown>).drill_part_upgrade_module,
          itemsById,
          knownIds
        ),
      },
    });
  }

  return drills;
}

const HOTM_NODE_MIN_TIER: Array<[string, number]> = [
  ['gemstone_infusion', 10],
  ['rags_to_riches', 10],
  ['mining_master', 10],
  ['gifts_from_the_departed', 10],
  ['steady_hand', 10],
  ['sheer_force', 10],
  ['warm_hearted', 9],
  ['dust_collector', 9],
  ['daily_grind', 9],
  ['strong_arm', 9],
  ['eager_adventurer', 9],
  ['subterranean_fisher', 8],
  ['surveyor', 8],
  ['mineshaft_mayhem', 8],
  ['no_stone_unturned', 8],
  ['powder_buff', 7],
  ['mining_speed_2', 7],
  ['mining_fortune_2', 7],
  ['speedy_mineman', 7],
  ['gem_lover', 6],
  ['great_explorer', 6],
  ['maniac_miner', 6],
  ['mole', 6],
  ['professional', 6],
  ['fortunate_mineman', 6],
  ['blockhead', 6],
  ['keep_it_cool', 6],
  ['lonesome_miner', 6],
  ['core_of_the_mountain', 5],
  ['special_0', 5],
  ['goblin_killer', 5],
  ['star_powder', 5],
  ['daily_effect', 5],
  ['sky_mall', 5],
  ['efficient_miner', 4],
  ['front_loaded', 4],
  ['precision_mining', 4],
  ['old_school', 4],
  ['mining_madness', 4],
  ['daily_powder', 4],
  ['forge_time', 3],
  ['quick_forge', 3],
  ['pickobulus', 3],
  ['luck_of_the_cave', 3],
  ['crystallized', 3],
  ['seasoned_mineman', 3],
  ['titanium_insanium', 2],
  ['mining_speed_boost', 2],
  ['mining_fortune', 2],
  ['mining_speed', 1],
];

function parsePowderStat(raw?: { available?: number; spent?: number; total?: number } | null): PowderStat | null {
  if (!raw || typeof raw !== 'object') return null;
  const available = Math.max(0, Math.round(Number(raw.available ?? 0)));
  const rawSpent = Number(raw.spent ?? 0);
  const spentAbs = Number.isFinite(rawSpent) ? Math.abs(Math.round(rawSpent)) : 0;
  const rawTotal = Number(raw.total ?? 0);
  // EliteSkyBlock often returns negative spent with total = available + spent; recover true total safely.
  const total =
    rawSpent < 0
      ? available + spentAbs
      : Math.max(available + spentAbs, Number.isFinite(rawTotal) ? Math.round(rawTotal) : 0);
  if (!Number.isFinite(available) || !Number.isFinite(total)) return null;
  return { available, total };
}

const HOTM_CUMULATIVE_XP = [
  0, // HotM 1
  3_000, // HotM 2
  12_000, // HotM 3
  37_000, // HotM 4
  97_000, // HotM 5
  197_000, // HotM 6
  347_000, // HotM 7
  557_000, // HotM 8
  847_000, // HotM 9
  1_247_000, // HotM 10
];

function deriveHotmLevelFromXp(xp: number): number {
  let lvl = 1;
  for (let i = 1; i < HOTM_CUMULATIVE_XP.length; i++) {
    if (xp >= HOTM_CUMULATIVE_XP[i]) {
      lvl = i + 1;
    } else {
      break;
    }
  }
  return lvl;
}

/**
 * Extracts HotM level (with reliable fallback inference from XP/PotM/nodes/powder),
 * Peak/Core of the Mountain level, and Mithril / Gemstone / Glacite powder stats.
 */
export function extractMiningProfileStats(
  miningStats?: SkyBlockMiningStatsInput | null,
  activeSlots?: ActiveForgeSlot[]
): MiningProfileStats | null {
  if (!miningStats && (!activeSlots || activeSlots.length === 0)) {
    return null;
  }

  const rawPotm = Number(
    miningStats?.peakOfTheMountainLevel ??
      miningStats?.nodes?.core_of_the_mountain ??
      miningStats?.nodes?.special_0 ??
      NaN
  );
  const potmLevel =
    Number.isFinite(rawPotm) && rawPotm >= 0 ? Math.max(0, Math.min(10, Math.round(rawPotm))) : null;

  const mithrilPowder = parsePowderStat(miningStats?.powder?.mithril);
  const gemstonePowder = parsePowderStat(miningStats?.powder?.gemstone);
  const glacitePowder = parsePowderStat(miningStats?.powder?.glacite);

  const rawXp = Number(miningStats?.experience ?? NaN);
  const hotmFromXp = Number.isFinite(rawXp) && rawXp > 0 ? deriveHotmLevelFromXp(rawXp) : null;

  const rawHotm = Number(miningStats?.hotmLevel ?? NaN);
  let hotmLevel: number | null =
    hotmFromXp ??
    (Number.isFinite(rawHotm) && rawHotm >= 1 ? Math.max(1, Math.min(10, Math.round(rawHotm))) : null);

  // Only infer HotM level from heuristics when neither XP nor an explicit HotM >= 2 was provided
  // (EliteSkyBlock often sends hotmLevel: 1 as a placeholder when experience is absent).
  if (hotmFromXp === null && (hotmLevel === null || hotmLevel <= 1)) {
    let inferredMinHotm = hotmLevel ?? 0;
    if (potmLevel !== null && potmLevel >= 1) {
      inferredMinHotm = Math.max(inferredMinHotm, potmLevel >= 6 ? Math.min(10, potmLevel) : 5);
    }
    const nodes = miningStats?.nodes;
    if (nodes && typeof nodes === 'object') {
      for (const [nodeKey, minTier] of HOTM_NODE_MIN_TIER) {
        if (Number(nodes[nodeKey] ?? 0) > 0) {
          inferredMinHotm = Math.max(inferredMinHotm, minTier);
        }
      }
    }
    if ((glacitePowder?.total ?? 0) > 0 || Number(miningStats?.glacite?.mineshaftsEntered ?? 0) > 0) {
      inferredMinHotm = Math.max(inferredMinHotm, 7);
    }
    if ((gemstonePowder?.total ?? 0) > 0 || Number(miningStats?.crystalNucleusRuns ?? 0) > 0) {
      inferredMinHotm = Math.max(inferredMinHotm, 3);
    }
    const maxObservedSlot = Math.max(
      activeSlots?.length ?? 0,
      ...(activeSlots?.map((s) => s.slotNumber) ?? [0])
    );
    if (maxObservedSlot >= 2) {
      inferredMinHotm = Math.max(inferredMinHotm, Math.min(7, maxObservedSlot));
    }

    if (inferredMinHotm > 0) {
      hotmLevel = inferredMinHotm;
    }
  }

  if (
    hotmLevel === null &&
    potmLevel === null &&
    mithrilPowder === null &&
    gemstonePowder === null &&
    glacitePowder === null
  ) {
    return null;
  }

  const perkLevels: Record<string, number> = {};
  for (const [key, value] of Object.entries(miningStats?.nodes ?? {})) {
    const n = Number(value);
    if (Number.isFinite(n) && n > 0) perkLevels[key] = Math.round(n);
  }

  return {
    hotmLevel,
    potmLevel,
    mithrilPowder,
    gemstonePowder,
    glacitePowder,
    perkLevels: Object.keys(perkLevels).length > 0 ? perkLevels : null,
  };
}

/**
 * Derives a player's maximum unlocked Forge slots (1..7) from HotM + PotM levels
 * (HotM 2..7 grant slots 2..7; legacy PotM >= 2 grants >= 5; falls back to 5 when unknown).
 */
export function deriveMaxForgeSlots(params: {
  hotmLevel?: number | null;
  potmLevel?: number | null;
  activeSlots?: ActiveForgeSlot[];
}): number {
  const activeCount = params.activeSlots?.length ?? 0;
  const highestSlot = Math.max(0, ...(params.activeSlots?.map((s) => s.slotNumber) ?? [0]));
  const observed = Math.max(activeCount, highestSlot);

  const hasHotm = typeof params.hotmLevel === 'number' && Number.isFinite(params.hotmLevel);
  const hasPotm = typeof params.potmLevel === 'number' && Number.isFinite(params.potmLevel);

  if (!hasHotm && !hasPotm) {
    return Math.min(7, Math.max(5, observed));
  }

  const effectivePotm = hasPotm ? Math.max(0, Math.round(params.potmLevel!)) : 0;
  const effectiveHotm = hasHotm
    ? Math.max(0, Math.round(params.hotmLevel!))
    : effectivePotm >= 1
      ? Math.max(5, Math.min(10, effectivePotm))
      : 0;

  const fromHotm = effectiveHotm < 2 ? 0 : Math.min(7, effectiveHotm);
  const fromPotm = effectivePotm >= 2 ? 5 : 0;

  return Math.min(7, Math.max(fromHotm, fromPotm, observed));
}

function hasMoltenForgePerk(perks: unknown): boolean {
  if (!Array.isArray(perks)) return false;
  return perks.some((perk: any) => {
    const name = String(perk?.name ?? '');
    const desc = stripMcFormatting(String(perk?.description ?? ''));
    if (/molten\s*forge/i.test(name)) return true;
    return /forge/i.test(desc) && /25%/.test(desc);
  });
}

/**
 * Checks Hypixel's public `/v2/resources/skyblock/election` payload for Cole's
 * Molten Forge perk (-25% forge time), including Mayor, Minister, or Jerry.
 */
export function parseHypixelElectionForMoltenForge(
  payload: unknown,
  checkedAt = Date.now()
): MayorStatus {
  const mayor = (payload as any)?.mayor;
  if (!mayor || typeof mayor !== 'object') {
    return {
      mayorName: null,
      ministerName: null,
      moltenForgeDetected: false,
      source: 'none',
      checkedAt,
    };
  }

  const mayorName = mayor.name ? String(mayor.name).trim() : null;
  const minister = mayor.minister && typeof mayor.minister === 'object' ? mayor.minister : null;
  const ministerName = minister?.name ? String(minister.name).trim() : null;

  const mayorHasMoltenForge = hasMoltenForgePerk(mayor.perks);
  const ministerPerks = Array.isArray(minister?.perks)
    ? minister.perks
    : minister?.perk
      ? [minister.perk]
      : [];
  const ministerHasMoltenForge = hasMoltenForgePerk(ministerPerks);

  if (mayorHasMoltenForge) {
    const isJerry = Boolean(mayorName && mayorName.toLowerCase() === 'jerry');
    return {
      mayorName,
      ministerName,
      moltenForgeDetected: true,
      source: isJerry ? 'jerry' : 'mayor',
      checkedAt,
    };
  }

  if (ministerHasMoltenForge) {
    return {
      mayorName,
      ministerName,
      moltenForgeDetected: true,
      source: 'minister',
      checkedAt,
    };
  }

  return {
    mayorName,
    ministerName,
    moltenForgeDetected: false,
    source: 'none',
    checkedAt,
  };
}
