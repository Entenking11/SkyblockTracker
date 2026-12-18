import { getCompressionFamilyByItem, resolveRawPoolKey } from './compression.js';
import { applyQuickForge } from './forgeTime.js';
import {
  countOwnedPetsAtLeastRarity,
  formatPetRarityLabel,
  getKatUpgradeSummary,
  getPetDefinition,
  getPetPoolKey,
  getPetRarityRank,
  isPetItemId,
  parsePetPoolKey,
} from './pets.js';
import type {
  ActiveForgeSlot,
  AppSettings,
  CalculationResult,
  CompletionDeduction,
  CompletionPreview,
  ForgeRecommendation,
  ForgeStepNeed,
  GoalItem,
  ItemCategory,
  ItemDefinition,
  ItemUsageRef,
  MissingIngredientSummary,
  RawMaterialNeed,
  RecipeDefinition,
} from './types.js';

export interface CalculateTrackerInput {
  goals: GoalItem[];
  items: ItemDefinition[];
  recipes: RecipeDefinition[];
  inventoryPool: Record<string, number>;
  activeForgeSlots: ActiveForgeSlot[];
  settings: AppSettings;
  nowMs?: number;
}

const MAX_RECURSION_DEPTH = 14;

export function isCoinItemId(itemId: string): boolean {
  const lower = itemId.toLowerCase();
  return lower === 'coin' || lower === 'coins' || lower.endsWith('_coin') || lower.endsWith('_coins');
}

export function getForgeSlotRemainingSec(slot: ActiveForgeSlot, nowMs = Date.now()): number {
  return Math.max(0, Math.ceil((slot.endsAt - nowMs) / 1000));
}

function getEffectiveIngredients(
  recipe: RecipeDefinition,
  upgradeOnly: boolean
): Array<{ itemId: string; qty: number }> {
  return recipe.ingredients.filter((ing) => {
    if (isCoinItemId(ing.itemId) || ing.qty <= 0) return false;
    if (upgradeOnly && recipe.upgradesFrom && ing.itemId === recipe.upgradesFrom) {
      return false;
    }
    return true;
  });
}

function makeFallbackItem(itemId: string): ItemDefinition {
  return {
    id: itemId,
    name: itemId.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase()),
    wikiTitle: itemId.replace(/_/g, ' '),
    wikiUrl: `https://hypixelskyblock.minecraft.wiki/w/${encodeURIComponent(itemId)}`,
    category: 'other',
    rarity: 'common',
    compressionFamily: null,
    compressionTier: null,
    baseUnits: 1,
    iconFile: null,
    updatedAt: 0,
  };
}

function resolveGoalExpansionEntries(
  goal: GoalItem,
  itemsById: Map<string, ItemDefinition>,
  recipesById: Map<string, RecipeDefinition>,
  inventoryPool: Record<string, number>
): Array<{
  itemId: string;
  fullQty: number;
  netQty: number;
  upgradeOnly: boolean;
  displayGoalName: string;
}> {
  if (!isPetItemId(goal.itemId)) {
    return [
      {
        itemId: goal.itemId,
        fullQty: goal.quantity,
        netQty: goal.quantity,
        upgradeOnly: goal.upgradeOnly,
        displayGoalName: itemsById.get(goal.itemId)?.name ?? goal.itemId,
      },
    ];
  }

  const petDef = getPetDefinition(goal.itemId)!;
  const targetRarity = goal.targetRarity ?? petDef.defaultRarity;
  const ownedAtTarget = countOwnedPetsAtLeastRarity(goal.itemId, targetRarity, inventoryPool);
  const neededNet = Math.max(0, goal.quantity - ownedAtTarget);

  if (goal.katFromRarity && getPetRarityRank(goal.katFromRarity) < getPetRarityRank(targetRarity)) {
    const kat = getKatUpgradeSummary(goal.itemId, goal.katFromRarity, targetRarity);
    const label = `${petDef.name} (${formatPetRarityLabel(goal.katFromRarity)} → ${formatPetRarityLabel(targetRarity)})`;
    if (kat.ingredients.length > 0) {
      return kat.ingredients.map((ing) => ({
        itemId: ing.itemId,
        fullQty: ing.qty * goal.quantity,
        netQty: ing.qty * neededNet,
        upgradeOnly: false,
        displayGoalName: label,
      }));
    }
    return [
      {
        itemId: getPetPoolKey(goal.itemId, targetRarity),
        fullQty: goal.quantity,
        netQty: neededNet,
        upgradeOnly: false,
        displayGoalName: label,
      },
    ];
  }

  const label = `${formatPetRarityLabel(targetRarity)} ${petDef.name}`;
  const petRecipe = recipesById.get(goal.itemId);
  if (targetRarity === 'common' && petRecipe && petRecipe.recipeType !== 'none' && petRecipe.ingredients.length > 0) {
    return [
      {
        itemId: goal.itemId,
        fullQty: goal.quantity,
        netQty: neededNet,
        upgradeOnly: false,
        displayGoalName: label,
      },
    ];
  }

  return [
    {
      itemId: getPetPoolKey(goal.itemId, targetRarity),
      fullQty: goal.quantity,
      netQty: neededNet,
      upgradeOnly: false,
      displayGoalName: label,
    },
  ];
}

