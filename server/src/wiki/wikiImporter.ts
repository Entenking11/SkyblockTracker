import { slugifyItemId, type ItemCategory, type ItemDefinition, type RecipeDefinition } from '@skyblock-tracker/shared';
import type { TrackerDatabase } from '../db/database.js';
import type { IconCache } from './iconCache.js';
import type { WikiClient } from './wikiClient.js';
import {
  extractRecipesFromDrlTree,
  extractWikiTitleFromInput,
  normalizeWikiKey,
  parseCraftingRecipeTable,
  parseExpandedDrlTree,
  parseInfobox,
  parseObtainingProse,
  parseTheForgeTable,
  toCanonicalWikiItemId,
} from './wikitextParser.js';

export interface WikiImportResult {
  rootItem: ItemDefinition;
  importedItemsCount: number;
  updatedRecipesCount: number;
  cachedIconsCount: number;
}

const FORGE_TABLE_MAX_AGE_MS = 24 * 60 * 60 * 1000;

function inferCategory(name: string, fallback: ItemCategory): ItemCategory {
  const lower = name.toLowerCase();
  if (lower.includes('gemstone')) return 'gemstone';
  if (lower.startsWith('refined ') || lower.includes('plate') || lower.includes('motor') || lower.includes('mixture') || lower.includes('chamber') || lower.includes('engine') || lower.includes('fuel tank') || lower.includes('canister')) {
    return 'forged';
  }
  if (lower.includes('drill') || lower.includes('helmet') || lower.includes('chestplate') || lower.includes('leggings') || lower.includes('boots') || lower.includes('gauntlet') || lower.includes('pickaxe')) {
    return 'gear';
  }
  if (lower.startsWith('enchanted ') || ['mithril', 'titanium', 'diamond', 'gold ingot', 'iron ingot', 'coal', 'redstone', 'emerald', 'tungsten', 'umber', 'glacite'].includes(lower)) {
    return 'ore';
  }
  return fallback;
}

export class WikiImporter {
  constructor(
    private readonly db: TrackerDatabase,
    private readonly client: WikiClient,
    private readonly iconCache: IconCache
  ) {}

  public async ensureForgeDurationsLoaded(forceRefresh = false): Promise<Map<string, { itemName: string; forgeTimeSec: number }>> {
    const existing = this.db.getForgeDurationsMap();
    if (!forceRefresh && existing.size > 0) {
      const first = existing.values().next().value;
      if (first && Date.now() - first.updatedAt < FORGE_TABLE_MAX_AGE_MS) {
        return existing;
      }
    }

    try {
      const page = await this.client.fetchPageWikitext('The_Forge/Table');
      if (!page.missing && page.wikitext) {
        const parsed = parseTheForgeTable(page.wikitext);
        if (parsed.size > 0) {
          this.db.saveForgeDurations(
            [...parsed.entries()].map(([normalizedName, v]) => ({
              normalizedName,
              itemName: v.itemName,
              forgeTimeSec: v.forgeTimeSec,
            }))
          );
          return parsed;
        }
      }
    } catch {
      // Return cached map if offline
    }

    return existing;
  }

  public async importFromUrlOrTitle(rawInput: string): Promise<WikiImportResult> {
    const wikiTitle = extractWikiTitleFromInput(rawInput);
    const forgeDurations = await this.ensureForgeDurationsLoaded(false);

    const touchedItemIds = new Map<string, string | null>();
    let updatedRecipesCount = 0;

    const rootItem = await this.importTitleRecursive(
      wikiTitle,
      0,
      new Set(),
      forgeDurations,
      touchedItemIds,
      () => {
        updatedRecipesCount += 1;
      }
    );

    // Cache icons in bounded batches
    let cachedIconsCount = 0;
    const entries = [...touchedItemIds.entries()];
    const BATCH = 4;
    for (let i = 0; i < entries.length; i += BATCH) {
      const chunk = entries.slice(i, i + BATCH);
      const results = await Promise.all(
        chunk.map(async ([itemId, preferredFile]) => {
          const item = this.db.getItem(itemId);
          if (!item) return false;
          const file = await this.iconCache.ensureIconCached(item, preferredFile);
          return Boolean(file);
        })
      );
      cachedIconsCount += results.filter(Boolean).length;
    }

    const refreshedRoot = this.db.getItem(rootItem.id) ?? rootItem;
    return {
      rootItem: refreshedRoot,
      importedItemsCount: touchedItemIds.size,
      updatedRecipesCount,
      cachedIconsCount,
    };
  }

