import { describe, expect, it } from 'vitest';
import {
  classifyStorageCategory,
  COMPRESSION_FAMILIES,
  formatCompactNumber,
  formatCompactPoolEntry,
  formatWholeTierAmount,
  STORAGE_CATEGORY_ORDER,
} from '../compression.js';
import { applyQuickForge, formatForgeFinishTime } from '../forgeTime.js';
import { SEED_ITEMS, SEED_RECIPES } from '../seedData.js';
import {
  aggregateSkyBlockInventory,
  deriveMaxForgeSlots,
  extractMiningPetsFromProfile,
  extractMiningProfileStats,
  extractQuickForgeLevel,
  extractSyncedDrills,
  extractWardrobeSets,
  mapSkyBlockIdToTrackerItemId,
  mergeSyncedInventoryPool,
  parseHypixelElectionForMoltenForge,
  parseSkyBlockForgeProcesses,
} from '../skyblockSync.js';

describe('SkyBlock profile sync mapping, modes, Forge slots & HotM Quick Forge', () => {
  const knownIds = new Set(SEED_ITEMS.map((i) => i.id));

  it('maps relevant Hypixel SkyBlock item IDs and ignores unrelated items', () => {
    expect(mapSkyBlockIdToTrackerItemId('MITHRIL_ORE', null, knownIds)).toBe('mithril');
    expect(mapSkyBlockIdToTrackerItemId('ENCHANTED_DIAMOND_BLOCK', null, knownIds)).toBe('enchanted_diamond_block');
    expect(mapSkyBlockIdToTrackerItemId('REFINED_DIAMOND', null, knownIds)).toBe('refined_diamond');
    expect(mapSkyBlockIdToTrackerItemId('DRILL_ENGINE', null, knownIds)).toBe('drill_motor');
    expect(mapSkyBlockIdToTrackerItemId('FUEL_TANK', null, knownIds)).toBe('fuel_canister');
    expect(mapSkyBlockIdToTrackerItemId('DIVAN_HELMET', null, knownIds)).toBe('helmet_of_divan');
    expect(mapSkyBlockIdToTrackerItemId('TITANIUM_DRILL_4', null, knownIds)).toBe('titanium_drill_dr_x655');
    expect(mapSkyBlockIdToTrackerItemId('FINE_JADE_GEM', null, knownIds)).toBe('fine_jade_gemstone');
    expect(mapSkyBlockIdToTrackerItemId('PERFECT_TOPAZ_GEM', null, knownIds)).toBe('perfect_topaz_gemstone');

    // Unrelated SkyBlock items must be ignored so the pool stays focused
    expect(mapSkyBlockIdToTrackerItemId('HYPERION', null, knownIds)).toBeNull();
    expect(mapSkyBlockIdToTrackerItemId('ROTTEN_FLESH', null, knownIds)).toBeNull();

    // New mining armors, tools, equipment & Hard Stone tiers
    expect(mapSkyBlockIdToTrackerItemId('ENCHANTED_HARD_STONE', null, knownIds)).toBe('enchanted_hard_stone');
    expect(mapSkyBlockIdToTrackerItemId('CONCENTRATED_STONE', null, knownIds)).toBe('concentrated_stone');
    expect(mapSkyBlockIdToTrackerItemId('SORROW_CHESTPLATE', null, knownIds)).toBe('sorrow_chestplate');
    expect(mapSkyBlockIdToTrackerItemId('ARMOR_OF_YOG_HELMET', null, knownIds)).toBe('yog_helmet');
    expect(mapSkyBlockIdToTrackerItemId('GLOSSY_MINERAL_BOOTS', null, knownIds)).toBe('glossy_mineral_boots');
    expect(mapSkyBlockIdToTrackerItemId('GEMSTONE_GAUNTLET', null, knownIds)).toBe('gemstone_gauntlet');
    expect(mapSkyBlockIdToTrackerItemId('DIVAN_POWDER_COATING', null, knownIds)).toBe('divans_powder_coating');
    expect(mapSkyBlockIdToTrackerItemId('DWARVEN_HANDWARMERS', null, knownIds)).toBe('dwarven_handwarmers');
    expect(mapSkyBlockIdToTrackerItemId('TITANIUM_BELT', null, knownIds)).toBe('titanium_belt');
    expect(mapSkyBlockIdToTrackerItemId('FROZEN_SCUTE', null, knownIds)).toBe('frozen_scute');
    expect(mapSkyBlockIdToTrackerItemId('BURNING_EYE', null, knownIds)).toBe('burning_eye');
  });

  it('syncs Mining Pets with exact rarity keys and keeps equipment/armors cleanly in separate gear pool', () => {
    const agg = aggregateSkyBlockInventory({
      sackCounts: {
        HARD_STONE: 1000,
        ENCHANTED_HARD_STONE: 2, // 2 * 576 = 1152
      },
      containerItems: [
        { skyblockId: 'SORROW_HELMET', count: 1 },
        { skyblockId: 'DWARVEN_HANDWARMERS', count: 1 },
        { skyblockId: 'GEMSTONE_GAUNTLET', count: 1 },
        { skyblockId: 'DIVAN_POWDER_COATING', count: 1 },
      ],
      pets: [
        { type: 'SCATHA', tier: 'LEGENDARY', level: 100 },
        { type: 'BAL', tier: 'EPIC', level: 100 },
        { type: 'GLACITE_GOLEM', tier: 'LEGENDARY', level: 85 },
        { type: 'ENDER_DRAGON', tier: 'LEGENDARY', level: 100 }, // ignored
      ],
      items: SEED_ITEMS,
      recipes: SEED_RECIPES,
    });

    expect(agg.syncedPool['hard_stone']).toBe(2152);
    expect(agg.syncedPool['sorrow_helmet']).toBe(1);
    expect(agg.syncedPool['dwarven_handwarmers']).toBe(1);
    expect(agg.syncedPool['gemstone_gauntlet']).toBe(1);
    expect(agg.syncedPool['divans_powder_coating']).toBe(1);
    expect(agg.syncedPool['scatha_pet']).toBe(1);
    expect(agg.syncedPool['scatha_pet__legendary']).toBe(1);
    expect(agg.syncedPool['bal_pet']).toBe(1);
    expect(agg.syncedPool['bal_pet__epic']).toBe(1);
    expect(agg.syncedPool['glacite_golem_pet']).toBe(1);
    expect(agg.syncedPool['glacite_golem_pet__legendary']).toBe(1);
  });

  it('keeps forged items strictly separated from craftable raw pools across Inventory, Backpacks & Sacks', () => {
    const agg = aggregateSkyBlockInventory({
      sackCounts: {
        DIAMOND: 200,
        ENCHANTED_DIAMOND: 10, // 10 * 160 = 1600
        FINE_JADE_GEM: 2, // 2 * 6400 = 12800 rough jade
        HYPERION: 1, // Ignored
      },
      containerItems: [
        { skyblockId: 'ENCHANTED_DIAMOND_BLOCK', count: 2 }, // 2 * 25600 = 51200
        { skyblockId: 'REFINED_DIAMOND', count: 1 }, // Forged! MUST stay in 'refined_diamond', NEVER convert into diamond!
        { skyblockId: 'GOLDEN_PLATE', count: 3 },
        { skyblockId: 'PERFECT_JADE_GEM', count: 4 },
      ],
      items: SEED_ITEMS,
      recipes: SEED_RECIPES,
    });

    // Craftable diamonds: 200 + 1600 + 51200 = 53,000 (refined_diamond is NOT added here!)
    expect(agg.syncedPool['diamond']).toBe(53000);
    expect(agg.syncedPool['refined_diamond']).toBe(1);
    expect(agg.syncedPool['golden_plate']).toBe(3);
    expect(agg.syncedPool['rough_jade_gemstone']).toBe(12800);
    expect(agg.syncedPool['perfect_jade_gemstone']).toBe(4);
    expect(agg.syncedPool['hyperion']).toBeUndefined();
  });

  it('supports both replace mode and max (keep higher) mode when merging inventory', () => {
    const currentPool = {
      diamond: 100000,
      titanium: 500,
      refined_diamond: 2,
    };
    const syncedPool = {
      diamond: 25600,
      titanium: 2000,
    };
    const managedKeys = new Set(['diamond', 'titanium', 'refined_diamond']);

    const replaced = mergeSyncedInventoryPool({
      currentPool,
      syncedPool,
      mode: 'replace',
      managedKeys,
    });
    expect(replaced['diamond']).toBe(25600);
    expect(replaced['titanium']).toBe(2000);
    expect(replaced['refined_diamond']).toBeUndefined();

    const maxed = mergeSyncedInventoryPool({
      currentPool,
      syncedPool,
      mode: 'max',
      managedKeys,
    });
    expect(maxed['diamond']).toBe(100000);
    expect(maxed['titanium']).toBe(2000);
    expect(maxed['refined_diamond']).toBe(2);
  });

  it('extracts HotM Quick Forge level (0..20) from both forge_time and quick_forge keys and handles disabled perk toggles', () => {
    expect(extractQuickForgeLevel(null)).toBeNull();
    expect(extractQuickForgeLevel({ nodes: {} })).toBeNull();
    expect(extractQuickForgeLevel({ nodes: { quick_forge: 15 }, nodeToggles: { quick_forge: true } })).toBe(15);
    expect(extractQuickForgeLevel({ nodes: { forge_time: 18 }, nodeToggles: { forge_time: true } })).toBe(18);
    expect(extractQuickForgeLevel({ nodes: { quick_forge: 20 }, nodeToggles: { quick_forge: false } })).toBe(0);
    expect(extractQuickForgeLevel({ nodes: { forge_time: 20 }, nodeToggles: { forge_time: false } })).toBe(0);
    expect(extractQuickForgeLevel({ nodes: { quick_forge: 25 } })).toBe(20);
  });

  it('parses active Forge processes with exact UTC timestamps and preserves prior notification state', () => {
    const startMs = 1_750_000_000_000;
    const expectedDurSec = applyQuickForge(12 * 3600, 20, false); // Refined Titanium 12h with QF 20 (-30%) = 30240s

    const slots = parseSkyBlockForgeProcesses({
      rawProcesses: [
        { type: 'REFINING', id: 'REFINED_TITANIUM', slot: 1, startTime: startMs },
        { type: 'FORGE', id: 'GOLDEN_PLATE', slot: 2, startTime: startMs + 5000 },
        { type: 'PETS', id: 'PENGUIN', slot: 3, startTime: startMs }, // Non-mining unknown item ignored
      ],
      items: SEED_ITEMS,
      recipes: SEED_RECIPES,
      quickForgeLevel: 20,
      moltenForgeActive: false,
      existingSlots: [
        {
          id: 'existing_1',
          slotNumber: 1,
          itemId: 'refined_titanium',
          quantity: 1,
          startedAt: startMs,
          endsAt: startMs + expectedDurSec * 1000,
          baseDurationSec: 12 * 3600,
          effectiveDurationSec: expectedDurSec,
          quickForgeLevel: 20,
          notified: true,
        },
      ],
    });

    expect(slots).toHaveLength(2);
    expect(slots[0].itemId).toBe('refined_titanium');
    expect(slots[0].startedAt).toBe(startMs);
    expect(slots[0].effectiveDurationSec).toBe(expectedDurSec);
    expect(slots[0].endsAt).toBe(startMs + expectedDurSec * 1000);
    expect(slots[0].notified).toBe(true);

    expect(slots[1].itemId).toBe('golden_plate');
    expect(slots[1].slotNumber).toBe(2);
    expect(slots[1].notified).toBe(false);
  });

  it('extracts and sorts Co-op mining pets by rarity rank and level', () => {
    const pets = extractMiningPetsFromProfile(
      [
        { type: 'BAL', tier: 'EPIC', level: 100 },
        { type: 'SCATHA', tier: 'LEGENDARY', level: 92 },
        { type: 'SCATHA', tier: 'LEGENDARY', level: 100 },
        { type: 'ARMADILLO', tier: 'MYTHIC', level: 100 },
        { type: 'ENDER_DRAGON', tier: 'LEGENDARY', level: 100 }, // ignored
      ],
      knownIds
    );

    expect(pets).toHaveLength(4);
    expect(pets[0]).toEqual({ itemId: 'armadillo_pet', rarity: 'mythic', level: 100 });
    expect(pets[1]).toEqual({ itemId: 'scatha_pet', rarity: 'legendary', level: 100 });
    expect(pets[2]).toEqual({ itemId: 'scatha_pet', rarity: 'legendary', level: 92 });
    expect(pets[3]).toEqual({ itemId: 'bal_pet', rarity: 'epic', level: 100 });
  });

  it('never derives phantom upgrade-chain predecessors for DR-X555 and deduplicates by UUID', () => {
    const agg = aggregateSkyBlockInventory({
      containerItems: [
        { skyblockId: 'TITANIUM_DRILL_3', count: 1, uuid: 'drill-uuid-1' },
        { skyblockId: 'TITANIUM_DRILL_3', count: 1, uuid: 'drill-uuid-1' }, // duplicate UUID ignored
      ],
      items: SEED_ITEMS,
      recipes: SEED_RECIPES,
    });

    expect(agg.syncedPool['titanium_drill_dr_x555']).toBe(1);
    expect(agg.syncedPool['titanium_drill_dr_x455']).toBeUndefined();
    expect(agg.syncedPool['titanium_drill_dr_x355']).toBeUndefined();

    // Even in 'max' mode, stale DR-X455/DR-X355 are removed once upgraded to DR-X555
    const mergedMax = mergeSyncedInventoryPool({
      currentPool: {
        titanium_drill_dr_x355: 1,
        titanium_drill_dr_x455: 1,
        diamond: 5000,
      },
      syncedPool: agg.syncedPool,
      mode: 'max',
      managedKeys: new Set(['titanium_drill_dr_x355', 'titanium_drill_dr_x455', 'titanium_drill_dr_x555']),
      recipes: SEED_RECIPES,
    });
    expect(mergedMax['titanium_drill_dr_x555']).toBe(1);
    expect(mergedMax['titanium_drill_dr_x455']).toBeUndefined();
    expect(mergedMax['titanium_drill_dr_x355']).toBeUndefined();
    expect(mergedMax['diamond']).toBe(5000);

    // If player actually owns both DR-X455 and DR-X555 in-game, both remain
    const mergedWithBoth = mergeSyncedInventoryPool({
      currentPool: { titanium_drill_dr_x355: 1 },
      syncedPool: { titanium_drill_dr_x555: 1, titanium_drill_dr_x455: 1 },
      mode: 'max',
      managedKeys: new Set(['titanium_drill_dr_x355', 'titanium_drill_dr_x455', 'titanium_drill_dr_x555']),
      recipes: SEED_RECIPES,
    });
    expect(mergedWithBoth['titanium_drill_dr_x555']).toBe(1);
    expect(mergedWithBoth['titanium_drill_dr_x455']).toBe(1);
    expect(mergedWithBoth['titanium_drill_dr_x355']).toBeUndefined();
  });

  it('extracts equipped Armor & Wardrobe sets with reforges, recombed rarity, enchants & gemstones', () => {
    const sets = extractWardrobeSets({
      knownItemIds: knownIds,
      wardrobeMetadata: { equipped_set: '2', equipped_slot: '2' },
      armorItems: {
        '3': {
          slot: '3',
          skyblockId: 'GLOSSY_MINERAL_HELMET',
          name: '§dJaded Glossy Mineral Helmet',
          lore: ['§d§lMYTHIC HELMET'],
          attributes: { modifier: 'jaded', rarity_upgrades: '1' },
          enchantments: { growth: 5, protection: 5 },
          gems: { MINING_0: 'PERFECT', MINING_0_gem: 'TOPAZ' },
        },
        '0': {
          slot: '0',
          skyblockId: 'GLOSSY_MINERAL_BOOTS',
          name: '§6Wise Glossy Mineral Boots',
          lore: ['§6§lLEGENDARY BOOTS'],
          attributes: { modifier: 'wise' },
        },
      },
      wardrobeItems: {
        '1:HELMET': {
          slot: '1:HELMET',
          skyblockId: 'DIVAN_HELMET',
          name: '§dJaded Helmet of Divan',
          lore: ['§d§lMYTHIC HELMET'],
          attributes: { modifier: 'jaded', rarity_upgrades: '1' },
          enchantments: { protection: 5, growth: 5 },
          gems: { JADE_0: 'PERFECT', TOPAZ_0: 'FLAWLESS' },
        },
        '3:CHESTPLATE': {
          slot: '3:CHESTPLATE',
          skyblockId: 'WISE_DRAGON_CHESTPLATE',
          name: '§6Necrotic Wise Dragon Chestplate §6✪✪✪✪✪',
          lore: ['§6§lLEGENDARY DUNGEON CHESTPLATE'],
          attributes: { modifier: 'necrotic' },
          enchantments: { ultimate_wisdom: 5, growth: 5 },
        },
      },
    });

    expect(sets).toHaveLength(3);
    expect(sets[0].equipped).toBe(true);
    expect(sets[0].slotNumber).toBe(2);
    expect(sets[0].pieces.helmet?.baseName).toBe('Glossy Mineral Helmet');
    expect(sets[0].pieces.helmet?.reforge).toBe('Jaded');
    expect(sets[0].pieces.helmet?.rarity).toBe('mythic');
    expect(sets[0].pieces.helmet?.recombobulated).toBe(true);
    expect(sets[0].pieces.helmet?.gemstones).toEqual([{ gemType: 'topaz', quality: 'perfect' }]);
    expect(sets[0].pieces.boots?.reforge).toBe('Wise');
    expect(sets[0].pieces.boots?.rarity).toBe('legendary');

    const slot1 = sets.find((s) => s.slotNumber === 1)!;
    expect(slot1.pieces.helmet?.trackerItemId).toBe('helmet_of_divan');
    expect(slot1.pieces.helmet?.gemstones).toEqual([
      { gemType: 'jade', quality: 'perfect' },
      { gemType: 'topaz', quality: 'flawless' },
    ]);

    const slot3 = sets.find((s) => s.slotNumber === 3)!;
    expect(slot3.pieces.chestplate?.trackerItemId).toBeNull();
    expect(slot3.pieces.chestplate?.stars).toBe(5);
    expect(slot3.pieces.chestplate?.enchantments[0]).toEqual({
      name: 'Wisdom',
      level: 5,
      ultimate: true,
    });
  });

  it('formats compact storage quantities as whole integers with multi-tier tooltips', () => {
    const exactBlocks = formatCompactPoolEntry(25600 * 5, COMPRESSION_FAMILIES.diamond, 'de');
    expect(exactBlocks.tier?.id).toBe('block');
    expect(exactBlocks.formattedQty).toBe('5');
    expect(exactBlocks.breakdownTooltip).toBe('5× Enchanted Diamond Block (128.000 Diamond)');

    // 15.1 blocks floors cleanly to 15 with full breakdown tooltip
    const partialBlocks = formatCompactPoolEntry(15 * 25600 + 16 * 160, COMPRESSION_FAMILIES.diamond, 'en');
    expect(partialBlocks.tier?.id).toBe('block');
    expect(partialBlocks.formattedQty).toBe('15');
    expect(partialBlocks.breakdownTooltip).toBe('15× Enchanted Diamond Block + 16× Enchanted Diamond');

    // 1.17 blocks (30,000) steps down to Enchanted Diamond (187 floored, not decimal)
    const awkwardFraction = formatCompactPoolEntry(30000, COMPRESSION_FAMILIES.diamond, 'de');
    expect(awkwardFraction.tier?.id).toBe('enchanted');
    expect(awkwardFraction.formattedQty).toBe('187');
    expect(awkwardFraction.breakdownTooltip).toBe('1× Enchanted Diamond Block + 27× Enchanted Diamond + 80× Diamond');

    const smallFraction = formatCompactPoolEntry(1200, COMPRESSION_FAMILIES.diamond, 'de');
    expect(smallFraction.tier?.id).toBe('enchanted');
    expect(smallFraction.formattedQty).toBe('7');
    expect(smallFraction.breakdownTooltip).toBe('7× Enchanted Diamond + 80× Diamond');

    const thousandsDe = formatCompactPoolEntry(1280, null, 'de');
    expect(thousandsDe.formattedQty).toBe('1.280');

    const thousandsEn = formatCompactPoolEntry(1280, null, 'en');
    expect(thousandsEn.formattedQty).toBe('1,280');

    // Un-tiered decimals (e.g. 20.01) floor cleanly to whole integer
    expect(formatCompactPoolEntry(20.01, null, 'en').formattedQty).toBe('20');
    expect(formatWholeTierAmount(15.1 * 160, 160, 'de', 'floor').formatted).toBe('15');
    expect(formatCompactNumber(14_631_950, 'en')).toBe('14.6M');
    expect(formatCompactNumber(14_631_950, 'de')).toBe('14,6M');
  });

  it('detects Mayor Cole, Minister Cole, and Jerry Molten Forge perks from Hypixel Election API', () => {
    const mayorCole = parseHypixelElectionForMoltenForge({
      mayor: {
        name: 'Cole',
        perks: [{ name: 'Molten Forge', description: 'Decrease forge time by 25%.' }],
      },
    });
    expect(mayorCole.moltenForgeDetected).toBe(true);
    expect(mayorCole.source).toBe('mayor');
    expect(mayorCole.mayorName).toBe('Cole');

    const ministerCole = parseHypixelElectionForMoltenForge({
      mayor: {
        name: 'Marina',
        perks: [{ name: 'Fishing Festival', description: 'Fishing!' }],
        minister: {
          name: 'Cole',
          perk: { name: 'Molten Forge', description: 'Forge time reduced by 25%.' },
        },
      },
    });
    expect(ministerCole.moltenForgeDetected).toBe(true);
    expect(ministerCole.source).toBe('minister');

    const jerryCole = parseHypixelElectionForMoltenForge({
      mayor: {
        name: 'Jerry',
        perks: [{ name: 'Perkpocalypse', description: 'All perks! Molten Forge reduces forge time by 25%.' }],
      },
    });
    expect(jerryCole.moltenForgeDetected).toBe(true);
    expect(jerryCole.source).toBe('jerry');

    const noCole = parseHypixelElectionForMoltenForge({
      mayor: {
        name: 'Aatrox',
        perks: [{ name: 'Slayer XP Buff', description: '+25% Slayer XP' }],
      },
    });
    expect(noCole.moltenForgeDetected).toBe(false);
    expect(noCole.source).toBe('none');
  });

  it('extracts HotM, negative-spent Powder totals, and derives unlocked Forge slots accurately', () => {
    const stats = extractMiningProfileStats({
      hotmLevel: 1, // EliteSkyBlock often sends 1 even for HotM 10 accounts
      peakOfTheMountainLevel: 10,
      powder: {
        mithril: { available: 9_263_201, spent: -8_867_747, total: 395_454 },
        gemstone: { available: 7_829_033, spent: -9_069_449, total: -1_240_416 },
        glacite: { available: 11_828_749, spent: -15_392_648, total: -3_563_899 },
      },
      nodes: {
        core_of_the_mountain: 10,
        gem_lover: 20,
      },
    });

    expect(stats).not.toBeNull();
    expect(stats?.hotmLevel).toBe(10);
    expect(stats?.potmLevel).toBe(10);
    expect(stats?.mithrilPowder).toEqual({ available: 9_263_201, total: 9_263_201 + 8_867_747 });
    expect(stats?.gemstonePowder).toEqual({ available: 7_829_033, total: 7_829_033 + 9_069_449 });
    expect(stats?.glacitePowder).toEqual({ available: 11_828_749, total: 11_828_749 + 15_392_648 });

    expect(deriveMaxForgeSlots({ hotmLevel: 3, potmLevel: 0 })).toBe(3);
    expect(deriveMaxForgeSlots({ hotmLevel: 6, potmLevel: 5 })).toBe(6);
    expect(deriveMaxForgeSlots({ hotmLevel: 10, potmLevel: 10 })).toBe(7);
    expect(deriveMaxForgeSlots({ hotmLevel: null, potmLevel: null })).toBe(5);
    expect(
      deriveMaxForgeSlots({
        hotmLevel: null,
        potmLevel: null,
        activeSlots: [
          {
            id: 's6',
            slotNumber: 6,
            itemId: 'refined_titanium',
            quantity: 1,
            startedAt: 1000,
            endsAt: 2000,
            baseDurationSec: 1,
            effectiveDurationSec: 1,
            quickForgeLevel: 0,
            notified: false,
          },
        ],
      })
    ).toBe(6);
  });

  it('extracts SyncedDrills with installed Drill Parts, Enchants, Gemstones, Reforge & Powder Coating', () => {
    const drills = extractSyncedDrills({
      items: SEED_ITEMS,
      containerItems: [
        {
          skyblockId: 'DIVAN_DRILL',
          count: 1,
          uuid: 'drill-divan-1',
          name: "§bAuspicious Divan's Drill",
          lore: ['§b§lDIVINE DRILL'],
          enchantments: { efficiency: 10, fortune: 4, ultimate_flow: 5 },
          gems: { JADE_0: 'PERFECT', MINING_0: 'PERFECT', MINING_0_gem: 'TOPAZ' },
          attributes: {
            modifier: 'auspicious',
            rarity_upgrades: '1',
            divan_powder_coating: '1',
            drill_part_fuel_tank: 'perfectly_cut_fuel_tank',
            drill_part_engine: 'amber_polished_drill_engine',
            drill_part_upgrade_module: 'goblin_omelette_spicy',
          },
        },
        {
          // Duplicate UUID ignored
          skyblockId: 'DIVAN_DRILL',
          count: 1,
          uuid: 'drill-divan-1',
          name: "§bAuspicious Divan's Drill",
        },
      ],
    });

    expect(drills).toHaveLength(1);
    const d = drills[0];
    expect(d.trackerItemId).toBe('divans_drill');
    expect(d.reforge).toBe('Auspicious');
    expect(d.recombobulated).toBe(true);
    expect(d.powderCoated).toBe(true);
    expect(d.rarity).toBe('divine');
    expect(d.parts.fuelTank?.trackerItemId).toBe('perfectly_cut_fuel_tank');
    expect(d.parts.engine?.trackerItemId).toBe('amber_polished_drill_engine');
    expect(d.parts.upgradeModule?.trackerItemId).toBe('spicy_goblin_omelette');
    expect(d.enchantments[0]).toEqual({ name: 'Flow', level: 5, ultimate: true });
    expect(d.gemstones).toEqual([
      { gemType: 'jade', quality: 'perfect' },
      { gemType: 'topaz', quality: 'perfect' },
    ]);
  });

  it('formats local Forge finish clock times cleanly for DE and EN', () => {
    const now = new Date(2026, 5, 10, 14, 0, 0).getTime();
    const sameDay = new Date(2026, 5, 10, 17, 33, 0).getTime();
    const nextDay = new Date(2026, 5, 11, 9, 15, 0).getTime();

    expect(formatForgeFinishTime(sameDay, now, 'de')).toMatch(/17:33 Uhr/);
    expect(formatForgeFinishTime(sameDay, now, 'en')).toMatch(/5:33\s*PM/i);
    expect(formatForgeFinishTime(nextDay, now, 'de')).toMatch(/,.*09:15 Uhr/);
  });

  it('classifies storage items cleanly into the 7 single-word categories', () => {
    const itemsById = new Map(SEED_ITEMS.map((it) => [it.id, it]));
    const recipesById = new Map(SEED_RECIPES.map((r) => [r.itemId, r]));
    const catOf = (id: string) => classifyStorageCategory(id, itemsById.get(id), recipesById.get(id));

    expect(STORAGE_CATEGORY_ORDER).toEqual([
      'ores',
      'gemstones',
      'forge_items',
      'drills',
      'drill_parts',
      'pets',
      'misc',
    ]);

    expect(catOf('mithril')).toBe('ores');
    expect(catOf('titanium')).toBe('ores');
    expect(catOf('diamond')).toBe('ores');

    expect(catOf('rough_jade_gemstone')).toBe('gemstones');
    expect(catOf('flawless_ruby_gemstone')).toBe('gemstones');
    expect(catOf('perfect_topaz_gemstone')).toBe('gemstones');

    expect(catOf('refined_titanium')).toBe('forge_items');
    expect(catOf('golden_plate')).toBe('forge_items');
    expect(catOf('gemstone_mixture')).toBe('forge_items');
    expect(catOf('drill_motor')).toBe('forge_items');
    expect(catOf('gemstone_chamber')).toBe('forge_items');

    expect(catOf('titanium_drill_dr_x655')).toBe('drills');
    expect(catOf('divans_drill')).toBe('drills');
    expect(catOf('mithril_drill_sx_r326')).toBe('drills');

    expect(catOf('amber_polished_drill_engine')).toBe('drill_parts');
    expect(catOf('perfectly_cut_fuel_tank')).toBe('drill_parts');
    expect(catOf('blue_cheese_goblin_omelette')).toBe('drill_parts');

    expect(catOf('scatha_pet__legendary')).toBe('pets');
    expect(catOf('bal_pet')).toBe('pets');

    expect(catOf('glacite_jewel')).toBe('misc');
    expect(catOf('pendant_of_divan')).toBe('misc');
    expect(catOf('divans_powder_coating')).toBe('misc');
  });

  it('trusts explicit HotM 6 and infers HotM 6 (6 Forge slots) for profiles with gem_lover and HotM 6 nodes', () => {
    const stats = extractMiningProfileStats({
      hotmLevel: 6,
      peakOfTheMountainLevel: 5,
      powder: { glacite: { available: 100, spent: 0, total: 100 } },
    });
    expect(stats?.hotmLevel).toBe(6);
    expect(deriveMaxForgeSlots({ hotmLevel: stats?.hotmLevel, potmLevel: stats?.potmLevel })).toBe(6);
    expect(deriveMaxForgeSlots({ hotmLevel: 7, potmLevel: 5 })).toBe(7);

    // Real-world EliteSkyBlock shape for HotM 6 account (hotmLevel: 1 placeholder, experience: 0, gem_lover: 1, mole, great_explorer, potm: 3)
    const entenStats = extractMiningProfileStats({
      hotmLevel: 1,
      experience: 0,
      peakOfTheMountainLevel: 3,
      powder: {
        mithril: { available: 2_941_214, spent: -1_716_141, total: 1_225_073 },
        gemstone: { available: 198_383, spent: -26_636, total: 171_747 },
        glacite: { available: 0, spent: 0, total: 0 },
      },
      nodes: {
        mole: 27,
        gem_lover: 1,
        pickobulus: 1,
        quick_forge: 20,
        great_explorer: 14,
        core_of_the_mountain: 3,
      },
    });
    expect(entenStats?.hotmLevel).toBe(6);
    expect(deriveMaxForgeSlots({ hotmLevel: entenStats?.hotmLevel, potmLevel: entenStats?.potmLevel })).toBe(6);
  });
});