/**
 * Computes raw material totals, forge intermediates, active slot crediting,
 * "Was jetzt schmieden?" recommendations, and dependency-aware realistic forge time.
 */
export function calculateTrackerView(input: CalculateTrackerInput): CalculationResult {
  const nowMs = input.nowMs ?? Date.now();
  const itemsById = new Map<string, ItemDefinition>(input.items.map((it) => [it.id, it]));
  const recipesById = new Map<string, RecipeDefinition>(input.recipes.map((r) => [r.itemId, r]));

  const activeGoals = input.goals.filter((g) => !g.completed && g.active !== false && g.quantity > 0);

  // Full gross requirements (ignoring currently owned forged parts)
  const fullRawRequired = new Map<string, number>();
  const fullForgeRequired = new Map<string, number>();
  const topoDepthMap = new Map<string, number>();
  const rawUsedBy = new Map<string, Map<string, ItemUsageRef>>();
  const forgeUsedBy = new Map<string, Map<string, ItemUsageRef>>();
  const preferredTierByBase = new Map<string, { tierId: string; baseUnits: number }>();

  function recordPreferredTier(candidateItemId: string): void {
    const fam = getCompressionFamilyByItem(candidateItemId, itemsById.get(candidateItemId));
    if (!fam) return;
    const tier = fam.tiers.find((t) => t.itemId === candidateItemId);
    if (!tier) return;
    const prev = preferredTierByBase.get(fam.baseItemId);
    if (!prev || tier.baseUnits > prev.baseUnits) {
      preferredTierByBase.set(fam.baseItemId, { tierId: tier.id, baseUnits: tier.baseUnits });
    }
  }

  function recordUsage(
    targetMap: Map<string, Map<string, ItemUsageRef>>,
    key: string,
    goal: GoalItem,
    amount: number,
    goalItemNameOverride?: string
  ): void {
    let byGoal = targetMap.get(key);
    if (!byGoal) {
      byGoal = new Map();
      targetMap.set(key, byGoal);
    }
    const existing = byGoal.get(goal.id);
    if (existing) {
      existing.quantity += amount;
    } else {
      const rootItem = itemsById.get(goal.itemId);
      byGoal.set(goal.id, {
        listId: goal.listId,
        goalId: goal.id,
        goalItemId: goal.itemId,
        goalItemName: goalItemNameOverride ?? rootItem?.name ?? goal.itemId,
        quantity: amount,
      });
    }
  }

  function expandFull(
    itemId: string,
    qty: number,
    upgradeOnly: boolean,
    depth: number,
    visiting: Set<string>,
    rootGoal: GoalItem,
    goalNameOverride?: string
  ): number {
    if (qty <= 0 || isCoinItemId(itemId)) return 0;
    if (depth > MAX_RECURSION_DEPTH || visiting.has(itemId)) {
      const poolKey = resolveRawPoolKey(itemId, itemsById);
      const baseAmount = qty * poolKey.multiplier;
      fullRawRequired.set(poolKey.baseItemId, (fullRawRequired.get(poolKey.baseItemId) ?? 0) + baseAmount);
      recordUsage(rawUsedBy, poolKey.baseItemId, rootGoal, baseAmount, goalNameOverride);
      return 0;
    }

    const recipe = recipesById.get(itemId);
    if (!recipe || recipe.recipeType === 'none' || recipe.ingredients.length === 0) {
      const poolKey = resolveRawPoolKey(itemId, itemsById);
      const baseAmount = qty * poolKey.multiplier;
      fullRawRequired.set(poolKey.baseItemId, (fullRawRequired.get(poolKey.baseItemId) ?? 0) + baseAmount);
      recordUsage(rawUsedBy, poolKey.baseItemId, rootGoal, baseAmount, goalNameOverride);
      return 0;
    }

    const nextVisiting = new Set(visiting);
    nextVisiting.add(itemId);
    const outQty = recipe.outputQty > 0 ? recipe.outputQty : 1;
    const batches = qty / outQty;
    const ingredients = getEffectiveIngredients(recipe, upgradeOnly);

    if (recipe.recipeType === 'forge') {
      fullForgeRequired.set(itemId, (fullForgeRequired.get(itemId) ?? 0) + qty);
      recordUsage(forgeUsedBy, itemId, rootGoal, qty, goalNameOverride);
    }

    let maxChildDepth = 0;
    for (const ing of ingredients) {
      recordPreferredTier(ing.itemId);
      const childDepth = expandFull(ing.itemId, ing.qty * batches, false, depth + 1, nextVisiting, rootGoal, goalNameOverride);
      maxChildDepth = Math.max(maxChildDepth, childDepth);
    }

    if (recipe.recipeType === 'forge') {
      const myDepth = maxChildDepth + 1;
      topoDepthMap.set(itemId, Math.max(topoDepthMap.get(itemId) ?? 0, myDepth));
      return myDepth;
    }
    return maxChildDepth;
  }

  for (const goal of activeGoals) {
    const entries = resolveGoalExpansionEntries(goal, itemsById, recipesById, input.inventoryPool);
    for (const entry of entries) {
      const rootRecipe = recipesById.get(entry.itemId);
      if (!rootRecipe || rootRecipe.recipeType !== 'forge') {
        recordPreferredTier(entry.itemId);
      }
      expandFull(entry.itemId, entry.fullQty, entry.upgradeOnly, 0, new Set(), goal, entry.displayGoalName);
    }
  }

  // Build available forged inventory + active forge slots counts for top-down crediting
  const ownedForgedAvailable = new Map<string, number>();
  const activeSlotAvailable = new Map<string, number>();

  for (const forgeItemId of fullForgeRequired.keys()) {
    ownedForgedAvailable.set(forgeItemId, Math.max(0, input.inventoryPool[forgeItemId] ?? 0));
  }
  for (const slot of input.activeForgeSlots) {
    activeSlotAvailable.set(slot.itemId, (activeSlotAvailable.get(slot.itemId) ?? 0) + slot.quantity);
  }

  // Top-down allocation: determine how many raw materials & forge units remain needed
  // when existing finished forge parts (and currently running forge slots) are credited.
  const remainingRawNeeded = new Map<string, number>();
  const remainingForgeToStart = new Map<string, number>();
  const ownedForgedUsedBySteps = new Map<string, number>();
  const activeSlotsUsedBySteps = new Map<string, number>();

  function expandNet(
    itemId: string,
    qty: number,
    upgradeOnly: boolean,
    depth: number,
    visiting: Set<string>,
    isRootGoal: boolean
  ): void {
    if (qty <= 0 || isCoinItemId(itemId)) return;

    const recipe = recipesById.get(itemId);
    if (!recipe || recipe.recipeType === 'none' || recipe.ingredients.length === 0 || depth > MAX_RECURSION_DEPTH || visiting.has(itemId)) {
      const poolKey = resolveRawPoolKey(itemId, itemsById);
      remainingRawNeeded.set(poolKey.baseItemId, (remainingRawNeeded.get(poolKey.baseItemId) ?? 0) + qty * poolKey.multiplier);
      return;
    }

    let remainingQty = qty;

    if (recipe.recipeType === 'forge') {
      // Root goals are also credited if already owned in pool or currently forging (unless user completes goal)
      const availOwned = ownedForgedAvailable.get(itemId) ?? 0;
      const takeOwned = Math.min(remainingQty, availOwned);
      if (takeOwned > 0) {
        ownedForgedAvailable.set(itemId, availOwned - takeOwned);
        ownedForgedUsedBySteps.set(itemId, (ownedForgedUsedBySteps.get(itemId) ?? 0) + takeOwned);
        remainingQty -= takeOwned;
      }

      const availSlot = activeSlotAvailable.get(itemId) ?? 0;
      const takeSlot = Math.min(remainingQty, availSlot);
      if (takeSlot > 0) {
        activeSlotAvailable.set(itemId, availSlot - takeSlot);
        activeSlotsUsedBySteps.set(itemId, (activeSlotsUsedBySteps.get(itemId) ?? 0) + takeSlot);
        remainingQty -= takeSlot;
      }

      if (remainingQty <= 1e-9) return;
      if (!isRootGoal || fullForgeRequired.has(itemId)) {
        remainingForgeToStart.set(itemId, (remainingForgeToStart.get(itemId) ?? 0) + remainingQty);
      }
    }

    const nextVisiting = new Set(visiting);
    nextVisiting.add(itemId);
    const outQty = recipe.outputQty > 0 ? recipe.outputQty : 1;
    const batches = remainingQty / outQty;
    const ingredients = getEffectiveIngredients(recipe, upgradeOnly);

    for (const ing of ingredients) {
      expandNet(ing.itemId, ing.qty * batches, false, depth + 1, nextVisiting, false);
    }
  }

  for (const goal of activeGoals) {
    const entries = resolveGoalExpansionEntries(goal, itemsById, recipesById, input.inventoryPool);
    for (const entry of entries) {
      expandNet(entry.itemId, entry.netQty, entry.upgradeOnly, 0, new Set(), true);
    }
  }

  // Raw materials array
  const rawMaterials: RawMaterialNeed[] = [];
  for (const [baseItemId, requiredBase] of fullRawRequired.entries()) {
    const parsedPet = parsePetPoolKey(baseItemId);
    let item: ItemDefinition;
    let rawOwnedBase: number;
    if (parsedPet) {
      const basePet = itemsById.get(parsedPet.itemId) ?? makeFallbackItem(parsedPet.itemId);
      item = {
        ...basePet,
        name: `${formatPetRarityLabel(parsedPet.rarity)} ${basePet.name}`,
        rarity: parsedPet.rarity,
      };
      rawOwnedBase = countOwnedPetsAtLeastRarity(parsedPet.itemId, parsedPet.rarity, input.inventoryPool);
    } else {
      item = itemsById.get(baseItemId) ?? makeFallbackItem(baseItemId);
      rawOwnedBase = Math.max(0, input.inventoryPool[baseItemId] ?? 0);
    }
    const netStillNeededForRemainingForge = remainingRawNeeded.get(baseItemId) ?? 0;
    const creditedFromPartsBase = input.settings.countFinishedPartsTowardRaw
      ? Math.max(0, requiredBase - netStillNeededForRemainingForge)
      : 0;
    const effectiveOwnedBase = Math.min(requiredBase, rawOwnedBase + creditedFromPartsBase);
    const missingBase = Math.max(0, requiredBase - effectiveOwnedBase);
    const progressPct = requiredBase > 0 ? Math.min(100, (effectiveOwnedBase / requiredBase) * 100) : 100;

    rawMaterials.push({
      itemId: baseItemId,
      item,
      category: item.category,
      requiredBase,
      rawOwnedBase,
      creditedFromPartsBase,
      effectiveOwnedBase,
      missingBase,
      progressPct,
      compressionFamily: parsedPet ? null : getCompressionFamilyByItem(baseItemId, item),
      preferredTierId: parsedPet ? parsedPet.rarity : (preferredTierByBase.get(baseItemId)?.tierId ?? null),
      usedBy: [...(rawUsedBy.get(baseItemId)?.values() ?? [])],
    });
  }

  const categoryOrder: Record<ItemCategory, number> = {
    ore: 0,
    gemstone: 1,
    drop: 2,
    forged: 3,
    gear: 4,
    other: 5,
  };
  rawMaterials.sort((a, b) => {
    const catDiff = (categoryOrder[a.category] ?? 9) - (categoryOrder[b.category] ?? 9);
    if (catDiff !== 0) return catDiff;
    return b.requiredBase - a.requiredBase;
  });

  // Compute critical path & downstream depth for each forge item (from the active goals DAG)
  const criticalPathCache = new Map<string, number>();
  const downstreamDepthMap = new Map<string, number>();

  // Build reverse dependency edges: childForgeId -> parentForgeIds[]
  const parentsOf = new Map<string, Set<string>>();
  for (const forgeId of fullForgeRequired.keys()) {
    const rec = recipesById.get(forgeId);
    if (!rec) continue;
    const isGoalUpgradeOnly = activeGoals.some((g) => g.itemId === forgeId && g.upgradeOnly);
    const ings = getEffectiveIngredients(rec, isGoalUpgradeOnly);
    for (const ing of ings) {
      const childRec = recipesById.get(ing.itemId);
      if (childRec?.recipeType === 'forge') {
        if (!parentsOf.has(ing.itemId)) parentsOf.set(ing.itemId, new Set());
        parentsOf.get(ing.itemId)!.add(forgeId);
      }
    }
  }

  function computeDownstreamCritical(forgeId: string, seen: Set<string>): { critSec: number; depth: number } {
    if (seen.has(forgeId)) return { critSec: 0, depth: 0 };
    if (criticalPathCache.has(forgeId)) {
      return {
        critSec: criticalPathCache.get(forgeId)!,
        depth: downstreamDepthMap.get(forgeId) ?? 0,
      };
    }
    const rec = recipesById.get(forgeId);
    const myTime = rec
      ? applyQuickForge(rec.forgeTimeSec, input.settings.quickForgeLevel, input.settings.moltenForgeActive)
      : 0;
    const nextSeen = new Set(seen);
    nextSeen.add(forgeId);

    let maxParentSec = 0;
    let maxParentDepth = 0;
    const parents = parentsOf.get(forgeId);
    if (parents) {
      for (const pId of parents) {
        const res = computeDownstreamCritical(pId, nextSeen);
        maxParentSec = Math.max(maxParentSec, res.critSec);
        maxParentDepth = Math.max(maxParentDepth, res.depth);
      }
    }
    const critSec = myTime + maxParentSec;
    const depth = (parents && parents.size > 0 ? 1 : 0) + maxParentDepth;
    criticalPathCache.set(forgeId, critSec);
    downstreamDepthMap.set(forgeId, depth);
    return { critSec, depth };
  }

  for (const forgeId of fullForgeRequired.keys()) {
    computeDownstreamCritical(forgeId, new Set());
  }

  // Forge steps summary & "canForgeNowCount"
  const forgeSteps: ForgeStepNeed[] = [];
  for (const [forgeId, required] of fullForgeRequired.entries()) {
    const item = itemsById.get(forgeId) ?? makeFallbackItem(forgeId);
    const rec = recipesById.get(forgeId)!;
    const owned = Math.max(0, input.inventoryPool[forgeId] ?? 0);
    const inForge = input.activeForgeSlots
      .filter((s) => s.itemId === forgeId)
      .reduce((sum, s) => sum + s.quantity, 0);
    const remainingToForge = Math.max(0, Math.ceil((remainingForgeToStart.get(forgeId) ?? 0) - 1e-6));
    const effectiveDurationSec = applyQuickForge(
      rec.forgeTimeSec,
      input.settings.quickForgeLevel,
      input.settings.moltenForgeActive
    );

    const isGoalUpgradeOnly = activeGoals.some((g) => g.itemId === forgeId && g.upgradeOnly);
    const ings = getEffectiveIngredients(rec, isGoalUpgradeOnly);
    const directIngredients: MissingIngredientSummary[] = [];
    const missingDirectIngredients: MissingIngredientSummary[] = [];
    let maxPossibleNow = Infinity;

    for (const ing of ings) {
      const ingItem = itemsById.get(ing.itemId) ?? makeFallbackItem(ing.itemId);
      const ingRec = recipesById.get(ing.itemId);
      const isForgedOrNonCompressed = ingRec?.recipeType === 'forge';

      if (isForgedOrNonCompressed) {
        const avail = Math.max(0, input.inventoryPool[ing.itemId] ?? 0);
        const possible = Math.floor(avail / ing.qty);
        maxPossibleNow = Math.min(maxPossibleNow, possible);
        const summary: MissingIngredientSummary = {
          itemId: ing.itemId,
          name: ingItem.name,
          required: ing.qty,
          available: avail,
          missing: Math.max(0, ing.qty - avail),
          isBasePoolMaterial: false,
        };
        directIngredients.push(summary);
        if (avail < ing.qty) {
          missingDirectIngredients.push(summary);
        }
      } else {
        const poolKey = resolveRawPoolKey(ing.itemId, itemsById);
        const availBase = Math.max(0, input.inventoryPool[poolKey.baseItemId] ?? 0);
        const reqBasePerForge = ing.qty * poolKey.multiplier;
        const possible = reqBasePerForge > 0 ? Math.floor(availBase / reqBasePerForge) : Infinity;
        maxPossibleNow = Math.min(maxPossibleNow, possible);
        const summary: MissingIngredientSummary = {
          itemId: ing.itemId,
          name: ingItem.name,
          required: ing.qty,
          available: availBase / poolKey.multiplier,
          missing: Math.max(0, (reqBasePerForge - availBase) / poolKey.multiplier),
          isBasePoolMaterial: true,
        };
        directIngredients.push(summary);
        if (availBase < reqBasePerForge) {
          missingDirectIngredients.push(summary);
        }
      }
    }

    const canForgeNowCount = maxPossibleNow === Infinity ? remainingToForge : Math.max(0, Math.min(remainingToForge, maxPossibleNow));

    forgeSteps.push({
      itemId: forgeId,
      item,
      recipe: rec,
      required,
      owned,
      inForge,
      remainingToForge,
      effectiveDurationSec,
      canForgeNowCount,
      directIngredients,
      missingDirectIngredients,
      criticalPathSec: criticalPathCache.get(forgeId) ?? effectiveDurationSec,
      downstreamDepth: downstreamDepthMap.get(forgeId) ?? 0,
      topoDepth: topoDepthMap.get(forgeId) ?? 1,
      usedBy: [...(forgeUsedBy.get(forgeId)?.values() ?? [])],
    });
  }

  forgeSteps.sort((a, b) => {
    if (a.topoDepth !== b.topoDepth) return a.topoDepth - b.topoDepth;
    return b.criticalPathSec - a.criticalPathSec;
  });

  // "Was jetzt schmieden?" recommendations
  const recommendations: ForgeRecommendation[] = forgeSteps
    .filter((step) => step.remainingToForge > 0 && step.canForgeNowCount > 0)
    .sort((a, b) => {
      if (b.criticalPathSec !== a.criticalPathSec) return b.criticalPathSec - a.criticalPathSec;
      if (b.downstreamDepth !== a.downstreamDepth) return b.downstreamDepth - a.downstreamDepth;
      return b.effectiveDurationSec - a.effectiveDurationSec;
    })
    .map((step) => {
      const reason =
        step.downstreamDepth >= 2
          ? `Engpass auf kritischem Pfad (${step.downstreamDepth} Folgeschritte)`
          : step.downstreamDepth === 1
            ? 'Wird direkt für übergeordnetes Forge-Ziel benötigt'
            : 'Direkt schmiedbares Ziel-Teil';
      return {
        itemId: step.itemId,
        name: step.item.name,
        rarity: step.item.rarity,
        canForgeNowCount: step.canForgeNowCount,
        remainingToForge: step.remainingToForge,
        effectiveDurationSec: step.effectiveDurationSec,
        criticalPathSec: step.criticalPathSec,
        downstreamDepth: step.downstreamDepth,
        reason,
      };
    });

  // Dependency-aware parallel Forge time simulation
  const sim = simulateRealisticForgeTime({
    goals: activeGoals,
    itemsById,
    recipesById,
    inventoryPool: input.inventoryPool,
    activeForgeSlots: input.activeForgeSlots,
    settings: input.settings,
    criticalPathCache,
    nowMs,
  });

  // Overall progress % (weighted by raw base units + completed forge time)
  let totalRawReqSum = 0;
  let totalRawEffSum = 0;
  let openRawCategories = 0;
  for (const mat of rawMaterials) {
    totalRawReqSum += mat.requiredBase;
    totalRawEffSum += mat.effectiveOwnedBase;
    if (mat.missingBase > 0.001) openRawCategories++;
  }
  const overallProgressPct =
    activeGoals.length === 0
      ? 0
      : totalRawReqSum > 0
        ? Math.min(100, (totalRawEffSum / totalRawReqSum) * 100)
        : forgeSteps.length > 0
          ? Math.min(
              100,
              (forgeSteps.filter((f) => f.remainingToForge === 0).length / forgeSteps.length) * 100
            )
          : 0;

  const totalForgeUnitsRequired = forgeSteps.reduce((s, f) => s + f.required, 0);
  const totalForgeUnitsRemaining = forgeSteps.reduce((s, f) => s + f.remainingToForge, 0);

  const nextFinishingSlotAt =
    input.activeForgeSlots.length > 0
      ? Math.min(...input.activeForgeSlots.map((s) => s.endsAt))
      : null;

  return {
    rawMaterials,
    forgeSteps,
    recommendations,
    kpis: {
      activeGoalsCount: activeGoals.length,
      overallProgressPct,
      totalRawCategories: rawMaterials.length,
      openRawCategories,
      totalForgeUnitsRequired,
      totalForgeUnitsRemaining,
      totalSequentialRemainingSec: sim.totalSequentialRemainingSec,
      realisticMinRemainingSec: sim.realisticMinRemainingSec,
      criticalPathSec: sim.criticalPathSec,
      activeSlotsCount: input.activeForgeSlots.length,
      unlockedSlotsCount: input.settings.unlockedForgeSlots,
      nextFinishingSlotAt,
    },
  };
}

