import { describe, expect, it } from 'vitest';
import {
  extractRecipesFromDrlTree,
  extractWikiTitleFromInput,
  normalizeWikiKey,
  parseCraftingRecipeTable,
  parseDurationToSeconds,
  parseExpandedDrlTree,
  parseObtainingProse,
  parseTheForgeTable,
} from '../wiki/wikitextParser.js';

describe('Hypixel SkyBlock Wiki parser', () => {
  it('extracts Wiki titles from URLs, fragments and plain names', () => {
    expect(extractWikiTitleFromInput('https://hypixelskyblock.minecraft.wiki/w/Titanium_Drill_DR-X655#Obtaining')).toBe(
      'Titanium Drill DR-X655'
    );
    expect(extractWikiTitleFromInput('https://hypixelskyblock.minecraft.wiki/w/Divan%27s_Drill')).toBe(
      "Divan's Drill"
    );
    expect(extractWikiTitleFromInput('Mithril-Plated_Drill_Engine')).toBe('Mithril-Plated Drill Engine');
  });

  it('parses SkyBlock duration strings including MediaWiki color templates', () => {
    expect(parseDurationToSeconds('{{Green|1}} day and {{Green|6}} hours')).toBe(30 * 3600);
    expect(parseDurationToSeconds('1 Day 6 Hours')).toBe(30 * 3600);
    expect(parseDurationToSeconds('4 Hours 30 Minutes')).toBe(16200);
    expect(parseDurationToSeconds('30 Seconds')).toBe(30);
    expect(parseDurationToSeconds('20 hours')).toBe(20 * 3600);
  });

  it('parses The_Forge/Table with rowspan inheritance across rows', () => {
    const tableWikitext = `
{| class="sortable mw-collapsible wikitable"
! Icon
! Name
! Cost
! Duration
! HotM
! Material Cost
|-
|{{Slot|Refined Diamond}}
|[[Refined Diamond]]
|{{DRL|/Refined Diamond/}}
|8 Hours
|rowspan="3" |II
|{{BZC|*2 Enchanted Diamond Block}}
|-
|{{Slot|Refined Mithril}}
|[[Refined Mithril]]
|{{DRL|/Refined Mithril/}}
|6 Hours
|{{BZC|*160 Enchanted Mithril}}
|-
|{{Slot|Refined Titanium}}
|[[Refined Titanium]]
|{{DRL|/Refined Titanium/}}
|12 Hours
|{{BZC|*16 Enchanted Titanium}}
|-
|{{Slot|Refined Tungsten}}
|[[Refined Tungsten]]
|{{DRL|/Refined Tungsten/}}
|rowspan="2" |1 Hour
|VII
|{{BZC|*160 Enchanted Tungsten}}
|-
|{{Slot|Refined Umber}}
|[[Refined Umber]]
|{{DRL|/Refined Umber/}}
|VII
|{{BZC|*160 Enchanted Umber}}
|}
`;
    const map = parseTheForgeTable(tableWikitext);
    expect(map.get(normalizeWikiKey('Refined Diamond'))?.forgeTimeSec).toBe(8 * 3600);
    expect(map.get(normalizeWikiKey('Refined Mithril'))?.forgeTimeSec).toBe(6 * 3600);
    expect(map.get(normalizeWikiKey('Refined Titanium'))?.forgeTimeSec).toBe(12 * 3600);
    expect(map.get(normalizeWikiKey('Refined Tungsten'))?.forgeTimeSec).toBe(3600);
    expect(map.get(normalizeWikiKey('Refined Umber'))?.forgeTimeSec).toBe(3600);
  });

  it('parses Enchanted Crafting Recipe Row as 5x32 = 160 base items', () => {
    const wikitext = `
{{Crafting Recipe Table
|{{Enchanted Crafting Recipe Row
 |Input = Titanium, 32
 |Output = Enchanted Titanium
 }}
}}
`;
    const ings = parseCraftingRecipeTable(wikitext);
    expect(ings).toEqual([{ name: 'Titanium', qty: 160 }]);
  });

  it('parses Obtaining prose durations and item amounts', () => {
    const prose = `
== Obtaining ==
The '''Gemstone Mixture''' can be forged once the player has reached {{Coll|Heart of the Mountain|4}}. It requires {{Item|Fine Jade Gemstone|amount=4}}, {{Item|Sludge Juice|amount=320}} and 4 hours to forge.
=== Forging Tree ===
{{DRL|/Gemstone Mixture/}}
`;
    const parsed = parseObtainingProse(prose);
    expect(parsed.isForge).toBe(true);
    expect(parsed.forgeTimeSec).toBe(4 * 3600);
    expect(parsed.drlTarget).toBe('Gemstone Mixture');
    expect(parsed.ingredients).toEqual([
      { name: 'Fine Jade Gemstone', qty: 4 },
      { name: 'Sludge Juice', qty: 320 },
    ]);
  });

  it('extracts per-1-unit recipes from expanded cumulative DRL HTML tree', () => {
    const sampleDrlHtml = `
<div class="treeview">
<ul>
<li>[[File:Titanium Drill DR-X355.png|21px]]&nbsp;<span class="light-color color-green">1</span>&nbsp;[[Titanium Drill DR-X355|Titanium Drill DR-X355]]
<ul>
<li><div class="mw-collapsible">[[File:Refined Titanium.png|21px]]&nbsp;<span class="light-color color-green">8</span>&nbsp;[[Refined Titanium|Refined Titanium]]
<div class="mw-collapsible-content">
<ul>
<li><div class="mw-collapsible">[[File:Enchanted Titanium.png|21px]]&nbsp;<span class="light-color color-green"><abbr title="2 stacks">128</abbr></span>&nbsp;[[Enchanted Titanium|Enchanted Titanium]]
<div class="mw-collapsible-content">
<ul>
<li>[[File:Titanium.png|21px]]&nbsp;<span class="light-color color-green"><abbr title="320 stacks">20,480</abbr></span>&nbsp;[[Titanium|Titanium]]</li>
</ul>
</div></div></li>
</ul>
</div></div></li>
<li>[[File:Coins.png|21px]]&nbsp;<span class="light-color color-green">50,000,000</span>&nbsp;[[Coins|Coins]]</li>
</ul>
</li>
</ul>
</div>
`;
    const tree = parseExpandedDrlTree(sampleDrlHtml);
    expect(tree).not.toBeNull();

    const forgeMap = new Map([
      [normalizeWikiKey('Titanium Drill DR-X355'), { itemName: 'Titanium Drill DR-X355', forgeTimeSec: 4 * 3600 }],
      [normalizeWikiKey('Refined Titanium'), { itemName: 'Refined Titanium', forgeTimeSec: 12 * 3600 }],
    ]);

    const recipes = extractRecipesFromDrlTree(tree!, forgeMap);
    const drillRec = recipes.get('titanium_drill_dr_x355');
    expect(drillRec?.recipeType).toBe('forge');
    expect(drillRec?.forgeTimeSec).toBe(4 * 3600);
    // Coins must be filtered out!
    expect(drillRec?.ingredients).toEqual([
      { itemId: 'refined_titanium', name: 'Refined Titanium', wikiTitle: 'Refined Titanium', qty: 8, iconFile: 'Refined Titanium.png' },
    ]);

    // 128 cumulative / 8 Refined Titanium = 16 Enchanted Titanium per 1 Refined Titanium!
    const refTiRec = recipes.get('refined_titanium');
    expect(refTiRec?.recipeType).toBe('forge');
    expect(refTiRec?.ingredients[0]?.qty).toBe(16);

    // 20,480 cumulative / 128 Enchanted Titanium = 160 Titanium per 1 Enchanted Titanium!
    const enchTiRec = recipes.get('enchanted_titanium');
    expect(enchTiRec?.recipeType).toBe('craft');
    expect(enchTiRec?.ingredients[0]?.qty).toBe(160);
  });
});
