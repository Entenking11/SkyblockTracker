import { COMPRESSION_FAMILIES } from './compression.js';
import type {
  AppSettings,
  DivanArmorPresetConfig,
  ItemCategory,
  ItemDefinition,
  ItemRarity,
  RecipeDefinition,
  RecipeIngredient,
} from './types.js';

const NOW = 0;

export const POWDER_ITEM_IDS = ['mithril_powder', 'gemstone_powder'] as const;
export type PowderItemId = (typeof POWDER_ITEM_IDS)[number];

export function isPowderItemId(itemId: string): itemId is PowderItemId {
  return itemId === 'mithril_powder' || itemId === 'gemstone_powder';
}

export function slugifyItemId(name: string): string {
  return name
    .trim()
    .toLowerCase()
    .replace(/['’]/g, '')
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '');
}

function makeWikiUrl(title: string): string {
  return `https://hypixelskyblock.minecraft.wiki/w/${encodeURIComponent(title.replace(/ /g, '_')).replace(/%2F/g, '/')}`;
}

function item(
  id: string,
  name: string,
  category: ItemCategory,
  rarity: ItemRarity,
  opts: Partial<ItemDefinition> = {}
): ItemDefinition {
  const wikiTitle = opts.wikiTitle ?? name;
  return {
    id,
    name,
    wikiTitle,
    wikiUrl: opts.wikiUrl ?? makeWikiUrl(wikiTitle),
    category,
    rarity,
    compressionFamily: opts.compressionFamily ?? null,
    compressionTier: opts.compressionTier ?? null,
    baseUnits: opts.baseUnits ?? 1,
    iconFile: opts.iconFile ?? null,
    updatedAt: NOW,
  };
}

function recipe(
  itemId: string,
  recipeType: 'forge' | 'craft' | 'none',
  ingredients: RecipeIngredient[],
  opts: Partial<RecipeDefinition> = {}
): RecipeDefinition {
  return {
    itemId,
    recipeType,
    forgeTimeSec: opts.forgeTimeSec ?? 0,
    outputQty: opts.outputQty ?? 1,
    upgradesFrom: opts.upgradesFrom ?? null,
    hotmReq: opts.hotmReq ?? null,
    ingredients,
    source: 'seed',
    isManualOverride: false,
    updatedAt: NOW,
  };
}

const seedItemsList: ItemDefinition[] = [];
const seedRecipesList: RecipeDefinition[] = [];

// 1. Register compression families (ores & gemstones)
const FAMILY_RARITIES: Record<string, ItemRarity[]> = {
  mithril: ['common', 'rare', 'epic'],
  titanium: ['common', 'rare', 'legendary'],
  diamond: ['common', 'uncommon', 'rare', 'epic'],
  gold: ['common', 'uncommon', 'rare'],
  iron: ['common', 'uncommon', 'rare'],
  coal: ['common', 'uncommon', 'rare'],
  redstone: ['common', 'uncommon', 'rare'],
  emerald: ['common', 'uncommon', 'rare'],
  tungsten: ['common', 'rare', 'epic'],
  umber: ['common', 'rare', 'epic'],
  glacite: ['common', 'rare'],
  hard_stone: ['common', 'uncommon', 'rare'],
  red_sand: ['common', 'uncommon'],
};

for (const family of Object.values(COMPRESSION_FAMILIES)) {
  if (family.category === 'ore') {
    const rarities = FAMILY_RARITIES[family.id] ?? ['common', 'uncommon', 'rare'];
    family.tiers.forEach((tier, idx) => {
      const cat: ItemCategory = tier.isForgedEquivalent ? 'forged' : 'ore';
      seedItemsList.push(
        item(tier.itemId, tier.label, cat, rarities[idx] ?? 'rare', {
          compressionFamily: family.id,
          compressionTier: tier.id,
          baseUnits: tier.baseUnits,
        })
      );
      if (!tier.isForgedEquivalent) {
        if (idx === 0) {
          seedRecipesList.push(recipe(tier.itemId, 'none', []));
        } else {
          const prev = family.tiers[idx - 1];
          const factor = Math.round(tier.baseUnits / prev.baseUnits);
          seedRecipesList.push(recipe(tier.itemId, 'craft', [{ itemId: prev.itemId, qty: factor }]));
        }
      }
    });
  } else {
    const gemRarities: ItemRarity[] = ['common', 'uncommon', 'rare', 'epic'];
    family.tiers.forEach((tier, idx) => {
      seedItemsList.push(
        item(tier.itemId, tier.label, 'gemstone', gemRarities[idx] ?? 'rare', {
          compressionFamily: family.id,
          compressionTier: tier.id,
          baseUnits: tier.baseUnits,
        })
      );
      if (idx === 0) {
        seedRecipesList.push(recipe(tier.itemId, 'none', []));
      } else {
        const prev = family.tiers[idx - 1];
        const factor = Math.round(tier.baseUnits / prev.baseUnits);
        seedRecipesList.push(recipe(tier.itemId, 'craft', [{ itemId: prev.itemId, qty: factor }]));
      }
    });

    // Gemstone Crystal + Perfect Gemstone
    const gemKey = family.id;
    const cap = gemKey.charAt(0).toUpperCase() + gemKey.slice(1);
    const crystalId = `${gemKey}_crystal`;
    const perfectId = `perfect_${gemKey}_gemstone`;
    seedItemsList.push(item(crystalId, `${cap} Crystal`, 'drop', 'epic', { wikiTitle: 'Gemstone_Crystal' }));
    seedRecipesList.push(recipe(crystalId, 'none', []));

    seedItemsList.push(item(perfectId, `Perfect ${cap} Gemstone`, 'forged', 'legendary', { wikiTitle: 'Gemstone' }));
    seedRecipesList.push(
      recipe(
        perfectId,
        'forge',
        [
          { itemId: `flawless_${gemKey}_gemstone`, qty: 5 },
          { itemId: crystalId, qty: 1 },
        ],
        { forgeTimeSec: 20 * 3600, hotmReq: 5 }
      )
    );
  }
}

// 2. Drops & NPC/Boss mining materials
const DROPS: Array<[string, string, ItemRarity, string?]> = [
  ['sludge_juice', 'Sludge Juice', 'uncommon'],
  ['glacite_jewel', 'Glacite Jewel', 'rare'],
  ['corleonite', 'Corleonite', 'rare'],
  ['treasurite', 'Treasurite', 'rare'],
  ['plasma', 'Plasma', 'rare'],
  ['divan_fragment', 'Divan Fragment', 'epic'],
  ['divans_alloy', "Divan's Alloy", 'divine', "Divan's Alloy"],
  ['worm_membrane', 'Worm Membrane', 'uncommon'],
  ['precursor_apparatus', 'Precursor Apparatus', 'epic'],
  ['goblin_egg', 'Goblin Egg', 'uncommon'],
  ['blue_goblin_egg', 'Blue Goblin Egg', 'rare'],
  ['green_goblin_egg', 'Green Goblin Egg', 'uncommon'],
  ['red_goblin_egg', 'Red Goblin Egg', 'uncommon'],
  ['yellow_goblin_egg', 'Yellow Goblin Egg', 'rare'],
  ['magma_core', 'Magma Core', 'rare'],
  ['shattered_locket', 'Shattered Locket', 'mythic'],
  ['sorrow', 'Sorrow', 'rare'],
  ['yoggie', 'Yoggie', 'uncommon'],
  ['refined_mineral', 'Refined Mineral', 'rare'],
  ['glossy_gemstone', 'Glossy Gemstone', 'epic'],
  ['super_enchanted_egg', 'Super Enchanted Egg', 'rare'],
  ['frozen_scute', 'Frozen Scute', 'mythic'],
  ['burning_eye', 'Burning Eye', 'uncommon'],
];

for (const [id, name, rarity, wikiTitle] of DROPS) {
  seedItemsList.push(item(id, name, 'drop', rarity, { wikiTitle: wikiTitle ?? name }));
  seedRecipesList.push(recipe(id, 'none', []));
}

// 3. Forged intermediates (exact times from The_Forge/Table)
seedRecipesList.push(
  recipe('refined_diamond', 'forge', [{ itemId: 'enchanted_diamond_block', qty: 2 }], {
    forgeTimeSec: 8 * 3600,
    hotmReq: 2,
  }),
  recipe('refined_mithril', 'forge', [{ itemId: 'enchanted_mithril', qty: 160 }], {
    forgeTimeSec: 6 * 3600,
    hotmReq: 2,
  }),
  recipe('refined_titanium', 'forge', [{ itemId: 'enchanted_titanium', qty: 16 }], {
    forgeTimeSec: 12 * 3600,
    hotmReq: 2,
  }),
  recipe('refined_tungsten', 'forge', [{ itemId: 'enchanted_tungsten', qty: 160 }], {
    forgeTimeSec: 1 * 3600,
    hotmReq: 7,
  }),
  recipe('refined_umber', 'forge', [{ itemId: 'enchanted_umber', qty: 160 }], {
    forgeTimeSec: 1 * 3600,
    hotmReq: 7,
  })
);

seedItemsList.push(
  item('golden_plate', 'Golden Plate', 'forged', 'rare'),
  item('mithril_plate', 'Mithril Plate', 'forged', 'rare'),
  item('drill_motor', 'Drill Motor', 'forged', 'rare'),
  item('fuel_canister', 'Fuel Canister', 'forged', 'rare'),
  item('gemstone_mixture', 'Gemstone Mixture', 'forged', 'rare'),
  item('gemstone_chamber', 'Gemstone Chamber', 'forged', 'epic'),
  item('bejeweled_handle', 'Bejeweled Handle', 'forged', 'rare')
);

seedRecipesList.push(
  recipe(
    'golden_plate',
    'forge',
    [
      { itemId: 'enchanted_gold_block', qty: 2 },
      { itemId: 'glacite_jewel', qty: 5 },
      { itemId: 'refined_diamond', qty: 1 },
    ],
    { forgeTimeSec: 6 * 3600, hotmReq: 3 }
  ),
  recipe(
    'mithril_plate',
    'forge',
    [
      { itemId: 'refined_mithril', qty: 5 },
      { itemId: 'golden_plate', qty: 1 },
      { itemId: 'enchanted_iron_block', qty: 1 },
      { itemId: 'refined_titanium', qty: 1 },
    ],
    { forgeTimeSec: 18 * 3600, hotmReq: 3 }
  ),
  recipe(
    'drill_motor',
    'forge',
    [
      { itemId: 'enchanted_iron_block', qty: 1 },
      { itemId: 'enchanted_redstone_block', qty: 3 },
      { itemId: 'golden_plate', qty: 1 },
      { itemId: 'treasurite', qty: 10 },
    ],
    { forgeTimeSec: 30 * 3600, hotmReq: 2 }
  ),
  recipe('fuel_canister', 'forge', [{ itemId: 'enchanted_coal_block', qty: 2 }], {
    forgeTimeSec: 10 * 3600,
    hotmReq: 2,
  }),
  recipe(
    'gemstone_mixture',
    'forge',
    [
      { itemId: 'fine_sapphire_gemstone', qty: 4 },
      { itemId: 'fine_amber_gemstone', qty: 4 },
      { itemId: 'fine_amethyst_gemstone', qty: 4 },
      { itemId: 'fine_jade_gemstone', qty: 4 },
      { itemId: 'sludge_juice', qty: 320 },
    ],
    { forgeTimeSec: 4 * 3600, hotmReq: 4 }
  ),
  recipe(
    'gemstone_chamber',
    'forge',
    [
      { itemId: 'gemstone_mixture', qty: 1 },
      { itemId: 'worm_membrane', qty: 100 },
    ],
    { forgeTimeSec: 4 * 3600, hotmReq: 5 }
  ),
  recipe('bejeweled_handle', 'forge', [{ itemId: 'glacite_jewel', qty: 3 }], {
    forgeTimeSec: 30,
    hotmReq: 2,
  })
);

// 4. Titanium Drills + Divan's Drill
seedItemsList.push(
  item('titanium_drill_dr_x355', 'Titanium Drill DR-X355', 'gear', 'epic'),
  item('titanium_drill_dr_x455', 'Titanium Drill DR-X455', 'gear', 'epic'),
  item('titanium_drill_dr_x555', 'Titanium Drill DR-X555', 'gear', 'epic'),
  item('titanium_drill_dr_x655', 'Titanium Drill DR-X655', 'gear', 'legendary'),
  item('divans_drill', "Divan's Drill", 'gear', 'mythic', { wikiTitle: "Divan's Drill" })
);

seedRecipesList.push(
  recipe(
    'titanium_drill_dr_x355',
    'forge',
    [
      { itemId: 'refined_titanium', qty: 8 },
      { itemId: 'refined_mithril', qty: 8 },
      { itemId: 'drill_motor', qty: 1 },
      { itemId: 'fuel_canister', qty: 1 },
      { itemId: 'golden_plate', qty: 6 },
    ],
    { forgeTimeSec: 4 * 3600, hotmReq: 5 }
  ),
  recipe(
    'titanium_drill_dr_x455',
    'forge',
    [
      { itemId: 'titanium_drill_dr_x355', qty: 1 },
      { itemId: 'refined_diamond', qty: 10 },
      { itemId: 'refined_titanium', qty: 12 },
      { itemId: 'mithril_plate', qty: 5 },
    ],
    { forgeTimeSec: 30, upgradesFrom: 'titanium_drill_dr_x355', hotmReq: 5 }
  ),
  recipe(
    'titanium_drill_dr_x555',
    'forge',
    [
      { itemId: 'titanium_drill_dr_x455', qty: 1 },
      { itemId: 'refined_diamond', qty: 20 },
      { itemId: 'refined_titanium', qty: 16 },
      { itemId: 'enchanted_iron_block', qty: 2 },
      { itemId: 'mithril_plate', qty: 10 },
      { itemId: 'plasma', qty: 20 },
    ],
    { forgeTimeSec: 30, upgradesFrom: 'titanium_drill_dr_x455', hotmReq: 5 }
  ),
  recipe(
    'titanium_drill_dr_x655',
    'forge',
    [
      { itemId: 'titanium_drill_dr_x555', qty: 1 },
      { itemId: 'flawless_ruby_gemstone', qty: 1 },
      { itemId: 'corleonite', qty: 30 },
      { itemId: 'refined_diamond', qty: 5 },
      { itemId: 'refined_titanium', qty: 32 },
      { itemId: 'gemstone_mixture', qty: 16 },
      { itemId: 'mithril_plate', qty: 10 },
    ],
    { forgeTimeSec: 30, upgradesFrom: 'titanium_drill_dr_x555', hotmReq: 6 }
  ),
  recipe(
    'divans_drill',
    'forge',
    [
      { itemId: 'titanium_drill_dr_x655', qty: 1 },
      { itemId: 'divans_alloy', qty: 1 },
    ],
    { forgeTimeSec: 30, upgradesFrom: 'titanium_drill_dr_x655', hotmReq: 7 }
  )
);

// 5. Armor of Divan
seedItemsList.push(
  item('helmet_of_divan', 'Helmet of Divan', 'gear', 'legendary'),
  item('chestplate_of_divan', 'Chestplate of Divan', 'gear', 'legendary'),
  item('leggings_of_divan', 'Leggings of Divan', 'gear', 'legendary'),
  item('boots_of_divan', 'Boots of Divan', 'gear', 'legendary')
);

seedRecipesList.push(
  recipe(
    'helmet_of_divan',
    'forge',
    [
      { itemId: 'divan_fragment', qty: 5 },
      { itemId: 'gemstone_mixture', qty: 10 },
      { itemId: 'flawless_ruby_gemstone', qty: 1 },
    ],
    { forgeTimeSec: 24 * 3600, hotmReq: 6 }
  ),
  recipe(
    'chestplate_of_divan',
    'forge',
    [
      { itemId: 'divan_fragment', qty: 8 },
      { itemId: 'gemstone_mixture', qty: 10 },
      { itemId: 'flawless_ruby_gemstone', qty: 1 },
    ],
    { forgeTimeSec: 24 * 3600, hotmReq: 6 }
  ),
  recipe(
    'leggings_of_divan',
    'forge',
    [
      { itemId: 'divan_fragment', qty: 7 },
      { itemId: 'gemstone_mixture', qty: 10 },
      { itemId: 'flawless_ruby_gemstone', qty: 1 },
    ],
    { forgeTimeSec: 24 * 3600, hotmReq: 6 }
  ),
  recipe(
    'boots_of_divan',
    'forge',
    [
      { itemId: 'divan_fragment', qty: 4 },
      { itemId: 'gemstone_mixture', qty: 10 },
      { itemId: 'flawless_ruby_gemstone', qty: 1 },
    ],
    { forgeTimeSec: 24 * 3600, hotmReq: 6 }
  )
);

// 6. Glacite / Plates & Pendant of Divan
seedItemsList.push(
  item('glacite_amalgamation', 'Glacite Amalgamation', 'forged', 'epic'),
  item('tungsten_plate', 'Tungsten Plate', 'forged', 'epic'),
  item('umber_plate', 'Umber Plate', 'forged', 'epic'),
  item('perfect_plate', 'Perfect Plate', 'forged', 'legendary'),
  item('pendant_of_divan', 'Pendant of Divan', 'gear', 'mythic')
);

seedRecipesList.push(
  recipe(
    'glacite_amalgamation',
    'forge',
    [
      { itemId: 'fine_onyx_gemstone', qty: 4 },
      { itemId: 'fine_citrine_gemstone', qty: 4 },
      { itemId: 'fine_aquamarine_gemstone', qty: 4 },
      { itemId: 'fine_peridot_gemstone', qty: 4 },
      { itemId: 'enchanted_glacite', qty: 256 },
    ],
    { forgeTimeSec: 4 * 3600, hotmReq: 7 }
  ),
  recipe(
    'tungsten_plate',
    'forge',
    [
      { itemId: 'refined_tungsten', qty: 4 },
      { itemId: 'glacite_amalgamation', qty: 1 },
    ],
    { forgeTimeSec: 3 * 3600, hotmReq: 7 }
  ),
  recipe(
    'umber_plate',
    'forge',
    [
      { itemId: 'refined_umber', qty: 4 },
      { itemId: 'glacite_amalgamation', qty: 1 },
    ],
    { forgeTimeSec: 3 * 3600, hotmReq: 7 }
  ),
  recipe(
    'perfect_plate',
    'forge',
    [
      { itemId: 'umber_plate', qty: 1 },
      { itemId: 'tungsten_plate', qty: 1 },
      { itemId: 'mithril_plate', qty: 1 },
    ],
    { forgeTimeSec: 30 * 60, hotmReq: 10 }
  ),
  recipe(
    'pendant_of_divan',
    'forge',
    [
      { itemId: 'shattered_locket', qty: 1 },
      { itemId: 'perfect_plate', qty: 1 },
      { itemId: 'divan_fragment', qty: 10 },
    ],
    { forgeTimeSec: 7 * 86400, hotmReq: 10 }
  )
);

// 7. Drill Engines (upgrade chain)
seedItemsList.push(
  item('mithril_plated_drill_engine', 'Mithril-Plated Drill Engine', 'gear', 'rare'),
  item('titanium_plated_drill_engine', 'Titanium-Plated Drill Engine', 'gear', 'epic'),
  item('ruby_polished_drill_engine', 'Ruby-Polished Drill Engine', 'gear', 'epic'),
  item('sapphire_polished_drill_engine', 'Sapphire-Polished Drill Engine', 'gear', 'legendary'),
  item('amber_polished_drill_engine', 'Amber-Polished Drill Engine', 'gear', 'legendary')
);

seedRecipesList.push(
  recipe(
    'mithril_plated_drill_engine',
    'forge',
    [
      { itemId: 'drill_motor', qty: 2 },
      { itemId: 'mithril_plate', qty: 1 },
    ],
    { forgeTimeSec: 24 * 3600, hotmReq: 3 }
  ),
  recipe(
    'titanium_plated_drill_engine',
    'forge',
    [
      { itemId: 'mithril_plated_drill_engine', qty: 1 },
      { itemId: 'drill_motor', qty: 2 },
      { itemId: 'refined_titanium', qty: 8 },
    ],
    { forgeTimeSec: 30, upgradesFrom: 'mithril_plated_drill_engine', hotmReq: 5 }
  ),
  recipe(
    'ruby_polished_drill_engine',
    'forge',
    [
      { itemId: 'titanium_plated_drill_engine', qty: 1 },
      { itemId: 'perfect_ruby_gemstone', qty: 1 },
      { itemId: 'precursor_apparatus', qty: 4 },
      { itemId: 'drill_motor', qty: 5 },
    ],
    { forgeTimeSec: 30, upgradesFrom: 'titanium_plated_drill_engine', hotmReq: 7 }
  ),
  recipe(
    'sapphire_polished_drill_engine',
    'forge',
    [
      { itemId: 'ruby_polished_drill_engine', qty: 1 },
      { itemId: 'perfect_sapphire_gemstone', qty: 3 },
      { itemId: 'precursor_apparatus', qty: 8 },
      { itemId: 'drill_motor', qty: 5 },
      { itemId: 'plasma', qty: 16 },
    ],
    { forgeTimeSec: 30, upgradesFrom: 'ruby_polished_drill_engine', hotmReq: 8 }
  ),
  recipe(
    'amber_polished_drill_engine',
    'forge',
    [
      { itemId: 'sapphire_polished_drill_engine', qty: 1 },
      { itemId: 'perfect_amber_gemstone', qty: 5 },
      { itemId: 'precursor_apparatus', qty: 16 },
      { itemId: 'drill_motor', qty: 5 },
      { itemId: 'plasma', qty: 32 },
    ],
    { forgeTimeSec: 30, upgradesFrom: 'sapphire_polished_drill_engine', hotmReq: 9 }
  )
);

// 8. Fuel Tanks (upgrade chain)
seedItemsList.push(
  item('mithril_infused_fuel_tank', 'Mithril-Infused Fuel Tank', 'gear', 'rare'),
  item('titanium_infused_fuel_tank', 'Titanium-Infused Fuel Tank', 'gear', 'epic'),
  item('gemstone_fuel_tank', 'Gemstone Fuel Tank', 'gear', 'legendary'),
  item('perfectly_cut_fuel_tank', 'Perfectly-Cut Fuel Tank', 'gear', 'legendary')
);

seedRecipesList.push(
  recipe(
    'mithril_infused_fuel_tank',
    'forge',
    [
      { itemId: 'refined_diamond', qty: 5 },
      { itemId: 'refined_mithril', qty: 10 },
      { itemId: 'fuel_canister', qty: 5 },
    ],
    { forgeTimeSec: 24 * 3600, hotmReq: 3 }
  ),
  recipe(
    'titanium_infused_fuel_tank',
    'forge',
    [
      { itemId: 'mithril_infused_fuel_tank', qty: 1 },
      { itemId: 'refined_titanium', qty: 10 },
      { itemId: 'refined_diamond', qty: 5 },
      { itemId: 'fuel_canister', qty: 5 },
    ],
    { forgeTimeSec: 30, upgradesFrom: 'mithril_infused_fuel_tank', hotmReq: 5 }
  ),
  recipe(
    'gemstone_fuel_tank',
    'forge',
    [
      { itemId: 'titanium_infused_fuel_tank', qty: 1 },
      { itemId: 'precursor_apparatus', qty: 4 },
      { itemId: 'gemstone_mixture', qty: 10 },
    ],
    { forgeTimeSec: 30, upgradesFrom: 'titanium_infused_fuel_tank', hotmReq: 7 }
  ),
  recipe(
    'perfectly_cut_fuel_tank',
    'forge',
    [
      { itemId: 'gemstone_fuel_tank', qty: 1 },
      { itemId: 'precursor_apparatus', qty: 16 },
      { itemId: 'gemstone_mixture', qty: 25 },
      { itemId: 'plasma', qty: 32 },
    ],
    { forgeTimeSec: 30, upgradesFrom: 'gemstone_fuel_tank', hotmReq: 8 }
  )
);

// 9. Goblin Omelettes
seedItemsList.push(
  item('goblin_omelette', 'Goblin Omelette', 'gear', 'rare'),
  item('blue_cheese_goblin_omelette', 'Blue Cheese Goblin Omelette', 'gear', 'epic'),
  item('sunny_side_goblin_omelette', 'Sunny Side Goblin Omelette', 'gear', 'epic'),
  item('pesto_goblin_omelette', 'Pesto Goblin Omelette', 'gear', 'epic'),
  item('spicy_goblin_omelette', 'Spicy Goblin Omelette', 'gear', 'epic')
);

seedRecipesList.push(
  recipe('goblin_omelette', 'forge', [{ itemId: 'goblin_egg', qty: 96 }], {
    forgeTimeSec: 18 * 3600,
    hotmReq: 3,
  }),
  recipe(
    'blue_cheese_goblin_omelette',
    'forge',
    [
      { itemId: 'goblin_omelette', qty: 1 },
      { itemId: 'blue_goblin_egg', qty: 96 },
      { itemId: 'flawless_sapphire_gemstone', qty: 1 },
    ],
    { forgeTimeSec: 18 * 3600, upgradesFrom: 'goblin_omelette', hotmReq: 5 }
  ),
  recipe(
    'sunny_side_goblin_omelette',
    'forge',
    [
      { itemId: 'goblin_omelette', qty: 1 },
      { itemId: 'yellow_goblin_egg', qty: 96 },
      { itemId: 'flawless_topaz_gemstone', qty: 1 },
    ],
    { forgeTimeSec: 18 * 3600, upgradesFrom: 'goblin_omelette', hotmReq: 5 }
  ),
  recipe(
    'pesto_goblin_omelette',
    'forge',
    [
      { itemId: 'goblin_omelette', qty: 1 },
      { itemId: 'green_goblin_egg', qty: 96 },
      { itemId: 'flawless_jade_gemstone', qty: 1 },
    ],
    { forgeTimeSec: 18 * 3600, upgradesFrom: 'goblin_omelette', hotmReq: 5 }
  ),
  recipe(
    'spicy_goblin_omelette',
    'forge',
    [
      { itemId: 'goblin_omelette', qty: 1 },
      { itemId: 'red_goblin_egg', qty: 96 },
      { itemId: 'flawless_ruby_gemstone', qty: 1 },
    ],
    { forgeTimeSec: 18 * 3600, upgradesFrom: 'goblin_omelette', hotmReq: 5 }
  )
);

// 10. Titanium Accessories
seedItemsList.push(
  item('titanium_talisman', 'Titanium Talisman', 'gear', 'uncommon'),
  item('titanium_ring', 'Titanium Ring', 'gear', 'rare'),
  item('titanium_artifact', 'Titanium Artifact', 'gear', 'epic'),
  item('titanium_relic', 'Titanium Relic', 'gear', 'legendary')
);

seedRecipesList.push(
  recipe('titanium_talisman', 'forge', [{ itemId: 'refined_titanium', qty: 2 }], {
    forgeTimeSec: 14 * 3600,
    hotmReq: 2,
  }),
  recipe(
    'titanium_ring',
    'forge',
    [
      { itemId: 'titanium_talisman', qty: 1 },
      { itemId: 'refined_titanium', qty: 6 },
    ],
    { forgeTimeSec: 20 * 3600, upgradesFrom: 'titanium_talisman', hotmReq: 3 }
  ),
  recipe(
    'titanium_artifact',
    'forge',
    [
      { itemId: 'titanium_ring', qty: 1 },
      { itemId: 'refined_titanium', qty: 12 },
    ],
    { forgeTimeSec: 36 * 3600, upgradesFrom: 'titanium_ring', hotmReq: 4 }
  ),
  recipe(
    'titanium_relic',
    'forge',
    [
      { itemId: 'titanium_artifact', qty: 1 },
      { itemId: 'refined_titanium', qty: 20 },
    ],
    { forgeTimeSec: 72 * 3600, upgradesFrom: 'titanium_artifact', hotmReq: 5 }
  )
);

// 11. Mithril & Gemstone Drills
seedItemsList.push(
  item('mithril_drill_sx_r226', 'Mithril Drill SX-R226', 'gear', 'rare'),
  item('mithril_drill_sx_r326', 'Mithril Drill SX-R326', 'gear', 'rare'),
  item('ruby_drill_tx_15', 'Ruby Drill TX-15', 'gear', 'rare'),
  item('gemstone_drill_lt_522', 'Gemstone Drill LT-522', 'gear', 'rare'),
  item('topaz_drill_kgr_12', 'Topaz Drill KGR-12', 'gear', 'epic'),
  item('jasper_drill_x', 'Jasper Drill X', 'gear', 'epic')
);

seedRecipesList.push(
  recipe(
    'mithril_drill_sx_r226',
    'forge',
    [
      { itemId: 'drill_motor', qty: 1 },
      { itemId: 'refined_mithril', qty: 3 },
      { itemId: 'fuel_canister', qty: 1 },
    ],
    { forgeTimeSec: 4 * 3600, hotmReq: 2 }
  ),
  recipe(
    'mithril_drill_sx_r326',
    'forge',
    [
      { itemId: 'mithril_drill_sx_r226', qty: 1 },
      { itemId: 'golden_plate', qty: 5 },
      { itemId: 'mithril_plate', qty: 1 },
    ],
    { forgeTimeSec: 30, upgradesFrom: 'mithril_drill_sx_r226', hotmReq: 3 }
  ),
  recipe(
    'ruby_drill_tx_15',
    'forge',
    [
      { itemId: 'drill_motor', qty: 1 },
      { itemId: 'fuel_canister', qty: 1 },
      { itemId: 'fine_ruby_gemstone', qty: 6 },
    ],
    { forgeTimeSec: 4 * 3600, hotmReq: 4 }
  ),
  recipe(
    'gemstone_drill_lt_522',
    'forge',
    [
      { itemId: 'ruby_drill_tx_15', qty: 1 },
      { itemId: 'gemstone_mixture', qty: 3 },
    ],
    { forgeTimeSec: 30, upgradesFrom: 'ruby_drill_tx_15', hotmReq: 4 }
  ),
  recipe(
    'topaz_drill_kgr_12',
    'forge',
    [
      { itemId: 'gemstone_drill_lt_522', qty: 1 },
      { itemId: 'flawless_topaz_gemstone', qty: 1 },
      { itemId: 'gemstone_mixture', qty: 3 },
      { itemId: 'magma_core', qty: 5 },
    ],
    { forgeTimeSec: 30, upgradesFrom: 'gemstone_drill_lt_522', hotmReq: 5 }
  ),
  recipe(
    'jasper_drill_x',
    'forge',
    [
      { itemId: 'topaz_drill_kgr_12', qty: 1 },
      { itemId: 'flawless_jasper_gemstone', qty: 1 },
      { itemId: 'treasurite', qty: 100 },
    ],
    { forgeTimeSec: 30, upgradesFrom: 'topaz_drill_kgr_12', hotmReq: 6 }
  )
);

// 12. Mining Pets & Equipment
seedItemsList.push(
  item('scatha_pet', 'Scatha Pet', 'gear', 'legendary'),
  item('bal_pet', 'Bal Pet', 'gear', 'legendary'),
  item('armadillo_pet', 'Armadillo Pet', 'gear', 'legendary'),
  item('snail_pet', 'Snail Pet', 'gear', 'epic'),
  item('glacite_golem_pet', 'Glacite Golem Pet', 'gear', 'legendary'),
  item('dwarven_handwarmers', 'Dwarven Handwarmers', 'gear', 'epic'),
  item('titanium_belt', 'Titanium Belt', 'gear', 'rare'),
  item('titanium_cloak', 'Titanium Cloak', 'gear', 'rare'),
  item('titanium_necklace', 'Titanium Necklace', 'gear', 'rare')
);

seedRecipesList.push(
  recipe('scatha_pet', 'none', []),
  recipe('bal_pet', 'none', []),
  recipe('armadillo_pet', 'none', []),
  recipe('snail_pet', 'craft', [
    { itemId: 'enchanted_red_sand', qty: 8 },
    { itemId: 'super_enchanted_egg', qty: 1 },
  ]),
  recipe('glacite_golem_pet', 'craft', [
    { itemId: 'enchanted_glacite', qty: 64 },
    { itemId: 'super_enchanted_egg', qty: 1 },
  ]),
  recipe(
    'dwarven_handwarmers',
    'forge',
    [
      { itemId: 'tungsten_plate', qty: 1 },
      { itemId: 'umber_plate', qty: 1 },
      { itemId: 'flawless_jade_gemstone', qty: 1 },
      { itemId: 'flawless_amber_gemstone', qty: 1 },
    ],
    { forgeTimeSec: 4 * 3600, hotmReq: 8 }
  ),
  recipe(
    'titanium_belt',
    'forge',
    [
      { itemId: 'refined_mineral', qty: 16 },
      { itemId: 'refined_titanium', qty: 1 },
    ],
    { forgeTimeSec: 4.5 * 3600, hotmReq: 3 }
  ),
  recipe(
    'titanium_cloak',
    'forge',
    [
      { itemId: 'refined_mineral', qty: 16 },
      { itemId: 'refined_titanium', qty: 1 },
    ],
    { forgeTimeSec: 4.5 * 3600, hotmReq: 3 }
  ),
  recipe(
    'titanium_necklace',
    'forge',
    [
      { itemId: 'refined_mineral', qty: 16 },
      { itemId: 'refined_titanium', qty: 1 },
    ],
    { forgeTimeSec: 4.5 * 3600, hotmReq: 3 }
  )
);

// 13. Additional Mining Armors & Tools (Sorrow, Flamebreaker -> Yog, Hardened Diamond -> Mineral -> Glossy Mineral, Gauntlet, Coating)
seedItemsList.push(
  item('sorrow_helmet', 'Sorrow Helmet', 'gear', 'legendary', { wikiTitle: 'Sorrow_Armor' }),
  item('sorrow_chestplate', 'Sorrow Chestplate', 'gear', 'legendary', { wikiTitle: 'Sorrow_Armor' }),
  item('sorrow_leggings', 'Sorrow Leggings', 'gear', 'legendary', { wikiTitle: 'Sorrow_Armor' }),
  item('sorrow_boots', 'Sorrow Boots', 'gear', 'legendary', { wikiTitle: 'Sorrow_Armor' }),
  item('flamebreaker_helmet', 'Flamebreaker Helmet', 'gear', 'epic', { wikiTitle: 'Flamebreaker_Armor' }),
  item('flamebreaker_chestplate', 'Flamebreaker Chestplate', 'gear', 'epic', { wikiTitle: 'Flamebreaker_Armor' }),
  item('flamebreaker_leggings', 'Flamebreaker Leggings', 'gear', 'epic', { wikiTitle: 'Flamebreaker_Armor' }),
  item('flamebreaker_boots', 'Flamebreaker Boots', 'gear', 'epic', { wikiTitle: 'Flamebreaker_Armor' }),
  item('yog_helmet', 'Yog Helmet', 'gear', 'epic', { wikiTitle: 'Yog_Armor' }),
  item('yog_chestplate', 'Yog Chestplate', 'gear', 'epic', { wikiTitle: 'Yog_Armor' }),
  item('yog_leggings', 'Yog Leggings', 'gear', 'epic', { wikiTitle: 'Yog_Armor' }),
  item('yog_boots', 'Yog Boots', 'gear', 'epic', { wikiTitle: 'Yog_Armor' }),
  item('hardened_diamond_helmet', 'Hardened Diamond Helmet', 'gear', 'rare', { wikiTitle: 'Hardened_Diamond_Armor' }),
  item('hardened_diamond_chestplate', 'Hardened Diamond Chestplate', 'gear', 'rare', { wikiTitle: 'Hardened_Diamond_Armor' }),
  item('hardened_diamond_leggings', 'Hardened Diamond Leggings', 'gear', 'rare', { wikiTitle: 'Hardened_Diamond_Armor' }),
  item('hardened_diamond_boots', 'Hardened Diamond Boots', 'gear', 'rare', { wikiTitle: 'Hardened_Diamond_Armor' }),
  item('mineral_helmet', 'Mineral Helmet', 'gear', 'epic', { wikiTitle: 'Mineral_Armor' }),
  item('mineral_chestplate', 'Mineral Chestplate', 'gear', 'epic', { wikiTitle: 'Mineral_Armor' }),
  item('mineral_leggings', 'Mineral Leggings', 'gear', 'epic', { wikiTitle: 'Mineral_Armor' }),
  item('mineral_boots', 'Mineral Boots', 'gear', 'epic', { wikiTitle: 'Mineral_Armor' }),
  item('glossy_mineral_helmet', 'Glossy Mineral Helmet', 'gear', 'legendary', { wikiTitle: 'Glossy_Mineral_Armor' }),
  item('glossy_mineral_chestplate', 'Glossy Mineral Chestplate', 'gear', 'legendary', { wikiTitle: 'Glossy_Mineral_Armor' }),
  item('glossy_mineral_leggings', 'Glossy Mineral Leggings', 'gear', 'legendary', { wikiTitle: 'Glossy_Mineral_Armor' }),
  item('glossy_mineral_boots', 'Glossy Mineral Boots', 'gear', 'legendary', { wikiTitle: 'Glossy_Mineral_Armor' }),
  item('gemstone_gauntlet', 'Gemstone Gauntlet', 'gear', 'legendary'),
  item('divans_powder_coating', "Divan's Powder Coating", 'gear', 'legendary', { wikiTitle: "Divan's_Powder_Coating" })
);

seedRecipesList.push(
  // Sorrow Armor
  recipe('sorrow_helmet', 'craft', [{ itemId: 'sorrow', qty: 15 }], { hotmReq: 5 }),
  recipe('sorrow_chestplate', 'craft', [{ itemId: 'sorrow', qty: 24 }], { hotmReq: 5 }),
  recipe('sorrow_leggings', 'craft', [{ itemId: 'sorrow', qty: 21 }], { hotmReq: 5 }),
  recipe('sorrow_boots', 'craft', [{ itemId: 'sorrow', qty: 12 }], { hotmReq: 5 }),
  // Flamebreaker Armor
  recipe('flamebreaker_helmet', 'craft', [{ itemId: 'enchanted_hard_stone', qty: 100 }]),
  recipe('flamebreaker_chestplate', 'craft', [{ itemId: 'enchanted_hard_stone', qty: 160 }]),
  recipe('flamebreaker_leggings', 'craft', [{ itemId: 'enchanted_hard_stone', qty: 140 }]),
  recipe('flamebreaker_boots', 'craft', [{ itemId: 'enchanted_hard_stone', qty: 80 }]),
  // Yog Armor (upgrades from Flamebreaker)
  recipe(
    'yog_helmet',
    'craft',
    [
      { itemId: 'flamebreaker_helmet', qty: 1 },
      { itemId: 'yoggie', qty: 40 },
    ],
    { upgradesFrom: 'flamebreaker_helmet' }
  ),
  recipe(
    'yog_chestplate',
    'craft',
    [
      { itemId: 'flamebreaker_chestplate', qty: 1 },
      { itemId: 'yoggie', qty: 40 },
    ],
    { upgradesFrom: 'flamebreaker_chestplate' }
  ),
  recipe(
    'yog_leggings',
    'craft',
    [
      { itemId: 'flamebreaker_leggings', qty: 1 },
      { itemId: 'yoggie', qty: 40 },
    ],
    { upgradesFrom: 'flamebreaker_leggings' }
  ),
  recipe(
    'yog_boots',
    'craft',
    [
      { itemId: 'flamebreaker_boots', qty: 1 },
      { itemId: 'yoggie', qty: 40 },
    ],
    { upgradesFrom: 'flamebreaker_boots' }
  ),
  // Hardened Diamond Armor
  recipe('hardened_diamond_helmet', 'craft', [{ itemId: 'enchanted_diamond', qty: 5 }]),
  recipe('hardened_diamond_chestplate', 'craft', [{ itemId: 'enchanted_diamond', qty: 8 }]),
  recipe('hardened_diamond_leggings', 'craft', [{ itemId: 'enchanted_diamond', qty: 7 }]),
  recipe('hardened_diamond_boots', 'craft', [{ itemId: 'enchanted_diamond', qty: 4 }]),
  // Mineral Armor (upgrades from Hardened Diamond)
  recipe(
    'mineral_helmet',
    'craft',
    [
      { itemId: 'hardened_diamond_helmet', qty: 1 },
      { itemId: 'refined_mineral', qty: 5 },
    ],
    { upgradesFrom: 'hardened_diamond_helmet' }
  ),
  recipe(
    'mineral_chestplate',
    'craft',
    [
      { itemId: 'hardened_diamond_chestplate', qty: 1 },
      { itemId: 'refined_mineral', qty: 8 },
    ],
    { upgradesFrom: 'hardened_diamond_chestplate' }
  ),
  recipe(
    'mineral_leggings',
    'craft',
    [
      { itemId: 'hardened_diamond_leggings', qty: 1 },
      { itemId: 'refined_mineral', qty: 7 },
    ],
    { upgradesFrom: 'hardened_diamond_leggings' }
  ),
  recipe(
    'mineral_boots',
    'craft',
    [
      { itemId: 'hardened_diamond_boots', qty: 1 },
      { itemId: 'refined_mineral', qty: 4 },
    ],
    { upgradesFrom: 'hardened_diamond_boots' }
  ),
  // Glossy Mineral Armor (upgrades from Mineral)
  recipe(
    'glossy_mineral_helmet',
    'craft',
    [
      { itemId: 'mineral_helmet', qty: 1 },
      { itemId: 'glossy_gemstone', qty: 16 },
    ],
    { upgradesFrom: 'mineral_helmet' }
  ),
  recipe(
    'glossy_mineral_chestplate',
    'craft',
    [
      { itemId: 'mineral_chestplate', qty: 1 },
      { itemId: 'glossy_gemstone', qty: 16 },
    ],
    { upgradesFrom: 'mineral_chestplate' }
  ),
  recipe(
    'glossy_mineral_leggings',
    'craft',
    [
      { itemId: 'mineral_leggings', qty: 1 },
      { itemId: 'glossy_gemstone', qty: 16 },
    ],
    { upgradesFrom: 'mineral_leggings' }
  ),
  recipe(
    'glossy_mineral_boots',
    'craft',
    [
      { itemId: 'mineral_boots', qty: 1 },
      { itemId: 'glossy_gemstone', qty: 16 },
    ],
    { upgradesFrom: 'mineral_boots' }
  ),
  // Gemstone Gauntlet & Divan's Powder Coating
  recipe('gemstone_gauntlet', 'craft', [
    { itemId: 'flawless_ruby_gemstone', qty: 8 },
    { itemId: 'enchanted_gold_block', qty: 16 },
  ]),
  recipe(
    'divans_powder_coating',
    'forge',
    [
      { itemId: 'glossy_gemstone', qty: 32 },
      { itemId: 'refined_mineral', qty: 32 },
      { itemId: 'divan_fragment', qty: 5 },
      { itemId: 'enchanted_gold_block', qty: 16 },
    ],
    { forgeTimeSec: 36 * 3600, hotmReq: 7 }
  )
);

export const SEED_ITEMS: ItemDefinition[] = [
  ...seedItemsList,
  item('mithril_powder', 'Mithril Powder', 'other', 'uncommon'),
  item('gemstone_powder', 'Gemstone Powder', 'other', 'epic'),
];
export const SEED_RECIPES: RecipeDefinition[] = [
  ...seedRecipesList,
  recipe('mithril_powder', 'none', []),
  recipe('gemstone_powder', 'none', []),
];

export const DEFAULT_SETTINGS: AppSettings = {
  quickForgeLevel: 20,
  moltenForgeActive: false,
  moltenForgeManualOverride: null,
  unlockedForgeSlots: 2,
  countFinishedPartsTowardRaw: true,
  wikiSyncInterval: 'weekly',
  notificationsEnabled: true,
  notificationSound: true,
  notificationSoundPreset: 'chime',
  notificationSoundVolume: 70,
  minimizeToTrayOnClose: true,
  language: 'de',
  skyblockUsername: '',
  skyblockUuid: '',
  skyblockProfileId: '',
  skyblockProfileName: '',
  skyblockProfileGameMode: '',
  skyblockSyncMode: 'replace',
  skyblockAutoSync: true,
  skyblockAdaptiveAutoSync: true,
  onboardingCompleted: false,
};

export interface PresetGoalSpec {
  itemId: string;
  quantity: number;
  upgradeOnly: boolean;
}

export const DRILL_PRESET_OPTIONS = [
  { itemId: 'titanium_drill_dr_x355', label: 'Titanium Drill DR-X355', hotm: 5, hasPrevious: false },
  { itemId: 'titanium_drill_dr_x455', label: 'Titanium Drill DR-X455', hotm: 5, hasPrevious: true },
  { itemId: 'titanium_drill_dr_x555', label: 'Titanium Drill DR-X555', hotm: 5, hasPrevious: true },
  { itemId: 'titanium_drill_dr_x655', label: 'Titanium Drill DR-X655', hotm: 6, hasPrevious: true },
  { itemId: 'divans_drill', label: "Divan's Drill", hotm: 7, hasPrevious: true },
] as const;

export interface UpgradePresetOption {
  itemId: string;
  label: string;
  hotm?: number;
  hasPrevious: boolean;
  rarity: ItemRarity;
  setItemIds?: string[];
}

export interface UpgradePresetGroup {
  id:
    | 'refining'
    | 'tools_drills'
    | 'drill_parts'
    | 'armor_equipment'
    | 'accessories'
    | 'pets'
    | 'misc';
  label: string;
  items: UpgradePresetOption[];
}

export const UPGRADE_PRESET_GROUPS: UpgradePresetGroup[] = [
  {
    id: 'refining',
    label: 'Refining',
    items: [
      { itemId: 'refined_diamond', label: 'Refined Diamond', hotm: 2, hasPrevious: false, rarity: 'epic' },
      { itemId: 'refined_mithril', label: 'Refined Mithril', hotm: 2, hasPrevious: false, rarity: 'epic' },
      { itemId: 'refined_titanium', label: 'Refined Titanium', hotm: 2, hasPrevious: false, rarity: 'legendary' },
      { itemId: 'refined_tungsten', label: 'Refined Tungsten', hotm: 7, hasPrevious: false, rarity: 'epic' },
      { itemId: 'refined_umber', label: 'Refined Umber', hotm: 7, hasPrevious: false, rarity: 'epic' },
      { itemId: 'golden_plate', label: 'Golden Plate', hotm: 3, hasPrevious: false, rarity: 'rare' },
      { itemId: 'mithril_plate', label: 'Mithril Plate', hotm: 3, hasPrevious: false, rarity: 'rare' },
      { itemId: 'tungsten_plate', label: 'Tungsten Plate', hotm: 7, hasPrevious: false, rarity: 'epic' },
      { itemId: 'umber_plate', label: 'Umber Plate', hotm: 7, hasPrevious: false, rarity: 'epic' },
      { itemId: 'perfect_plate', label: 'Perfect Plate', hotm: 10, hasPrevious: false, rarity: 'legendary' },
      { itemId: 'gemstone_mixture', label: 'Gemstone Mixture', hotm: 4, hasPrevious: false, rarity: 'rare' },
      { itemId: 'glacite_amalgamation', label: 'Glacite Amalgamation', hotm: 7, hasPrevious: false, rarity: 'epic' },
      { itemId: 'drill_motor', label: 'Drill Motor', hotm: 2, hasPrevious: false, rarity: 'rare' },
      { itemId: 'fuel_canister', label: 'Fuel Canister', hotm: 2, hasPrevious: false, rarity: 'rare' },
      { itemId: 'bejeweled_handle', label: 'Bejeweled Handle', hotm: 2, hasPrevious: false, rarity: 'rare' },
    ],
  },
  {
    id: 'tools_drills',
    label: 'Tools & Drills',
    items: [
      { itemId: 'mithril_drill_sx_r226', label: 'Mithril Drill SX-R226', hotm: 2, hasPrevious: false, rarity: 'rare' },
      { itemId: 'mithril_drill_sx_r326', label: 'Mithril Drill SX-R326', hotm: 3, hasPrevious: true, rarity: 'rare' },
      { itemId: 'ruby_drill_tx_15', label: 'Ruby Drill TX-15', hotm: 4, hasPrevious: false, rarity: 'rare' },
      { itemId: 'gemstone_drill_lt_522', label: 'Gemstone Drill LT-522', hotm: 4, hasPrevious: true, rarity: 'rare' },
      { itemId: 'topaz_drill_kgr_12', label: 'Topaz Drill KGR-12', hotm: 5, hasPrevious: true, rarity: 'epic' },
      { itemId: 'jasper_drill_x', label: 'Jasper Drill X', hotm: 6, hasPrevious: true, rarity: 'epic' },
      { itemId: 'gemstone_gauntlet', label: 'Gemstone Gauntlet', hotm: 6, hasPrevious: false, rarity: 'legendary' },
    ],
  },
  {
    id: 'drill_parts',
    label: 'Drill Parts',
    items: [
      { itemId: 'mithril_plated_drill_engine', label: 'Mithril-Plated Drill Engine', hotm: 3, hasPrevious: false, rarity: 'rare' },
      { itemId: 'titanium_plated_drill_engine', label: 'Titanium-Plated Drill Engine', hotm: 5, hasPrevious: true, rarity: 'epic' },
      { itemId: 'ruby_polished_drill_engine', label: 'Ruby-Polished Drill Engine', hotm: 7, hasPrevious: true, rarity: 'epic' },
      { itemId: 'sapphire_polished_drill_engine', label: 'Sapphire-Polished Drill Engine', hotm: 8, hasPrevious: true, rarity: 'legendary' },
      { itemId: 'amber_polished_drill_engine', label: 'Amber-Polished Drill Engine', hotm: 9, hasPrevious: true, rarity: 'legendary' },
      { itemId: 'mithril_infused_fuel_tank', label: 'Mithril-Infused Fuel Tank', hotm: 3, hasPrevious: false, rarity: 'rare' },
      { itemId: 'titanium_infused_fuel_tank', label: 'Titanium-Infused Fuel Tank', hotm: 5, hasPrevious: true, rarity: 'epic' },
      { itemId: 'gemstone_fuel_tank', label: 'Gemstone Fuel Tank', hotm: 7, hasPrevious: true, rarity: 'legendary' },
      { itemId: 'perfectly_cut_fuel_tank', label: 'Perfectly-Cut Fuel Tank', hotm: 8, hasPrevious: true, rarity: 'legendary' },
      { itemId: 'goblin_omelette', label: 'Goblin Omelette', hotm: 3, hasPrevious: false, rarity: 'rare' },
      { itemId: 'blue_cheese_goblin_omelette', label: 'Blue Cheese Goblin Omelette', hotm: 5, hasPrevious: true, rarity: 'epic' },
      { itemId: 'sunny_side_goblin_omelette', label: 'Sunny Side Goblin Omelette', hotm: 5, hasPrevious: true, rarity: 'epic' },
      { itemId: 'pesto_goblin_omelette', label: 'Pesto Goblin Omelette', hotm: 5, hasPrevious: true, rarity: 'epic' },
      { itemId: 'spicy_goblin_omelette', label: 'Spicy Goblin Omelette', hotm: 5, hasPrevious: true, rarity: 'epic' },
    ],
  },
  {
    id: 'armor_equipment',
    label: 'Armor & Equipment',
    items: [
      {
        itemId: 'sorrow_chestplate',
        label: 'Sorrow Armor (4/4)',
        hotm: 5,
        hasPrevious: false,
        rarity: 'legendary',
        setItemIds: ['sorrow_helmet', 'sorrow_chestplate', 'sorrow_leggings', 'sorrow_boots'],
      },
      {
        itemId: 'yog_chestplate',
        label: 'Yog Armor (4/4)',
        hasPrevious: true,
        rarity: 'epic',
        setItemIds: ['yog_helmet', 'yog_chestplate', 'yog_leggings', 'yog_boots'],
      },
      {
        itemId: 'mineral_chestplate',
        label: 'Mineral Armor (4/4)',
        hasPrevious: true,
        rarity: 'epic',
        setItemIds: ['mineral_helmet', 'mineral_chestplate', 'mineral_leggings', 'mineral_boots'],
      },
      {
        itemId: 'glossy_mineral_chestplate',
        label: 'Glossy Mineral Armor (4/4)',
        hasPrevious: true,
        rarity: 'legendary',
        setItemIds: [
          'glossy_mineral_helmet',
          'glossy_mineral_chestplate',
          'glossy_mineral_leggings',
          'glossy_mineral_boots',
        ],
      },
      { itemId: 'pendant_of_divan', label: "Divan's Pendant", hotm: 10, hasPrevious: false, rarity: 'mythic' },
      { itemId: 'dwarven_handwarmers', label: 'Dwarven Handwarmers', hotm: 8, hasPrevious: false, rarity: 'epic' },
      { itemId: 'titanium_belt', label: 'Titanium Belt', hotm: 3, hasPrevious: false, rarity: 'rare' },
      { itemId: 'titanium_cloak', label: 'Titanium Cloak', hotm: 3, hasPrevious: false, rarity: 'rare' },
      { itemId: 'titanium_necklace', label: 'Titanium Necklace', hotm: 3, hasPrevious: false, rarity: 'rare' },
    ],
  },
  {
    id: 'accessories',
    label: 'Accessories',
    items: [
      { itemId: 'titanium_talisman', label: 'Titanium Talisman', hotm: 2, hasPrevious: false, rarity: 'uncommon' },
      { itemId: 'titanium_ring', label: 'Titanium Ring', hotm: 3, hasPrevious: true, rarity: 'rare' },
      { itemId: 'titanium_artifact', label: 'Titanium Artifact', hotm: 4, hasPrevious: true, rarity: 'epic' },
      { itemId: 'titanium_relic', label: 'Titanium Relic', hotm: 5, hasPrevious: true, rarity: 'legendary' },
    ],
  },
  {
    id: 'pets',
    label: 'Pets',
    items: [
      { itemId: 'scatha_pet', label: 'Scatha Pet', hasPrevious: false, rarity: 'legendary' },
      { itemId: 'bal_pet', label: 'Bal Pet', hasPrevious: false, rarity: 'legendary' },
      { itemId: 'armadillo_pet', label: 'Armadillo Pet', hasPrevious: false, rarity: 'legendary' },
      { itemId: 'snail_pet', label: 'Snail Pet', hasPrevious: false, rarity: 'epic' },
      { itemId: 'glacite_golem_pet', label: 'Glacite Golem Pet', hasPrevious: false, rarity: 'legendary' },
    ],
  },
  {
    id: 'misc',
    label: 'Misc',
    items: [
      { itemId: 'divans_powder_coating', label: "Divan's Powder Coating", hotm: 7, hasPrevious: false, rarity: 'legendary' },
      { itemId: 'gemstone_chamber', label: 'Gemstone Chamber', hotm: 5, hasPrevious: false, rarity: 'epic' },
    ],
  },
];

export function buildDrillPresetGoals(drillItemId: string, upgradeOnly: boolean): PresetGoalSpec[] {
  return [{ itemId: drillItemId, quantity: 1, upgradeOnly }];
}

export function buildDivanArmorPresetGoals(config: DivanArmorPresetConfig): PresetGoalSpec[] {
  const result: PresetGoalSpec[] = [];
  if (config.pieces.helmet) result.push({ itemId: 'helmet_of_divan', quantity: 1, upgradeOnly: false });
  if (config.pieces.chestplate) result.push({ itemId: 'chestplate_of_divan', quantity: 1, upgradeOnly: false });
  if (config.pieces.leggings) result.push({ itemId: 'leggings_of_divan', quantity: 1, upgradeOnly: false });
  if (config.pieces.boots) result.push({ itemId: 'boots_of_divan', quantity: 1, upgradeOnly: false });

  if (config.chambers > 0) {
    result.push({ itemId: 'gemstone_chamber', quantity: Math.min(20, Math.floor(config.chambers)), upgradeOnly: false });
  }

  const gemTypes: Array<'jade' | 'amber' | 'topaz'> = ['jade', 'amber', 'topaz'];
  for (const gem of gemTypes) {
    const entry = config.gemstones[gem];
    if (entry && entry.quality !== 'none' && entry.count > 0) {
      result.push({
        itemId: `${entry.quality}_${gem}_gemstone`,
        quantity: Math.floor(entry.count),
        upgradeOnly: false,
      });
    }
  }

  return result;
}