interface SimJob {
  id: number;
  itemId: string;
  durationSec: number;
  criticalPathSec: number;
  remainingChildDeps: number;
  parentJobId: number | null;
}

function simulateRealisticForgeTime(params: {
  goals: GoalItem[];
  itemsById: Map<string, ItemDefinition>;
  recipesById: Map<string, RecipeDefinition>;
  inventoryPool: Record<string, number>;
  activeForgeSlots: ActiveForgeSlot[];
  settings: AppSettings;
  criticalPathCache: Map<string, number>;
  nowMs: number;
}): {
  totalSequentialRemainingSec: number;
  realisticMinRemainingSec: number;
  criticalPathSec: number;
} {
  const { goals, itemsById, recipesById, inventoryPool, activeForgeSlots, settings, criticalPathCache, nowMs } = params;
  const slotsCapacity = Math.max(1, Math.min(7, settings.unlockedForgeSlots));

  const ownedForgeAvail = new Map<string, number>();
  for (const [k, v] of Object.entries(inventoryPool)) {
    const rec = recipesById.get(k);
    if (rec?.recipeType === 'forge' && v > 0) {
      ownedForgeAvail.set(k, v);
    }
  }

  // Active forge slots produce units when their remaining time elapses
  const activeSlotAvail = new Map<string, Array<{ remainingSec: number }>>();
  for (const slot of activeForgeSlots) {
    const remSec = Math.max(0, Math.ceil((slot.endsAt - nowMs) / 1000));
    if (!activeSlotAvail.has(slot.itemId)) activeSlotAvail.set(slot.itemId, []);
    for (let i = 0; i < slot.quantity; i++) {
      activeSlotAvail.get(slot.itemId)!.push({ remainingSec: remSec });
    }
  }
  for (const arr of activeSlotAvail.values()) {
    arr.sort((a, b) => a.remainingSec - b.remainingSec);
  }

  let nextJobId = 1;
  const jobs: SimJob[] = [];

  // Returns: { waitSec: number (0 if owned/raw, >0 if waiting on active slot), jobId: number | null }
  function buildJobTree(
    itemId: string,
    qty: number,
    upgradeOnly: boolean,
    parentJobId: number | null,
    depth: number,
    visiting: Set<string>
  ): number[] {
    if (qty <= 0 || isCoinItemId(itemId) || depth > MAX_RECURSION_DEPTH || visiting.has(itemId)) {
      return [];
    }
    const rec = recipesById.get(itemId);
    if (!rec || rec.recipeType === 'none' || rec.ingredients.length === 0) {
      return [];
    }

    const nextVisiting = new Set(visiting);
    nextVisiting.add(itemId);
    const ingredients = getEffectiveIngredients(rec, upgradeOnly);

    if (rec.recipeType === 'craft') {
      const outQty = rec.outputQty > 0 ? rec.outputQty : 1;
      const batches = qty / outQty;
      const activeWaits: number[] = [];
      for (const ing of ingredients) {
        activeWaits.push(...buildJobTree(ing.itemId, ing.qty * batches, false, parentJobId, depth + 1, nextVisiting));
      }
      return activeWaits;
    }

    // Forge item: split into discrete integer units (capped safely for huge quantities)
    const count = Math.ceil(qty - 1e-6);
    const activeWaits: number[] = [];
    for (let u = 0; u < count; u++) {
      const availOwned = ownedForgeAvail.get(itemId) ?? 0;
      if (availOwned >= 1) {
        ownedForgeAvail.set(itemId, availOwned - 1);
        continue;
      }

      const slotQueue = activeSlotAvail.get(itemId);
      if (slotQueue && slotQueue.length > 0) {
        const slotItem = slotQueue.shift()!;
        activeWaits.push(slotItem.remainingSec);
        continue;
      }

      const durationSec = applyQuickForge(
        rec.forgeTimeSec,
        settings.quickForgeLevel,
        settings.moltenForgeActive
      );
      const job: SimJob = {
        id: nextJobId++,
        itemId,
        durationSec,
        criticalPathSec: criticalPathCache.get(itemId) ?? durationSec,
        remainingChildDeps: 0,
        parentJobId,
      };
      jobs.push(job);
      if (parentJobId !== null) {
        const parent = jobs.find((j) => j.id === parentJobId);
        if (parent) parent.remainingChildDeps += 1;
      }

      for (const ing of ingredients) {
        const childWaits = buildJobTree(ing.itemId, ing.qty, false, job.id, depth + 1, nextVisiting);
        if (childWaits.length > 0) {
          // Represent waiting on an already-running active forge slot as a zero-slot-cost virtual delay or active slot event
          for (const waitSec of childWaits) {
            if (waitSec > 0) {
              job.remainingChildDeps += 1;
              activeWaitEvents.push({ finishAt: waitSec, unblockJobId: job.id });
            }
          }
        }
      }
    }
    return activeWaits;
  }

  const activeWaitEvents: Array<{ finishAt: number; unblockJobId: number }> = [];

  for (const goal of goals) {
    if (goal.completed || goal.active === false || goal.quantity <= 0) continue;
    const entries = resolveGoalExpansionEntries(goal, itemsById, recipesById, inventoryPool);
    for (const entry of entries) {
      if (entry.netQty > 0) {
        buildJobTree(entry.itemId, entry.netQty, entry.upgradeOnly, null, 0, new Set());
      }
    }
  }

  const totalPendingJobSec = jobs.reduce((sum, j) => sum + j.durationSec, 0);
  const activeSlotsMaxRem = activeForgeSlots.reduce(
    (max, s) => Math.max(max, Math.max(0, Math.ceil((s.endsAt - nowMs) / 1000))),
    0
  );
  const activeSlotsSumRem = activeForgeSlots.reduce(
    (sum, s) => sum + Math.max(0, Math.ceil((s.endsAt - nowMs) / 1000)),
    0
  );

  if (jobs.length === 0) {
    return {
      totalSequentialRemainingSec: activeSlotsSumRem,
      realisticMinRemainingSec: activeSlotsMaxRem,
      criticalPathSec: activeSlotsMaxRem,
    };
  }

  // Event-driven list scheduling across `slotsCapacity`
  const jobsById = new Map(jobs.map((j) => [j.id, j]));
  const runningSlots: Array<{ finishAt: number; jobId: number | null }> = activeForgeSlots
    .slice(0, slotsCapacity)
    .map((s) => ({
      finishAt: Math.max(0, Math.ceil((s.endsAt - nowMs) / 1000)),
      jobId: null,
    }));

  const readyQueue: SimJob[] = jobs.filter((j) => j.remainingChildDeps === 0);
  const pendingWaitEvents = [...activeWaitEvents].sort((a, b) => a.finishAt - b.finishAt);
  let currentTime = 0;

  const sortReady = () => {
    readyQueue.sort((a, b) => {
      if (b.criticalPathSec !== a.criticalPathSec) return b.criticalPathSec - a.criticalPathSec;
      return b.durationSec - a.durationSec;
    });
  };

  let completedCount = 0;
  let guard = 0;
  while (completedCount < jobs.length && guard < 100000) {
    guard++;

    // Release any wait events at or before currentTime
    while (pendingWaitEvents.length > 0 && pendingWaitEvents[0].finishAt <= currentTime) {
      const ev = pendingWaitEvents.shift()!;
      const target = jobsById.get(ev.unblockJobId);
      if (target) {
        target.remainingChildDeps = Math.max(0, target.remainingChildDeps - 1);
        if (target.remainingChildDeps === 0) {
          readyQueue.push(target);
        }
      }
    }

    sortReady();

    // Fill free slots
    while (runningSlots.length < slotsCapacity && readyQueue.length > 0) {
      const job = readyQueue.shift()!;
      runningSlots.push({
        finishAt: currentTime + job.durationSec,
        jobId: job.id,
      });
    }

    // Advance to earliest completion event (either a running slot or an activeWaitEvent)
    const nextSlotFinish = runningSlots.length > 0 ? Math.min(...runningSlots.map((s) => s.finishAt)) : Infinity;
    const nextWaitFinish = pendingWaitEvents.length > 0 ? pendingWaitEvents[0].finishAt : Infinity;
    const nextTime = Math.min(nextSlotFinish, nextWaitFinish);

    if (!Number.isFinite(nextTime)) break;
    currentTime = nextTime;

    // Complete all slots finishing at currentTime
    for (let i = runningSlots.length - 1; i >= 0; i--) {
      if (runningSlots[i].finishAt <= currentTime) {
        const finished = runningSlots.splice(i, 1)[0];
        if (finished.jobId !== null) {
          completedCount++;
          const job = jobsById.get(finished.jobId);
          if (job && job.parentJobId !== null) {
            const parent = jobsById.get(job.parentJobId);
            if (parent) {
              parent.remainingChildDeps = Math.max(0, parent.remainingChildDeps - 1);
              if (parent.remainingChildDeps === 0) {
                readyQueue.push(parent);
              }
            }
          }
        }
      }
    }
  }

  const maxCrit = Math.max(
    activeSlotsMaxRem,
    ...jobs.map((j) => j.criticalPathSec)
  );

  return {
    totalSequentialRemainingSec: totalPendingJobSec + activeSlotsSumRem,
    realisticMinRemainingSec: Math.max(currentTime, activeSlotsMaxRem),
    criticalPathSec: maxCrit,
  };
}

