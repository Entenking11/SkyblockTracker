import crypto from 'node:crypto';
import { Router, type Request, type Response } from 'express';
import type { z } from 'zod';
import {
  buildDivanArmorPresetGoals,
  buildDrillPresetGoals,
  calculateGoalCompletionPreview,
  getItemOwnedQuantityInUnit,
  isCoinItemId,
  mapSkyBlockIdToTrackerItemId,
  normalizePetRarity,
  parsePetPoolKey,
  resolveRawPoolKey,
  applyQuickForge,
  type AppSettings,
  type ArmorSlotType,
  type BackupPayload,
  type DivanArmorPresetConfig,
  type GoalItem,
  type ItemDefinition,
  type ItemRarity,
  type RecipeDefinition,
  HISTORY_DAYS,
} from '@skyblock-tracker/shared';
import type { TrackerDatabase } from '../db/database.js';
import type { ServerEventBus } from '../events/eventBus.js';
import type { IconCache } from '../wiki/iconCache.js';
import type { SyncScheduler } from '../wiki/syncScheduler.js';
import type { WikiImporter } from '../wiki/wikiImporter.js';
import type { MayorSyncService } from '../skyblock/mayorSyncService.js';
import type { ProfileSyncService } from '../skyblock/profileSyncService.js';
import { DailySnapshotRecorder } from '../history/dailySnapshotRecorder.js';
import {
  addGoalSchema,
  backupImportSchema,
  cancelForgeSlotSchema,
  createListSchema,
  createMaterialAlertSchema,
  divanPresetSchema,
  drillPresetSchema,
  duplicateListSchema,
  inventoryUpdateSchema,
  markMaterialAlertsNotifiedSchema,
  markNotifiedSchema,
  patchGoalSchema,
  patchListSchema,
  patchSettingsSchema,
  skyblockSyncSchema,
  startForgeSlotSchema,
  updateRecipeSchema,
  wikiImportSchema,
} from './schemas.js';

function makeId(prefix: string): string {
  return `${prefix}_${crypto.randomUUID().slice(0, 8)}`;
}

function parseBody<T>(schema: z.ZodType<T>, req: Request, res: Response): T | null {
  const parsed = schema.safeParse(req.body ?? {});
  if (!parsed.success) {
    const first = parsed.error.issues[0];
    const pathPrefix = first?.path?.length ? `${first.path.join('.')}: ` : '';
    res.status(400).json({ error: `${pathPrefix}${first?.message ?? 'Ungültige Anfrage.'}` });
    return null;
  }
  return parsed.data;
}