  private async importTitleRecursive(
    wikiTitle: string,
    depth: number,
    visiting: Set<string>,
    forgeDurations: Map<string, { itemName: string; forgeTimeSec: number }>,
    touchedItemIds: Map<string, string | null>,
    onRecipeSaved: () => void
  ): Promise<ItemDefinition> {
    const normTitle = normalizeWikiKey(wikiTitle);
    const baseId = toCanonicalWikiItemId(wikiTitle);

    if (depth > 8 || visiting.has(normTitle)) {
      return this.ensureItemRecord(baseId, wikiTitle, wikiTitle, 'other', 'common');
    }

    const nextVisiting = new Set(visiting);
    nextVisiting.add(normTitle);

    const page = await this.client.fetchPageWikitext(wikiTitle);
    if (page.missing) {
      if (depth === 0) {
        throw new Error(`Wiki-Seite „${wikiTitle}“ wurde auf hypixelskyblock.minecraft.wiki nicht gefunden.`);
      }
      return this.ensureItemRecord(baseId, wikiTitle, wikiTitle, 'other', 'common');
    }

    const canonicalTitle = page.title;
    const canonicalId = toCanonicalWikiItemId(canonicalTitle);
    const infobox = parseInfobox(page.wikitext);
    const obtaining = parseObtainingProse(page.wikitext);

    // Try DRL template expansion if referenced on the page (or if it's a Forge item)
    const drlKey = obtaining.drlTarget ?? (obtaining.isForge ? canonicalTitle : null);
    if (drlKey) {
      const expanded = await this.client.expandDrlTemplate(drlKey);
      const drlTree = expanded ? parseExpandedDrlTree(expanded) : null;

      if (drlTree && drlTree.children.length > 0) {
        const extractedMap = extractRecipesFromDrlTree(drlTree, forgeDurations);
        const now = Date.now();

        this.db.transaction(() => {
          for (const entry of extractedMap.values()) {
            const existing = this.db.getItem(entry.itemId);
            const isRoot = entry.itemId === canonicalId || normalizeWikiKey(entry.name) === normalizeWikiKey(canonicalTitle);
            const itemDef: ItemDefinition = existing ?? {
              id: entry.itemId,
              name: entry.name,
              wikiTitle: entry.wikiTitle,
              wikiUrl: `https://hypixelskyblock.minecraft.wiki/w/${encodeURIComponent(entry.wikiTitle.replace(/ /g, '_')).replace(/%2F/g, '/')}`,
              category: inferCategory(entry.name, isRoot ? infobox.category : entry.recipeType === 'forge' ? 'forged' : 'drop'),
              rarity: isRoot ? infobox.rarity : 'common',
              compressionFamily: null,
              compressionTier: null,
              baseUnits: 1,
              iconFile: null,
              updatedAt: now,
            };
            this.db.upsertItem(itemDef);
            touchedItemIds.set(itemDef.id, entry.iconFile);

            // Only save non-leaf recipes OR new leaf entries without existing recipes
            const existingRec = this.db.getRecipe(entry.itemId);
            if (entry.ingredients.length > 0 || !existingRec) {
              // Preserve seed Forge time if Wiki table lacked it
              const forgeTimeSec =
                entry.forgeTimeSec > 0
                  ? entry.forgeTimeSec
                  : isRoot && obtaining.forgeTimeSec > 0
                    ? obtaining.forgeTimeSec
                    : existingRec?.forgeTimeSec ?? 0;
              const recipeType = forgeTimeSec > 0 ? 'forge' : entry.recipeType;

              const rec: RecipeDefinition = {
                itemId: entry.itemId,
                recipeType,
                forgeTimeSec,
                outputQty: entry.outputQty,
                upgradesFrom: isRoot ? infobox.upgradesFrom : existingRec?.upgradesFrom ?? null,
                hotmReq: isRoot ? infobox.hotmReq : existingRec?.hotmReq ?? null,
                ingredients: entry.ingredients.map((i) => ({ itemId: i.itemId, qty: i.qty })),
                source: 'wiki',
                isManualOverride: false,
                updatedAt: now,
              };
              if (this.db.upsertRecipe(rec, false)) {
                onRecipeSaved();
              }
            }
          }
        });

        const savedRoot = this.db.getItem(canonicalId) ?? this.db.getItem(slugifyItemId(drlTree.name));
        if (savedRoot) return savedRoot;
      }
    }

    // Secondary path: Crafting table or Obtaining prose + recursive child lookup
    const itemDef = this.ensureItemRecord(
      canonicalId,
      canonicalTitle,
      canonicalTitle,
      inferCategory(canonicalTitle, infobox.category),
      infobox.rarity
    );
    touchedItemIds.set(itemDef.id, null);

    const craftingIngredients = parseCraftingRecipeTable(page.wikitext);
    const forgeMatch = forgeDurations.get(normalizeWikiKey(canonicalTitle));
    const forgeTimeSec = forgeMatch?.forgeTimeSec ?? obtaining.forgeTimeSec ?? 0;

    const rawIngredients =
      craftingIngredients && craftingIngredients.length > 0
        ? craftingIngredients
        : obtaining.ingredients;

    if (rawIngredients.length > 0) {
      const resolvedIngredients: Array<{ itemId: string; qty: number }> = [];
      for (const ing of rawIngredients) {
        const existingChild = this.db.getItem(toCanonicalWikiItemId(ing.name));
        if (existingChild) {
          touchedItemIds.set(existingChild.id, null);
          resolvedIngredients.push({ itemId: existingChild.id, qty: ing.qty });
        } else {
          const childItem = await this.importTitleRecursive(
            ing.name,
            depth + 1,
            nextVisiting,
            forgeDurations,
            touchedItemIds,
            onRecipeSaved
          );
          resolvedIngredients.push({ itemId: childItem.id, qty: ing.qty });
        }
      }

      const recType = forgeTimeSec > 0 || obtaining.isForge ? 'forge' : 'craft';
      const rec: RecipeDefinition = {
        itemId: itemDef.id,
        recipeType: recType,
        forgeTimeSec,
        outputQty: 1,
        upgradesFrom: infobox.upgradesFrom,
        hotmReq: infobox.hotmReq,
        ingredients: resolvedIngredients,
        source: 'wiki',
        isManualOverride: false,
        updatedAt: Date.now(),
      };
      if (this.db.upsertRecipe(rec, false)) {
        onRecipeSaved();
      }
    } else if (!this.db.getRecipe(itemDef.id)) {
      this.db.upsertRecipe({
        itemId: itemDef.id,
        recipeType: 'none',
        forgeTimeSec: 0,
        outputQty: 1,
        upgradesFrom: infobox.upgradesFrom,
        hotmReq: infobox.hotmReq,
        ingredients: [],
        source: 'wiki',
        isManualOverride: false,
        updatedAt: Date.now(),
      });
    }

    return itemDef;
  }

  private ensureItemRecord(
    id: string,
    name: string,
    wikiTitle: string,
    category: ItemCategory,
    rarity: ItemDefinition['rarity']
  ): ItemDefinition {
    const existing = this.db.getItem(id);
    if (existing) return existing;

    const item: ItemDefinition = {
      id,
      name,
      wikiTitle,
      wikiUrl: `https://hypixelskyblock.minecraft.wiki/w/${encodeURIComponent(wikiTitle.replace(/ /g, '_')).replace(/%2F/g, '/')}`,
      category,
      rarity,
      compressionFamily: null,
      compressionTier: null,
      baseUnits: 1,
      iconFile: null,
      updatedAt: Date.now(),
    };
    this.db.upsertItem(item);
    return item;
  }
}