/**
 * Calculates exact deductions from inventoryPool when completing a Goal Item.
 */
export function calculateGoalCompletionPreview(
  goal: GoalItem,
  items: ItemDefinition[],
  recipes: RecipeDefinition[],
  inventoryPool: Record<string, number>
): CompletionPreview {
  const itemsById = new Map(items.map((i) => [i.id, i]));
  const recipesById = new Map(recipes.map((r) => [r.itemId, r]));
  const rootItem = itemsById.get(goal.itemId) ?? makeFallbackItem(goal.itemId);

  const simulatedPool = new Map<string, number>();
  for (const [k, v] of Object.entries(inventoryPool)) {
    simulatedPool.set(k, Math.max(0, v));
  }

  const deductionMap = new Map<string, { itemId: string; name: string; amount: number; available: number; kind: 'forged_part' | 'raw_material' }>();

  function consume(itemId: string, qty: number, isRoot: boolean, upgradeOnly: boolean, depth: number, visiting: Set<string>): void {
    if (qty <= 0 || isCoinItemId(itemId)) return;

    const rec = recipesById.get(itemId);
    const item = itemsById.get(itemId) ?? makeFallbackItem(itemId);

    // If not root and we own this forged intermediate in the pool, consume it directly first
    if (!isRoot && rec?.recipeType === 'forge') {
      const avail = simulatedPool.get(itemId) ?? 0;
      const take = Math.min(qty, avail);
      if (take > 0) {
        simulatedPool.set(itemId, avail - take);
        const existing = deductionMap.get(itemId);
        if (existing) {
          existing.amount += take;
        } else {
          deductionMap.set(itemId, {
            itemId,
            name: item.name,
            amount: take,
            available: Math.max(0, inventoryPool[itemId] ?? 0),
            kind: 'forged_part',
          });
        }
        qty -= take;
      }
      if (qty <= 1e-9) return;
    }

    if (!rec || rec.recipeType === 'none' || rec.ingredients.length === 0 || depth > MAX_RECURSION_DEPTH || visiting.has(itemId)) {
      const poolKey = resolveRawPoolKey(itemId, itemsById);
      const baseItem = itemsById.get(poolKey.baseItemId) ?? makeFallbackItem(poolKey.baseItemId);
      const baseAmount = qty * poolKey.multiplier;
      const existing = deductionMap.get(poolKey.baseItemId);
      if (existing) {
        existing.amount += baseAmount;
      } else {
        deductionMap.set(poolKey.baseItemId, {
          itemId: poolKey.baseItemId,
          name: baseItem.name,
          amount: baseAmount,
          available: Math.max(0, inventoryPool[poolKey.baseItemId] ?? 0),
          kind: 'raw_material',
        });
      }
      return;
    }

    const nextVisiting = new Set(visiting);
    nextVisiting.add(itemId);
    const outQty = rec.outputQty > 0 ? rec.outputQty : 1;
    const batches = qty / outQty;
    const ings = getEffectiveIngredients(rec, isRoot ? upgradeOnly : false);
    for (const ing of ings) {
      consume(ing.itemId, ing.qty * batches, false, false, depth + 1, nextVisiting);
    }
  }

  const petEntries = isPetItemId(goal.itemId)
    ? resolveGoalExpansionEntries(goal, itemsById, recipesById, {})
    : null;
  if (petEntries) {
    for (const entry of petEntries) {
      if (!parsePetPoolKey(entry.itemId)) {
        consume(entry.itemId, entry.fullQty, true, entry.upgradeOnly, 0, new Set());
      }
    }
  } else {
    consume(goal.itemId, goal.quantity, true, goal.upgradeOnly, 0, new Set());
  }

  const deductions: CompletionDeduction[] = [];
  let canFullyCover = true;
  for (const d of deductionMap.values()) {
    const shortfall = Math.max(0, d.amount - d.available);
    if (shortfall > 1e-6) canFullyCover = false;
    deductions.push({
      itemId: d.itemId,
      name: d.name,
      amount: d.amount,
      available: d.available,
      shortfall,
      kind: d.kind,
    });
  }

  deductions.sort((a, b) => {
    if (a.kind !== b.kind) return a.kind === 'forged_part' ? -1 : 1;
    return b.amount - a.amount;
  });

  return {
    goalId: goal.id,
    itemId: goal.itemId,
    itemName: rootItem.name,
    quantity: goal.quantity,
    upgradeOnly: goal.upgradeOnly,
    deductions,
    canFullyCover,
  };
}