export function createApiRouter(deps: {
  db: TrackerDatabase;
  importer: WikiImporter;
  iconCache: IconCache;
  scheduler: SyncScheduler;
  profileSync: ProfileSyncService;
  mayorSync?: MayorSyncService;
  eventBus?: ServerEventBus;
}): Router {
  const { db, importer, iconCache, scheduler, profileSync, mayorSync, eventBus } = deps;
  const router = Router();
  const historyRecorder = new DailySnapshotRecorder(db);

  router.get('/health', (_req, res) => {
    res.json({ ok: true, timestamp: Date.now() });
  });

  router.get('/events', (req, res) => {
    if (!eventBus) {
      res.status(204).end();
      return;
    }
    eventBus.registerClient(req, res);
  });

  router.get('/state', (_req, res) => {
    historyRecorder.maybeRecord();
    res.json({
      items: db.getAllItems(),
      recipes: db.getAllRecipes(),
      lists: db.getAllLists(),
      goals: db.getAllGoals(),
      inventoryPool: db.getInventoryPool(),
      poolBreakdown: db.getPoolBreakdown(),
      activeForgeSlots: db.getActiveForgeSlots(),
      materialAlerts: db.getMaterialAlerts(),
      coopMembers: db.getCoopMembers(),
      wardrobeSets: db.getWardrobeSets(),
      syncedDrills: db.getSyncedDrills(),
      miningProfile: db.getMiningProfile(),
      mayorStatus: db.getMayorStatus(),
      settings: db.getSettings(),
      syncStatus: db.getSyncStatus(),
      profileSyncStatus: profileSync.getRuntimeProfileSyncStatus(),
      history: db.getDailySnapshots(HISTORY_DAYS),
    });
  });

  // --- Lists CRUD ---
  router.post('/lists', (req, res) => {
    const body = parseBody(createListSchema, req, res);
    if (!body) return;
    const { name } = body;
    const lists = db.getAllLists();
    const id = makeId('list');
    const sortOrder = lists.length;
    const createdAt = Date.now();
    db.db
      .prepare(`INSERT INTO goal_lists (id, name, active, sort_order, created_at) VALUES (?, ?, 1, ?, ?)`)
      .run(id, name, sortOrder, createdAt);

    res.status(201).json({ id, name, active: true, sortOrder, createdAt });
  });

  router.patch('/lists/:id', (req, res) => {
    const { id } = req.params;
    const existing = db.db.prepare(`SELECT * FROM goal_lists WHERE id = ?`).get(id);
    if (!existing) {
      res.status(404).json({ error: 'Liste nicht gefunden.' });
      return;
    }

    const body = parseBody(patchListSchema, req, res);
    if (!body) return;

    const name = body.name ?? existing.name;
    const active = body.active !== undefined ? (body.active ? 1 : 0) : existing.active;
    const sortOrder = body.sortOrder ?? existing.sort_order;

    db.db
      .prepare(`UPDATE goal_lists SET name = ?, active = ?, sort_order = ? WHERE id = ?`)
      .run(name, active, sortOrder, id);

    res.json({ id, name, active: Boolean(active), sortOrder, createdAt: existing.created_at });
  });

  router.post('/lists/:id/duplicate', (req, res) => {
    const { id } = req.params;
    const src = db.db.prepare(`SELECT * FROM goal_lists WHERE id = ?`).get(id);
    if (!src) {
      res.status(404).json({ error: 'Liste nicht gefunden.' });
      return;
    }

    const body = parseBody(duplicateListSchema, req, res);
    if (!body) return;

    const newId = makeId('list');
    const newName = body.name ?? `${src.name} (Kopie)`;
    const now = Date.now();

    db.transaction(() => {
      const lists = db.getAllLists();
      db.db
        .prepare(`INSERT INTO goal_lists (id, name, active, sort_order, created_at) VALUES (?, ?, ?, ?, ?)`)
        .run(newId, newName, src.active, lists.length, now);

      const srcGoals = db.db
        .prepare(`SELECT * FROM goal_items WHERE list_id = ? ORDER BY sort_order ASC`)
        .all(id);
      const insertGoal = db.db.prepare(`
        INSERT INTO goal_items (id, list_id, item_id, quantity, upgrade_only, completed, completed_at, sort_order)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?)
      `);
      srcGoals.forEach((g: any, idx: number) => {
        insertGoal.run(makeId('goal'), newId, g.item_id, g.quantity, g.upgrade_only, 0, null, idx);
      });
    });

    res.status(201).json({ id: newId, name: newName });
  });

  router.delete('/lists/:id', (req, res) => {
    const { id } = req.params;
    db.db.prepare(`DELETE FROM goal_lists WHERE id = ?`).run(id);
    res.json({ ok: true });
  });

  // --- Goals & Presets ---
  router.post('/lists/:id/goals', (req, res) => {
    const listId = req.params.id;
    const list = db.db.prepare(`SELECT * FROM goal_lists WHERE id = ?`).get(listId);
    if (!list) {
      res.status(404).json({ error: 'Ziel-Liste nicht gefunden.' });
      return;
    }

    const body = parseBody(addGoalSchema, req, res);
    if (!body) return;

    const itemId = body.itemId;
    const quantity = Math.max(1, body.quantity);
    const upgradeOnly = body.upgradeOnly;
    const targetRarity = normalizePetRarity(body.targetRarity);
    const katFromRarity = normalizePetRarity(body.katFromRarity);

    const countRow = db.db
      .prepare(`SELECT COUNT(*) AS cnt FROM goal_items WHERE list_id = ?`)
      .get(listId) as { cnt: number };
    const id = makeId('goal');

    db.db
      .prepare(
        `INSERT INTO goal_items (id, list_id, item_id, quantity, upgrade_only, target_rarity, kat_from_rarity, completed, completed_at, sort_order)
         VALUES (?, ?, ?, ?, ?, ?, ?, 0, NULL, ?)`
      )
      .run(id, listId, itemId, quantity, upgradeOnly ? 1 : 0, targetRarity, katFromRarity, countRow.cnt);

    res.status(201).json(db.getGoal(id));
  });

  router.post('/lists/:id/presets/drill', (req, res) => {
    const listId = req.params.id;
    const list = db.db.prepare(`SELECT * FROM goal_lists WHERE id = ?`).get(listId);
    if (!list) {
      res.status(404).json({ error: 'Ziel-Liste nicht gefunden.' });
      return;
    }
    const body = parseBody(drillPresetSchema, req, res);
    if (!body) return;
    const specs = buildDrillPresetGoals(body.drillItemId, body.upgradeOnly);

    const created: GoalItem[] = [];
    db.transaction(() => {
      const countRow = db.db.prepare(`SELECT COUNT(*) AS cnt FROM goal_items WHERE list_id = ?`).get(listId) as { cnt: number };
      let order = countRow.cnt;
      for (const spec of specs) {
        const id = makeId('goal');
        db.db
          .prepare(
            `INSERT INTO goal_items (id, list_id, item_id, quantity, upgrade_only, completed, completed_at, sort_order)
             VALUES (?, ?, ?, ?, ?, 0, NULL, ?)`
          )
          .run(id, listId, spec.itemId, spec.quantity, spec.upgradeOnly ? 1 : 0, order++);
        const g = db.getGoal(id);
        if (g) created.push(g);
      }
    });

    res.status(201).json({ goals: created });
  });

  router.post('/lists/:id/presets/divan', (req, res) => {
    const listId = req.params.id;
    const list = db.db.prepare(`SELECT * FROM goal_lists WHERE id = ?`).get(listId);
    if (!list) {
      res.status(404).json({ error: 'Ziel-Liste nicht gefunden.' });
      return;
    }
    const config = parseBody(divanPresetSchema, req, res);
    if (!config) return;
    const specs = buildDivanArmorPresetGoals(config as DivanArmorPresetConfig);
    if (specs.length === 0) {
      res.status(400).json({ error: 'Keine Armor-Teile, Chambers oder Gemstones ausgewählt.' });
      return;
    }

    const created: GoalItem[] = [];
    db.transaction(() => {
      const countRow = db.db.prepare(`SELECT COUNT(*) AS cnt FROM goal_items WHERE list_id = ?`).get(listId) as { cnt: number };
      let order = countRow.cnt;
      for (const spec of specs) {
        const id = makeId('goal');
        db.db
          .prepare(
            `INSERT INTO goal_items (id, list_id, item_id, quantity, upgrade_only, completed, completed_at, sort_order)
             VALUES (?, ?, ?, ?, ?, 0, NULL, ?)`
          )
          .run(id, listId, spec.itemId, spec.quantity, spec.upgradeOnly ? 1 : 0, order++);
        const g = db.getGoal(id);
        if (g) created.push(g);
      }
    });

    res.status(201).json({ goals: created });
  });

  // --- Direct List-Free Goals & Presets ---
  router.post('/goals', (req, res) => {
    const body = parseBody(addGoalSchema, req, res);
    if (!body) return;
    const listId = db.ensureDefaultListId();
    const itemId = body.itemId;
    const quantity = Math.max(1, body.quantity);
    const upgradeOnly = body.upgradeOnly;
    const targetRarity = normalizePetRarity(body.targetRarity);
    const katFromRarity = normalizePetRarity(body.katFromRarity);
    const countRow = db.db.prepare(`SELECT COUNT(*) AS cnt FROM goal_items`).get() as { cnt: number };
    const id = makeId('goal');
    db.db
      .prepare(
        `INSERT INTO goal_items (id, list_id, item_id, quantity, upgrade_only, target_rarity, kat_from_rarity, active, completed, completed_at, sort_order)
         VALUES (?, ?, ?, ?, ?, ?, ?, 1, 0, NULL, ?)`
      )
      .run(id, listId, itemId, quantity, upgradeOnly ? 1 : 0, targetRarity, katFromRarity, countRow.cnt);
    res.status(201).json(db.getGoal(id));
  });

  router.post('/presets/drill', (req, res) => {
    const body = parseBody(drillPresetSchema, req, res);
    if (!body) return;
    const listId = db.ensureDefaultListId();
    const specs = buildDrillPresetGoals(body.drillItemId, body.upgradeOnly);
    const created: GoalItem[] = [];
    db.transaction(() => {
      const countRow = db.db.prepare(`SELECT COUNT(*) AS cnt FROM goal_items`).get() as { cnt: number };
      let order = countRow.cnt;
      for (const spec of specs) {
        const id = makeId('goal');
        db.db
          .prepare(
            `INSERT INTO goal_items (id, list_id, item_id, quantity, upgrade_only, active, completed, completed_at, sort_order)
             VALUES (?, ?, ?, ?, ?, 1, 0, NULL, ?)`
          )
          .run(id, listId, spec.itemId, spec.quantity, spec.upgradeOnly ? 1 : 0, order++);
        const g = db.getGoal(id);
        if (g) created.push(g);
      }
    });
    res.status(201).json({ goals: created });
  });

  router.post('/presets/divan', (req, res) => {
    const config = parseBody(divanPresetSchema, req, res);
    if (!config) return;
    const listId = db.ensureDefaultListId();
    const specs = buildDivanArmorPresetGoals(config as DivanArmorPresetConfig);
    if (specs.length === 0) {
      res.status(400).json({ error: 'Keine Armor-Teile, Chambers oder Gemstones ausgewählt.' });
      return;
    }
    const created: GoalItem[] = [];
    db.transaction(() => {
      const countRow = db.db.prepare(`SELECT COUNT(*) AS cnt FROM goal_items`).get() as { cnt: number };
      let order = countRow.cnt;
      for (const spec of specs) {
        const id = makeId('goal');
        db.db
          .prepare(
            `INSERT INTO goal_items (id, list_id, item_id, quantity, upgrade_only, active, completed, completed_at, sort_order)
             VALUES (?, ?, ?, ?, ?, 1, 0, NULL, ?)`
          )
          .run(id, listId, spec.itemId, spec.quantity, spec.upgradeOnly ? 1 : 0, order++);
        const g = db.getGoal(id);
        if (g) created.push(g);
      }
    });
    res.status(201).json({ goals: created });
  });

  router.patch('/goals/:id', (req, res) => {
    const goal = db.getGoal(req.params.id);
    if (!goal) {
      res.status(404).json({ error: 'Ziel nicht gefunden.' });
      return;
    }
    const body = parseBody(patchGoalSchema, req, res);
    if (!body) return;
    const quantity = body.quantity !== undefined ? Math.max(1, body.quantity) : goal.quantity;
    const upgradeOnly = body.upgradeOnly ?? goal.upgradeOnly;
    const targetRarity = body.targetRarity !== undefined ? normalizePetRarity(body.targetRarity) : (goal.targetRarity ?? null);
    const katFromRarity = body.katFromRarity !== undefined ? normalizePetRarity(body.katFromRarity) : (goal.katFromRarity ?? null);
    const active = body.active ?? (goal.active ?? true);
    const completed = body.completed ?? goal.completed;
    const completedAt = completed ? (goal.completedAt ?? Date.now()) : null;

    db.db
      .prepare(
        `UPDATE goal_items SET quantity = ?, upgrade_only = ?, target_rarity = ?, kat_from_rarity = ?, active = ?, completed = ?, completed_at = ? WHERE id = ?`
      )
      .run(
        quantity,
        upgradeOnly ? 1 : 0,
        targetRarity,
        katFromRarity,
        active ? 1 : 0,
        completed ? 1 : 0,
        completedAt,
        goal.id
      );

    res.json(db.getGoal(goal.id));
  });

  router.delete('/goals/:id', (req, res) => {
    db.db.prepare(`DELETE FROM goal_items WHERE id = ?`).run(req.params.id);
    res.json({ ok: true });
  });

  router.get('/goals/:id/complete-preview', (req, res) => {
    const goal = db.getGoal(req.params.id);
    if (!goal) {
      res.status(404).json({ error: 'Ziel nicht gefunden.' });
      return;
    }
    const preview = calculateGoalCompletionPreview(
      goal,
      db.getAllItems(),
      db.getAllRecipes(),
      db.getInventoryPool()
    );
    res.json(preview);
  });

  router.post('/goals/:id/complete', (req, res) => {
    const goal = db.getGoal(req.params.id);
    if (!goal) {
      res.status(404).json({ error: 'Ziel nicht gefunden.' });
      return;
    }
    if (goal.completed) {
      res.json({ goal, deducted: [] });
      return;
    }

    const preview = calculateGoalCompletionPreview(
      goal,
      db.getAllItems(),
      db.getAllRecipes(),
      db.getInventoryPool()
    );

    const now = Date.now();
    db.transaction(() => {
      const pool = db.getInventoryPool();
      for (const d of preview.deductions) {
        const current = pool[d.itemId] ?? 0;
        const next = Math.max(0, current - d.amount);
        db.setPoolQuantity(d.itemId, next);
      }
      db.db
        .prepare(`UPDATE goal_items SET completed = 1, completed_at = ? WHERE id = ?`)
        .run(now, goal.id);
    });

    res.json({
      goal: db.getGoal(goal.id),
      preview,
    });
  });

  // --- Shared Inventory Pool ---
  router.put('/inventory/:itemId', (req, res) => {
    const { itemId } = req.params;
    const body = parseBody(inventoryUpdateSchema, req, res);
    if (!body) return;
    const saved = db.setPoolQuantity(itemId, body.quantityBase);
    res.json({ itemId, quantityBase: saved });
  });

  router.post('/inventory/reset', (_req, res) => {
    db.db.prepare(`DELETE FROM inventory_pool`).run();
    res.json({ ok: true });
  });

  // --- Live Forge Slots ---
  router.post('/forge/slots/start', (req, res) => {
    const body = parseBody(startForgeSlotSchema, req, res);
    if (!body) return;
    const itemId = body.itemId;
    const quantity = Math.max(1, Math.floor(body.quantity));
    const skipUpgradesFrom = body.skipUpgradesFrom ?? false;

    const recipe = db.getRecipe(itemId);
    if (!recipe || recipe.recipeType !== 'forge') {
      res.status(400).json({ error: 'Dieses Item hat kein Forge-Rezept.' });
      return;
    }

    const settings = db.getSettings();
    const activeSlots = db.getActiveForgeSlots();
    if (activeSlots.length >= settings.unlockedForgeSlots) {
      res.status(409).json({
        error: `Alle ${settings.unlockedForgeSlots} freigeschalteten Forge-Slots sind belegt.`,
      });
      return;
    }

    const usedNumbers = new Set(activeSlots.map((s) => s.slotNumber));
    let freeSlotNumber = 1;
    while (usedNumbers.has(freeSlotNumber) && freeSlotNumber <= settings.unlockedForgeSlots) {
      freeSlotNumber++;
    }

    const itemsById = new Map(db.getAllItems().map((it) => [it.id, it]));
    const recipesById = new Map(db.getAllRecipes().map((r) => [r.itemId, r]));

    // If skipUpgradesFrom wasn't explicitly specified, check if all active uncompleted goals for this item use upgradeOnly
    const matchingGoals = db.getAllGoals().filter((g) => !g.completed && g.itemId === itemId);
    const effectiveSkipUpgrade =
      req.body?.skipUpgradesFrom !== undefined
        ? skipUpgradesFrom
        : matchingGoals.length > 0 && matchingGoals.every((g) => g.upgradeOnly);

    const pool = db.getInventoryPool();
    const ingredients = recipe.ingredients.filter((ing) => {
      if (isCoinItemId(ing.itemId) || ing.qty <= 0) return false;
      if (effectiveSkipUpgrade && recipe.upgradesFrom && ing.itemId === recipe.upgradesFrom) {
        // Deduct the predecessor if the player actually owns it; only skip requiring it when unowned
        const ownedPrev = pool[ing.itemId] ?? 0;
        return ownedPrev + 1e-6 >= ing.qty * quantity;
      }
      return true;
    });

    const deductions = new Map<string, number>();

    for (const ing of ingredients) {
      const ingRec = recipesById.get(ing.itemId);
      const isForged = ingRec?.recipeType === 'forge';
      if (isForged) {
        const reqAmt = ing.qty * quantity;
        const avail = pool[ing.itemId] ?? 0;
        if (avail + 1e-6 < reqAmt) {
          const item = itemsById.get(ing.itemId);
          res.status(400).json({
            error: `Nicht genügend ${item?.name ?? ing.itemId} im Lager (${avail}/${reqAmt}).`,
          });
          return;
        }
        deductions.set(ing.itemId, (deductions.get(ing.itemId) ?? 0) + reqAmt);
      } else {
        const key = resolveRawPoolKey(ing.itemId, itemsById);
        const reqBase = ing.qty * quantity * key.multiplier;
        const avail = pool[key.baseItemId] ?? 0;
        if (avail + 1e-6 < reqBase) {
          const item = itemsById.get(key.baseItemId);
          res.status(400).json({
            error: `Nicht genügend ${item?.name ?? key.baseItemId} im Lager.`,
          });
          return;
        }
        deductions.set(key.baseItemId, (deductions.get(key.baseItemId) ?? 0) + reqBase);
      }
    }

    const now = Date.now();
    const baseDurationSec = recipe.forgeTimeSec * quantity;
    const effectiveDurationSec =
      applyQuickForge(recipe.forgeTimeSec, settings.quickForgeLevel, settings.moltenForgeActive) * quantity;
    const rawElapsedSec = Math.max(0, Math.round(body.elapsedSec ?? 0));
    const clampedElapsedSec = Math.min(rawElapsedSec, effectiveDurationSec);
    const startedAt = now - clampedElapsedSec * 1000;
    const endsAt = startedAt + effectiveDurationSec * 1000;
    const slotId = makeId('slot');

    db.transaction(() => {
      for (const [poolItemId, amt] of deductions.entries()) {
        db.setPoolQuantity(poolItemId, Math.max(0, (pool[poolItemId] ?? 0) - amt));
      }
      db.db
        .prepare(
          `INSERT INTO active_forge_slots (
            id, slot_number, item_id, quantity, started_at, ends_at,
            base_duration_sec, effective_duration_sec, quick_forge_level, notified
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 0)`
        )
        .run(
          slotId,
          freeSlotNumber,
          itemId,
          quantity,
          startedAt,
          endsAt,
          baseDurationSec,
          effectiveDurationSec,
          settings.quickForgeLevel
        );
    });

    const created = db.getActiveForgeSlots().find((s) => s.id === slotId);
    res.status(201).json({ slot: created });
  });

  router.post('/forge/slots/claim-ready', (_req, res) => {
    const now = Date.now();
    const slots = db.getActiveForgeSlots();
    const readySlots = slots.filter((s) => s.endsAt <= now);
    if (readySlots.length === 0) {
      res.json({ claimedCount: 0, claimedItems: [] });
      return;
    }

    const claimedItems: Array<{ itemId: string; quantity: number }> = [];
    db.transaction(() => {
      const pool = db.getInventoryPool();
      for (const slot of readySlots) {
        const next = (pool[slot.itemId] ?? 0) + slot.quantity;
        pool[slot.itemId] = next;
        db.setPoolQuantity(slot.itemId, next);
        db.db.prepare(`DELETE FROM active_forge_slots WHERE id = ?`).run(slot.id);
        claimedItems.push({ itemId: slot.itemId, quantity: slot.quantity });
      }
    });

    res.json({ claimedCount: readySlots.length, claimedItems });
  });

  router.post('/forge/slots/mark-notified', (req, res) => {
    const body = parseBody(markNotifiedSchema, req, res);
    if (!body) return;
    const slotIds = body.slotIds.filter((id) => id.trim().length > 0);
    const count = db.markForgeSlotsNotified(slotIds);
    res.json({ ok: true, count });
  });

  router.post('/forge/slots/:slotId/claim', (req, res) => {
    const slots = db.getActiveForgeSlots();
    const slot = slots.find((s) => s.id === req.params.slotId);
    if (!slot) {
      res.status(404).json({ error: 'Forge-Slot nicht gefunden.' });
      return;
    }

    db.transaction(() => {
      const pool = db.getInventoryPool();
      const next = (pool[slot.itemId] ?? 0) + slot.quantity;
      db.setPoolQuantity(slot.itemId, next);
      db.db.prepare(`DELETE FROM active_forge_slots WHERE id = ?`).run(slot.id);
    });

    res.json({ ok: true, claimedItemId: slot.itemId, quantity: slot.quantity });
  });

  router.post('/forge/slots/:slotId/cancel', (req, res) => {
    const slots = db.getActiveForgeSlots();
    const slot = slots.find((s) => s.id === req.params.slotId);
    if (!slot) {
      res.status(404).json({ error: 'Forge-Slot nicht gefunden.' });
      return;
    }

    const body = parseBody(cancelForgeSlotSchema, req, res);
    if (!body) return;
    const refund = body.refund;
    const itemsById = new Map(db.getAllItems().map((it) => [it.id, it]));
    const recipesById = new Map(db.getAllRecipes().map((r) => [r.itemId, r]));
    const rec = recipesById.get(slot.itemId);

    db.transaction(() => {
      if (refund && rec) {
        const pool = db.getInventoryPool();
        for (const ing of rec.ingredients) {
          if (isCoinItemId(ing.itemId) || ing.qty <= 0) continue;
          const ingRec = recipesById.get(ing.itemId);
          if (ingRec?.recipeType === 'forge') {
            db.setPoolQuantity(ing.itemId, (pool[ing.itemId] ?? 0) + ing.qty * slot.quantity);
          } else {
            const key = resolveRawPoolKey(ing.itemId, itemsById);
            db.setPoolQuantity(key.baseItemId, (pool[key.baseItemId] ?? 0) + ing.qty * slot.quantity * key.multiplier);
          }
        }
      }
      db.db.prepare(`DELETE FROM active_forge_slots WHERE id = ?`).run(slot.id);
    });

    res.json({ ok: true, refunded: refund });
  });

  // --- Wiki Import & Sync ---
  router.post('/wiki/import', async (req, res) => {
    const body = parseBody(wikiImportSchema, req, res);
    if (!body) return;
    const { urlOrTitle, listId = null } = body;
    const quantity = Math.max(1, body.quantity);

    try {
      const result = await importer.importFromUrlOrTitle(urlOrTitle);
      let createdGoal: GoalItem | null = null;

      const targetListId = listId && listId !== 'default' ? listId : db.ensureDefaultListId();
      const list = db.db.prepare(`SELECT * FROM goal_lists WHERE id = ?`).get(targetListId);
      if (list) {
        const countRow = db.db.prepare(`SELECT COUNT(*) AS cnt FROM goal_items WHERE list_id = ?`).get(targetListId) as { cnt: number };
        const goalId = makeId('goal');
        db.db
          .prepare(
            `INSERT INTO goal_items (id, list_id, item_id, quantity, upgrade_only, active, completed, completed_at, sort_order)
             VALUES (?, ?, ?, ?, 0, 1, 0, NULL, ?)`
          )
          .run(goalId, targetListId, result.rootItem.id, quantity, countRow.cnt);
        createdGoal = db.getGoal(goalId);
      }

      res.json({ ...result, createdGoal });
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Wiki-Import fehlgeschlagen.';
      res.status(400).json({ error: message });
    }
  });

  router.post('/wiki/sync', async (_req, res) => {
    const status = await scheduler.runSyncNow();
    eventBus?.emitStateUpdated('wiki-sync');
    res.json(status);
  });

  // --- Mayor Cole Election Check ---
  router.post('/skyblock/mayor-sync', async (_req, res) => {
    if (!mayorSync) {
      res.json(db.getMayorStatus());
      return;
    }
    const status = await mayorSync.refreshNow();
    res.json(status);
  });

  // --- SkyBlock Profile Sync (keyless via EliteSkyBlock public API) ---
  router.get('/skyblock/profiles/:username', async (req, res) => {
    try {
      const result = await profileSync.lookupProfiles(req.params.username);
      res.json(result);
    } catch (err) {
      const status = (err as { status?: number })?.status;
      const httpCode = status === 404 ? 404 : status === 429 ? 429 : 400;
      res.status(httpCode).json({
        error: err instanceof Error ? err.message : 'Profile konnten nicht geladen werden.',
      });
    }
  });

  router.post('/skyblock/sync', async (req, res) => {
    const body = parseBody(skyblockSyncSchema, req, res);
    if (!body) return;
    try {
      const status = await profileSync.syncNow(body);
      res.json(status);
    } catch (err) {
      res.status(500).json({
        lastProfileSyncStatus: 'error',
        lastProfileSyncMessage: err instanceof Error ? err.message : 'SkyBlock-Sync fehlgeschlagen.',
      });
    }
  });

  // --- Manual Recipe Editor ---
  router.put('/recipes/:itemId', (req, res) => {
    const { itemId } = req.params;
    const item = db.getItem(itemId);
    if (!item) {
      res.status(404).json({ error: 'Item nicht gefunden.' });
      return;
    }
    const body = parseBody(updateRecipeSchema, req, res);
    if (!body) return;
    const existing = db.getRecipe(itemId);
    const recipeType = (body.recipeType ?? existing?.recipeType ?? 'forge') as RecipeDefinition['recipeType'];
    const forgeTimeSec = Math.max(0, Math.round(body.forgeTimeSec ?? existing?.forgeTimeSec ?? 0));
    const outputQty = Math.max(1, Math.round(body.outputQty ?? existing?.outputQty ?? 1));
    const upgradesFrom = body.upgradesFrom !== undefined ? (body.upgradesFrom || null) : (existing?.upgradesFrom ?? null);
    const rawIngredients = body.ingredients ?? existing?.ingredients ?? [];

    const ingredients = rawIngredients
      .map((ing) => ({
        itemId: ing.itemId.trim(),
        qty: Number(ing.qty || 0),
      }))
      .filter((ing) => ing.itemId && ing.qty > 0);

    const updated: RecipeDefinition = {
      itemId,
      recipeType,
      forgeTimeSec: recipeType === 'forge' ? forgeTimeSec : 0,
      outputQty,
      upgradesFrom,
      hotmReq: existing?.hotmReq ?? null,
      ingredients,
      source: 'manual',
      isManualOverride: true,
      updatedAt: Date.now(),
    };
    db.upsertRecipe(updated, true);
    res.json(db.getRecipe(itemId));
  });

  router.post('/recipes/:itemId/reset-override', (req, res) => {
    const { itemId } = req.params;
    const existing = db.getRecipe(itemId);
    if (!existing) {
      res.status(404).json({ error: 'Rezept nicht gefunden.' });
      return;
    }
    db.db.prepare(`UPDATE recipes SET is_manual_override = 0 WHERE item_id = ?`).run(itemId);
    res.json(db.getRecipe(itemId));
  });

  // --- Settings ---
  router.patch('/settings', (req, res) => {
    const parsed = parseBody(patchSettingsSchema, req, res);
    if (!parsed) return;

    const patch: Partial<AppSettings> = { ...parsed };
    const mayorStatus = db.getMayorStatus();

    if (patch.moltenForgeManualOverride === null) {
      // Resetting override back to Auto adopts detected Mayor Cole state when known
      if (mayorStatus.checkedAt !== null) {
        patch.moltenForgeActive = mayorStatus.moltenForgeDetected;
      }
    } else if (patch.moltenForgeActive !== undefined && patch.moltenForgeManualOverride === undefined) {
      // Manual toggle by user records override when it differs from auto-detected status
      if (mayorStatus.checkedAt !== null) {
        patch.moltenForgeManualOverride =
          patch.moltenForgeActive === mayorStatus.moltenForgeDetected ? null : patch.moltenForgeActive;
      }
    }

    const prevSettings = db.getSettings();
    const updated = db.saveSettings(patch);
    if (
      updated.quickForgeLevel !== prevSettings.quickForgeLevel ||
      updated.moltenForgeActive !== prevSettings.moltenForgeActive
    ) {
      db.recalculateActiveForgeSlots(updated.quickForgeLevel, updated.moltenForgeActive);
      eventBus?.emitStateUpdated('settings-updated');
    } else if (
      updated.skyblockAutoSync !== prevSettings.skyblockAutoSync ||
      updated.skyblockAdaptiveAutoSync !== prevSettings.skyblockAdaptiveAutoSync
    ) {
      eventBus?.emitStateUpdated('settings-updated');
      if (updated.skyblockAutoSync) {
        void profileSync.checkAndRunAutoSync({ fromFocus: true });
      }
    }
    res.json(updated);
  });

  // --- Material Alerts ---
  router.post('/material-alerts', (req, res) => {
    const body = parseBody(createMaterialAlertSchema, req, res);
    if (!body) return;
    const items = db.getAllItems();
    const recipes = db.getAllRecipes();
    const itemsById = new Map(items.map((i) => [i.id, i]));
    if (!itemsById.has(body.itemId)) {
      res.status(404).json({ error: 'Item nicht gefunden.' });
      return;
    }
    const recipesById = new Map(recipes.map((r) => [r.itemId, r]));
    const currentOwned = getItemOwnedQuantityInUnit(body.itemId, db.getInventoryPool(), itemsById, recipesById);
    const alert = db.createMaterialAlert({
      id: makeId('alert'),
      itemId: body.itemId,
      targetQty: Math.round(body.targetQty * 1000) / 1000,
      mode: body.mode,
      baselineQty: Math.round(currentOwned * 1000) / 1000,
      createdAt: Date.now(),
      notified: false,
    });
    res.status(201).json(alert);
  });

  router.delete('/material-alerts/:id', (req, res) => {
    const ok = db.deleteMaterialAlert(req.params.id);
    if (!ok) {
      res.status(404).json({ error: 'Alarm nicht gefunden.' });
      return;
    }
    res.json({ ok: true });
  });

  router.post('/material-alerts/:id/reset', (req, res) => {
    const existing = db.getMaterialAlerts().find((a) => a.id === req.params.id);
    if (!existing) {
      res.status(404).json({ error: 'Alarm nicht gefunden.' });
      return;
    }
    const itemsById = new Map(db.getAllItems().map((i) => [i.id, i]));
    const recipesById = new Map(db.getAllRecipes().map((r) => [r.itemId, r]));
    const currentOwned = getItemOwnedQuantityInUnit(existing.itemId, db.getInventoryPool(), itemsById, recipesById);
    const updatedAlert = db.resetMaterialAlert(existing.id, Math.round(currentOwned * 1000) / 1000);
    res.json(updatedAlert);
  });

  router.post('/material-alerts/mark-notified', (req, res) => {
    const body = parseBody(markMaterialAlertsNotifiedSchema, req, res);
    if (!body) return;
    const count = db.markMaterialAlertsNotified(body.alertIds);
    res.json({ ok: true, count });
  });

  router.post('/skyblock/check-auto-sync', (_req, res) => {
    void profileSync.checkAndRunAutoSync({ fromFocus: true });
    res.status(202).json({ ok: true });
  });

  // --- Backup Export / Import ---
  router.get('/backup/export', (_req, res) => {
    const payload: BackupPayload = {
      version: 1,
      exportedAt: Date.now(),
      lists: db.getAllLists(),
      goals: db.getAllGoals(),
      inventoryPool: db.getInventoryPool(),
      activeForgeSlots: db.getActiveForgeSlots(),
      settings: db.getSettings(),
      manualRecipes: db.getAllRecipes().filter((r) => r.isManualOverride),
      customItems: db.getAllItems().filter((i) => i.updatedAt > 0),
    };
    res.json(payload);
  });

  router.post('/backup/import', (req, res) => {
    const body = parseBody(backupImportSchema, req, res);
    if (!body) return;

    db.transaction(() => {
      if (Array.isArray(body.customItems)) {
        for (const it of body.customItems as ItemDefinition[]) {
          db.upsertItem(it);
        }
      }
      if (Array.isArray(body.manualRecipes)) {
        for (const r of body.manualRecipes as RecipeDefinition[]) {
          db.upsertRecipe(r, true);
        }
      }

      db.db.prepare(`DELETE FROM goal_items`).run();
      db.db.prepare(`DELETE FROM goal_lists`).run();
      db.db.prepare(`DELETE FROM inventory_pool`).run();
      db.db.prepare(`DELETE FROM active_forge_slots`).run();

      const insList = db.db.prepare(`INSERT INTO goal_lists (id, name, active, sort_order, created_at) VALUES (?, ?, ?, ?, ?)`);
      for (const l of body.lists) {
        insList.run(l.id, l.name, l.active ? 1 : 0, l.sortOrder ?? 0, l.createdAt ?? Date.now());
      }

      const insGoal = db.db.prepare(
        `INSERT INTO goal_items (id, list_id, item_id, quantity, upgrade_only, target_rarity, kat_from_rarity, active, completed, completed_at, sort_order)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      );
      for (const g of body.goals) {
        insGoal.run(
          g.id,
          g.listId,
          g.itemId,
          g.quantity,
          g.upgradeOnly ? 1 : 0,
          g.targetRarity ?? null,
          g.katFromRarity ?? null,
          g.active === false ? 0 : 1,
          g.completed ? 1 : 0,
          g.completedAt ?? null,
          g.sortOrder ?? 0
        );
      }

      for (const [itemId, qty] of Object.entries(body.inventoryPool)) {
        if (typeof qty === 'number' && qty > 0) {
          db.setPoolQuantity(itemId, qty);
        }
      }

      if (Array.isArray(body.activeForgeSlots)) {
        const insSlot = db.db.prepare(
          `INSERT INTO active_forge_slots (
            id, slot_number, item_id, quantity, started_at, ends_at,
            base_duration_sec, effective_duration_sec, quick_forge_level, notified
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
        );
        for (const s of body.activeForgeSlots) {
          insSlot.run(
            s.id,
            s.slotNumber,
            s.itemId,
            s.quantity,
            s.startedAt,
            s.endsAt,
            s.baseDurationSec,
            s.effectiveDurationSec,
            s.quickForgeLevel,
            s.notified ? 1 : 0
          );
        }
      }

      if (body.settings) {
        db.saveSettings(body.settings);
      }
    });

    res.json({ ok: true });
  });

  // --- Cached Wardrobe Icons ---
  router.get('/icons/wardrobe/:skyblockId', async (req, res) => {
    const skyblockId = String(req.params.skyblockId ?? '').trim();
    const baseName = String(req.query?.name ?? skyblockId).trim();
    const rawSlot = String(req.query?.slot ?? 'helmet').toLowerCase();
    const slot: ArmorSlotType =
      rawSlot === 'chestplate' || rawSlot === 'leggings' || rawSlot === 'boots' ? rawSlot : 'helmet';
    const rawRarity = String(req.query?.rarity ?? 'common').toLowerCase();
    const rarity: ItemRarity =
      rawRarity === 'uncommon' ||
      rawRarity === 'rare' ||
      rawRarity === 'epic' ||
      rawRarity === 'legendary' ||
      rawRarity === 'mythic' ||
      rawRarity === 'divine'
        ? rawRarity
        : 'common';

    const trackerItemId = mapSkyBlockIdToTrackerItemId(skyblockId, baseName);
    if (trackerItemId) {
      const catalogItem = db.getItem(trackerItemId);
      if (catalogItem) {
        let cached = iconCache.getCachedIconPath(catalogItem);
        if (!cached) {
          await iconCache.ensureIconCached(catalogItem);
          cached = iconCache.getCachedIconPath(db.getItem(catalogItem.id) ?? catalogItem);
        }
        if (cached) {
          res.setHeader('Content-Type', cached.contentType);
          res.setHeader('Cache-Control', 'public, max-age=604800');
          res.sendFile(cached.filePath);
          return;
        }
      }
    }

    const wardrobeCached = await iconCache.ensureWardrobeIconCached(skyblockId, baseName);
    if (wardrobeCached) {
      res.setHeader('Content-Type', wardrobeCached.contentType);
      res.setHeader('Cache-Control', 'public, max-age=604800');
      res.sendFile(wardrobeCached.filePath);
      return;
    }

    const svg = iconCache.generateArmorFallbackSvg(slot, rarity);
    res.setHeader('Content-Type', 'image/svg+xml');
    res.setHeader('Cache-Control', 'no-store');
    res.send(svg);
  });

  // --- Cached Item Icons ---
  router.get('/icons/:itemId', async (req, res) => {
    const parsedPet = parsePetPoolKey(req.params.itemId);
    const lookupId = parsedPet ? parsedPet.itemId : req.params.itemId;
    const item = db.getItem(lookupId);
    if (!item) {
      res.status(404).end();
      return;
    }

    let cached = iconCache.getCachedIconPath(item);
    if (!cached) {
      await iconCache.ensureIconCached(item);
      cached = iconCache.getCachedIconPath(db.getItem(item.id) ?? item);
    }

    if (cached) {
      res.setHeader('Content-Type', cached.contentType);
      res.setHeader('Cache-Control', 'public, max-age=604800');
      res.sendFile(cached.filePath);
      return;
    }

    const svg = iconCache.generateFallbackSvg(item);
    res.setHeader('Content-Type', 'image/svg+xml');
    res.setHeader('Cache-Control', 'no-store');
    res.send(svg);
  });

  return router;
}
