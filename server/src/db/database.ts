import fs from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  type DailySnapshot,
  applyQuickForge,
  DEFAULT_SETTINGS,
  SEED_ITEMS,
  SEED_RECIPES,
  type ActiveForgeSlot,
  type AppSettings,
  type CoopMemberSnapshot,
  type GoalItem,
  type GoalList,
  type ItemDefinition,
  type MaterialAlert,
  type MaterialAlertMode,
  type MayorStatus,
  type MiningProfileStats,
  type ProfileSyncStatus,
  type RecipeDefinition,
  type SyncedDrill,
  type SyncStatus,
  type WardrobeSet,
} from '@skyblock-tracker/shared';

const require = createRequire(import.meta.url);
const __dirname = path.dirname(fileURLToPath(import.meta.url));
export const SERVER_ROOT = path.resolve(__dirname, '../..');
export const DEFAULT_DATA_DIR = path.join(SERVER_ROOT, 'data');

export interface SqliteStatement {
  run(...params: unknown[]): unknown;
  get(...params: unknown[]): any;
  all(...params: unknown[]): any[];
}

export interface SqliteConnection {
  exec(sql: string): void;
  prepare(sql: string): SqliteStatement;
  close(): void;
}

function openSqlite(dbPath: string): SqliteConnection {
  try {
    const BetterSqlite3 = require('better-sqlite3');
    const db = new BetterSqlite3(dbPath);
    return db as SqliteConnection;
  } catch {
    // Fallback to Node 22 built-in SQLite if native addon cannot load
    const { DatabaseSync } = require('node:sqlite');
    const db = new DatabaseSync(dbPath);
    return db as SqliteConnection;
  }
}

export class TrackerDatabase {
  public readonly db: SqliteConnection;
  public readonly dbPath: string;
  public readonly iconsDir: string;

  constructor(options?: { dbPath?: string; iconsDir?: string; seedStarterList?: boolean }) {
    const dataDir = process.env.DATA_DIR || DEFAULT_DATA_DIR;
    this.dbPath = options?.dbPath || process.env.DB_PATH || path.join(dataDir, 'tracker.db');
    this.iconsDir = options?.iconsDir || process.env.ICONS_DIR || path.join(dataDir, 'icons');

    if (this.dbPath !== ':memory:') {
      fs.mkdirSync(path.dirname(this.dbPath), { recursive: true });
    }
    fs.mkdirSync(this.iconsDir, { recursive: true });

    this.db = openSqlite(this.dbPath);
    this.db.exec('PRAGMA journal_mode = WAL;');
    this.db.exec('PRAGMA foreign_keys = ON;');
    this.initSchema();
    this.seedDefaults(options?.seedStarterList ?? true);
  }

  public transaction<T>(fn: () => T): T {
    this.db.exec('BEGIN IMMEDIATE');
    try {
      const result = fn();
      this.db.exec('COMMIT');
      return result;
    } catch (err) {
      try {
        this.db.exec('ROLLBACK');
      } catch {
        // Ignore rollback error if not in transaction
      }
      throw err;
    }
  }

  public close(): void {
    this.db.close();
  }

  private initSchema(): void {
    this.db.exec(`
      CREATE TABLE IF NOT EXISTS items (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        wiki_title TEXT NOT NULL,
        wiki_url TEXT NOT NULL,
        category TEXT NOT NULL,
        rarity TEXT NOT NULL,
        compression_family TEXT,
        compression_tier TEXT,
        base_units INTEGER NOT NULL DEFAULT 1,
        icon_file TEXT,
        updated_at INTEGER NOT NULL DEFAULT 0
      );

      CREATE TABLE IF NOT EXISTS recipes (
        item_id TEXT PRIMARY KEY REFERENCES items(id) ON DELETE CASCADE,
        recipe_type TEXT NOT NULL,
        forge_time_sec INTEGER NOT NULL DEFAULT 0,
        output_qty INTEGER NOT NULL DEFAULT 1,
        upgrades_from TEXT,
        hotm_req INTEGER,
        ingredients_json TEXT NOT NULL,
        source TEXT NOT NULL DEFAULT 'seed',
        is_manual_override INTEGER NOT NULL DEFAULT 0,
        updated_at INTEGER NOT NULL DEFAULT 0
      );

      CREATE TABLE IF NOT EXISTS goal_lists (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        active INTEGER NOT NULL DEFAULT 1,
        sort_order INTEGER NOT NULL DEFAULT 0,
        created_at INTEGER NOT NULL
      );

      CREATE TABLE IF NOT EXISTS goal_items (
        id TEXT PRIMARY KEY,
        list_id TEXT NOT NULL REFERENCES goal_lists(id) ON DELETE CASCADE,
        item_id TEXT NOT NULL,
        quantity REAL NOT NULL DEFAULT 1,
        upgrade_only INTEGER NOT NULL DEFAULT 0,
        completed INTEGER NOT NULL DEFAULT 0,
        completed_at INTEGER,
        sort_order INTEGER NOT NULL DEFAULT 0
      );

      CREATE TABLE IF NOT EXISTS inventory_pool (
        item_id TEXT PRIMARY KEY,
        quantity_base REAL NOT NULL DEFAULT 0,
        updated_at INTEGER NOT NULL
      );

      CREATE TABLE IF NOT EXISTS active_forge_slots (
        id TEXT PRIMARY KEY,
        slot_number INTEGER NOT NULL UNIQUE,
        item_id TEXT NOT NULL,
        quantity INTEGER NOT NULL DEFAULT 1,
        started_at INTEGER NOT NULL,
        ends_at INTEGER NOT NULL,
        base_duration_sec INTEGER NOT NULL,
        effective_duration_sec INTEGER NOT NULL,
        quick_forge_level INTEGER NOT NULL,
        notified INTEGER NOT NULL DEFAULT 0
      );

      CREATE TABLE IF NOT EXISTS material_alerts (
        id TEXT PRIMARY KEY,
        item_id TEXT NOT NULL,
        target_qty REAL NOT NULL,
        mode TEXT NOT NULL DEFAULT 'total',
        baseline_qty REAL NOT NULL DEFAULT 0,
        created_at INTEGER NOT NULL,
        notified INTEGER NOT NULL DEFAULT 0
      );

      CREATE TABLE IF NOT EXISTS settings (
        key TEXT PRIMARY KEY,
        value_json TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS daily_snapshots (
        day TEXT PRIMARY KEY,
        progress_pct REAL,
        goals_key TEXT NOT NULL DEFAULT '',
        mithril_powder REAL,
        gemstone_powder REAL,
        glacite_powder REAL,
        updated_at INTEGER NOT NULL
      );

      CREATE TABLE IF NOT EXISTS wiki_forge_durations (
        normalized_name TEXT PRIMARY KEY,
        item_name TEXT NOT NULL,
        forge_time_sec INTEGER NOT NULL,
        updated_at INTEGER NOT NULL
      );

      CREATE TABLE IF NOT EXISTS wiki_page_cache (
        title TEXT PRIMARY KEY,
        wikitext TEXT NOT NULL,
        drl_html TEXT,
        fetched_at INTEGER NOT NULL
      );

      CREATE TABLE IF NOT EXISTS farm_targets (
        id TEXT PRIMARY KEY,
        item_id TEXT NOT NULL,
        tier_id TEXT,
        target_quantity REAL NOT NULL,
        target_base REAL NOT NULL,
        mode TEXT NOT NULL DEFAULT 'total',
        baseline_base REAL NOT NULL DEFAULT 0,
        notified INTEGER NOT NULL DEFAULT 0,
        created_at INTEGER NOT NULL
      );
    `);

    const goalCols = this.db.prepare(`PRAGMA table_info(goal_items)`).all() as Array<{ name: string }>;
    if (!goalCols.some((c) => c.name === 'active')) {
      this.db.exec(`ALTER TABLE goal_items ADD COLUMN active INTEGER NOT NULL DEFAULT 1;`);
    }
    if (!goalCols.some((c) => c.name === 'target_rarity')) {
      this.db.exec(`ALTER TABLE goal_items ADD COLUMN target_rarity TEXT;`);
    }
    if (!goalCols.some((c) => c.name === 'kat_from_rarity')) {
      this.db.exec(`ALTER TABLE goal_items ADD COLUMN kat_from_rarity TEXT;`);
    }
  }

  private seedDefaults(seedStarterList: boolean): void {
    this.transaction(() => {
      const insertItem = this.db.prepare(`
        INSERT OR IGNORE INTO items (
          id, name, wiki_title, wiki_url, category, rarity,
          compression_family, compression_tier, base_units, icon_file, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `);

      for (const it of SEED_ITEMS) {
        insertItem.run(
          it.id,
          it.name,
          it.wikiTitle,
          it.wikiUrl,
          it.category,
          it.rarity,
          it.compressionFamily,
          it.compressionTier,
          it.baseUnits,
          it.iconFile,
          it.updatedAt
        );
      }

      const insertRecipe = this.db.prepare(`
        INSERT OR IGNORE INTO recipes (
          item_id, recipe_type, forge_time_sec, output_qty,
          upgrades_from, hotm_req, ingredients_json, source, is_manual_override, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `);

      for (const r of SEED_RECIPES) {
        insertRecipe.run(
          r.itemId,
          r.recipeType,
          r.forgeTimeSec,
          r.outputQty,
          r.upgradesFrom,
          r.hotmReq,
          JSON.stringify(r.ingredients),
          r.source,
          r.isManualOverride ? 1 : 0,
          r.updatedAt
        );
      }

      // Default settings
      const existingSettings = this.db.prepare(`SELECT value_json FROM settings WHERE key = 'app_settings'`).get();
      if (!existingSettings) {
        this.db
          .prepare(`INSERT INTO settings (key, value_json) VALUES ('app_settings', ?)`)
          .run(JSON.stringify(DEFAULT_SETTINGS));
      }

      const existingSync = this.db.prepare(`SELECT value_json FROM settings WHERE key = 'sync_status'`).get();
      if (!existingSync) {
        const initSync: SyncStatus = {
          lastWikiSyncAt: null,
          lastWikiSyncStatus: 'idle',
          lastWikiSyncMessage: 'Noch keine automatische Wiki-Synchronisierung durchgeführt',
        };
        this.db
          .prepare(`INSERT INTO settings (key, value_json) VALUES ('sync_status', ?)`)
          .run(JSON.stringify(initSync));
      }

      // Starter list on very first boot
      if (seedStarterList) {
        const listCount = this.db.prepare(`SELECT COUNT(*) AS cnt FROM goal_lists`).get() as { cnt: number };
        if (listCount.cnt === 0) {
          const now = Date.now();
          const listId = 'list_starter_mining';
          this.db
            .prepare(`INSERT INTO goal_lists (id, name, active, sort_order, created_at) VALUES (?, ?, 1, 0, ?)`)
            .run(listId, 'Mein Mining-Setup', now);
          this.db
            .prepare(
              `INSERT INTO goal_items (id, list_id, item_id, quantity, upgrade_only, completed, completed_at, sort_order)
               VALUES (?, ?, ?, 1, 0, 0, NULL, 0)`
            )
            .run('goal_starter_x655', listId, 'titanium_drill_dr_x655');
        }
      }
    });
  }

  public getAllItems(): ItemDefinition[] {
    const rows = this.db.prepare(`SELECT * FROM items ORDER BY name ASC`).all();
    return rows.map((row) => ({
      id: row.id,
      name: row.name,
      wikiTitle: row.wiki_title,
      wikiUrl: row.wiki_url,
      category: row.category,
      rarity: row.rarity,
      compressionFamily: row.compression_family,
      compressionTier: row.compression_tier,
      baseUnits: row.base_units,
      iconFile: row.icon_file,
      updatedAt: row.updated_at,
    }));
  }

  public getItem(id: string): ItemDefinition | null {
    const row = this.db.prepare(`SELECT * FROM items WHERE id = ?`).get(id);
    if (!row) return null;
    return {
      id: row.id,
      name: row.name,
      wikiTitle: row.wiki_title,
      wikiUrl: row.wiki_url,
      category: row.category,
      rarity: row.rarity,
      compressionFamily: row.compression_family,
      compressionTier: row.compression_tier,
      baseUnits: row.base_units,
      iconFile: row.icon_file,
      updatedAt: row.updated_at,
    };
  }

  public upsertItem(item: ItemDefinition): void {
    this.db
      .prepare(`
        INSERT INTO items (
          id, name, wiki_title, wiki_url, category, rarity,
          compression_family, compression_tier, base_units, icon_file, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        ON CONFLICT(id) DO UPDATE SET
          name = excluded.name,
          wiki_title = excluded.wiki_title,
          wiki_url = excluded.wiki_url,
          category = CASE WHEN items.category = 'other' THEN excluded.category ELSE items.category END,
          rarity = CASE WHEN items.rarity = 'common' AND excluded.rarity != 'common' THEN excluded.rarity ELSE items.rarity END,
          icon_file = COALESCE(excluded.icon_file, items.icon_file),
          updated_at = excluded.updated_at
      `)
      .run(
        item.id,
        item.name,
        item.wikiTitle,
        item.wikiUrl,
        item.category,
        item.rarity,
        item.compressionFamily,
        item.compressionTier,
        item.baseUnits,
        item.iconFile,
        item.updatedAt
      );
  }

  public setItemIconFile(itemId: string, iconFile: string): void {
    this.db.prepare(`UPDATE items SET icon_file = ?, updated_at = ? WHERE id = ?`).run(iconFile, Date.now(), itemId);
  }

  public getAllRecipes(): RecipeDefinition[] {
    const rows = this.db.prepare(`SELECT * FROM recipes`).all();
    return rows.map((row) => ({
      itemId: row.item_id,
      recipeType: row.recipe_type,
      forgeTimeSec: row.forge_time_sec,
      outputQty: row.output_qty,
      upgradesFrom: row.upgrades_from,
      hotmReq: row.hotm_req,
      ingredients: JSON.parse(row.ingredients_json || '[]'),
      source: row.source,
      isManualOverride: Boolean(row.is_manual_override),
      updatedAt: row.updated_at,
    }));
  }

  public getRecipe(itemId: string): RecipeDefinition | null {
    const row = this.db.prepare(`SELECT * FROM recipes WHERE item_id = ?`).get(itemId);
    if (!row) return null;
    return {
      itemId: row.item_id,
      recipeType: row.recipe_type,
      forgeTimeSec: row.forge_time_sec,
      outputQty: row.output_qty,
      upgradesFrom: row.upgrades_from,
      hotmReq: row.hotm_req,
      ingredients: JSON.parse(row.ingredients_json || '[]'),
      source: row.source,
      isManualOverride: Boolean(row.is_manual_override),
      updatedAt: row.updated_at,
    };
  }

  public upsertRecipe(recipe: RecipeDefinition, allowOverwriteManual = false): boolean {
    const existing = this.getRecipe(recipe.itemId);
    if (existing?.isManualOverride && !allowOverwriteManual) {
      return false;
    }
    this.db
      .prepare(`
        INSERT INTO recipes (
          item_id, recipe_type, forge_time_sec, output_qty,
          upgrades_from, hotm_req, ingredients_json, source, is_manual_override, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        ON CONFLICT(item_id) DO UPDATE SET
          recipe_type = excluded.recipe_type,
          forge_time_sec = excluded.forge_time_sec,
          output_qty = excluded.output_qty,
          upgrades_from = excluded.upgrades_from,
          hotm_req = excluded.hotm_req,
          ingredients_json = excluded.ingredients_json,
          source = excluded.source,
          is_manual_override = excluded.is_manual_override,
          updated_at = excluded.updated_at
      `)
      .run(
        recipe.itemId,
        recipe.recipeType,
        recipe.forgeTimeSec,
        recipe.outputQty,
        recipe.upgradesFrom,
        recipe.hotmReq,
        JSON.stringify(recipe.ingredients),
        recipe.source,
        recipe.isManualOverride ? 1 : 0,
        recipe.updatedAt
      );
    return true;
  }

  public getAllLists(): GoalList[] {
    const rows = this.db.prepare(`SELECT * FROM goal_lists ORDER BY sort_order ASC, created_at ASC`).all();
    return rows.map((row) => ({
      id: row.id,
      name: row.name,
      active: Boolean(row.active),
      sortOrder: row.sort_order,
      createdAt: row.created_at,
    }));
  }

  public ensureDefaultListId(): string {
    const first = this.db.prepare(`SELECT id FROM goal_lists ORDER BY sort_order ASC, created_at ASC LIMIT 1`).get() as { id: string } | undefined;
    if (first?.id) return first.id;
    const id = 'list_default';
    this.db
      .prepare(`INSERT INTO goal_lists (id, name, active, sort_order, created_at) VALUES (?, ?, 1, 0, ?)`)
      .run(id, 'Ziele', Date.now());
    return id;
  }

  public getAllGoals(): GoalItem[] {
    const rows = this.db.prepare(`SELECT * FROM goal_items ORDER BY sort_order ASC, id ASC`).all();
    return rows.map((row) => ({
      id: row.id,
      listId: row.list_id,
      itemId: row.item_id,
      quantity: row.quantity,
      upgradeOnly: Boolean(row.upgrade_only),
      targetRarity: row.target_rarity ?? null,
      katFromRarity: row.kat_from_rarity ?? null,
      active: row.active === undefined ? true : Boolean(row.active),
      completed: Boolean(row.completed),
      completedAt: row.completed_at,
      sortOrder: row.sort_order,
    }));
  }

  public getGoal(goalId: string): GoalItem | null {
    const row = this.db.prepare(`SELECT * FROM goal_items WHERE id = ?`).get(goalId);
    if (!row) return null;
    return {
      id: row.id,
      listId: row.list_id,
      itemId: row.item_id,
      quantity: row.quantity,
      upgradeOnly: Boolean(row.upgrade_only),
      targetRarity: row.target_rarity ?? null,
      katFromRarity: row.kat_from_rarity ?? null,
      active: row.active === undefined ? true : Boolean(row.active),
      completed: Boolean(row.completed),
      completedAt: row.completed_at,
      sortOrder: row.sort_order,
    };
  }

  public getInventoryPool(): Record<string, number> {
    const rows = this.db.prepare(`SELECT item_id, quantity_base FROM inventory_pool`).all();
    const pool: Record<string, number> = {};
    for (const row of rows) {
      if (row.quantity_base > 0) {
        pool[row.item_id] = row.quantity_base;
      }
    }
    return pool;
  }

  public setPoolQuantity(itemId: string, quantityBase: number): number {
    const clamped = Math.max(0, Math.round(quantityBase * 1000) / 1000);
    this.db
      .prepare(`
        INSERT INTO inventory_pool (item_id, quantity_base, updated_at)
        VALUES (?, ?, ?)
        ON CONFLICT(item_id) DO UPDATE SET
          quantity_base = excluded.quantity_base,
          updated_at = excluded.updated_at
      `)
      .run(itemId, clamped, Date.now());
    return clamped;
  }

  public getActiveForgeSlots(): ActiveForgeSlot[] {
    const rows = this.db.prepare(`SELECT * FROM active_forge_slots ORDER BY slot_number ASC`).all();
    return rows.map((row) => ({
      id: row.id,
      slotNumber: row.slot_number,
      itemId: row.item_id,
      quantity: row.quantity,
      startedAt: row.started_at,
      endsAt: row.ends_at,
      baseDurationSec: row.base_duration_sec,
      effectiveDurationSec: row.effective_duration_sec,
      quickForgeLevel: row.quick_forge_level,
      notified: Boolean(row.notified),
    }));
  }

  public markForgeSlotsNotified(slotIds: string[]): number {
    if (!Array.isArray(slotIds) || slotIds.length === 0) return 0;
    let updated = 0;
    this.transaction(() => {
      const stmt = this.db.prepare(`UPDATE active_forge_slots SET notified = 1 WHERE id = ?`);
      for (const id of slotIds) {
        if (typeof id === 'string' && id.trim()) {
          stmt.run(id.trim());
          updated++;
        }
      }
    });
    return updated;
  }

  public replaceActiveForgeSlots(slots: ActiveForgeSlot[]): void {
    this.db.prepare(`DELETE FROM active_forge_slots`).run();
    const insert = this.db.prepare(`
      INSERT INTO active_forge_slots (
        id, slot_number, item_id, quantity, started_at, ends_at,
        base_duration_sec, effective_duration_sec, quick_forge_level, notified
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    for (const s of slots) {
      insert.run(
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

  public recalculateActiveForgeSlots(quickForgeLevel: number, moltenForgeActive: boolean): number {
    const slots = this.getActiveForgeSlots();
    if (slots.length === 0) return 0;
    const now = Date.now();
    const update = this.db.prepare(`
      UPDATE active_forge_slots
      SET effective_duration_sec = ?, ends_at = ?, quick_forge_level = ?, notified = ?
      WHERE id = ?
    `);
    let changed = 0;
    this.transaction(() => {
      for (const s of slots) {
        if (s.baseDurationSec <= 0) continue;
        const effectiveDurationSec = applyQuickForge(s.baseDurationSec, quickForgeLevel, moltenForgeActive);
        const endsAt = s.startedAt + effectiveDurationSec * 1000;
        const notified = endsAt > now ? false : s.notified;
        if (
          effectiveDurationSec !== s.effectiveDurationSec ||
          endsAt !== s.endsAt ||
          quickForgeLevel !== s.quickForgeLevel ||
          notified !== s.notified
        ) {
          update.run(effectiveDurationSec, endsAt, quickForgeLevel, notified ? 1 : 0, s.id);
          changed++;
        }
      }
    });
    return changed;
  }

  public getMaterialAlerts(): MaterialAlert[] {
    const rows = this.db.prepare(`SELECT * FROM material_alerts ORDER BY created_at DESC`).all();
    return rows.map((row) => ({
      id: row.id,
      itemId: row.item_id,
      targetQty: Number(row.target_qty),
      mode: row.mode === 'delta' ? 'delta' : 'total',
      baselineQty: Number(row.baseline_qty ?? 0),
      createdAt: Number(row.created_at),
      notified: Boolean(row.notified),
    }));
  }

  public createMaterialAlert(alert: MaterialAlert): MaterialAlert {
    this.db
      .prepare(
        `INSERT INTO material_alerts (id, item_id, target_qty, mode, baseline_qty, created_at, notified)
         VALUES (?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        alert.id,
        alert.itemId,
        alert.targetQty,
        alert.mode as MaterialAlertMode,
        alert.baselineQty,
        alert.createdAt,
        alert.notified ? 1 : 0
      );
    return alert;
  }

  public deleteMaterialAlert(id: string): boolean {
    const res = this.db.prepare(`DELETE FROM material_alerts WHERE id = ?`).run(id) as { changes?: number };
    return (res?.changes ?? 0) > 0;
  }

  public resetMaterialAlert(id: string, baselineQty: number): MaterialAlert | null {
    const res = this.db
      .prepare(`UPDATE material_alerts SET baseline_qty = ?, notified = 0 WHERE id = ?`)
      .run(baselineQty, id) as { changes?: number };
    if ((res?.changes ?? 0) === 0) return null;
    const row = this.db.prepare(`SELECT * FROM material_alerts WHERE id = ?`).get(id);
    if (!row) return null;
    return {
      id: row.id,
      itemId: row.item_id,
      targetQty: Number(row.target_qty),
      mode: row.mode === 'delta' ? 'delta' : 'total',
      baselineQty: Number(row.baseline_qty ?? 0),
      createdAt: Number(row.created_at),
      notified: Boolean(row.notified),
    };
  }

  public markMaterialAlertsNotified(alertIds: string[]): number {
    if (!Array.isArray(alertIds) || alertIds.length === 0) return 0;
    let updated = 0;
    this.transaction(() => {
      const stmt = this.db.prepare(`UPDATE material_alerts SET notified = 1 WHERE id = ?`);
      for (const id of alertIds) {
        if (typeof id === 'string' && id.trim()) {
          stmt.run(id.trim());
          updated++;
        }
      }
    });
    return updated;
  }

  public getSettings(): AppSettings {
    const row = this.db.prepare(`SELECT value_json FROM settings WHERE key = 'app_settings'`).get();
    if (!row) return { ...DEFAULT_SETTINGS };
    const parsed = JSON.parse(row.value_json);
    const merged: AppSettings = { ...DEFAULT_SETTINGS, ...parsed };
    merged.countFinishedPartsTowardRaw = true;
    if (parsed.onboardingCompleted === undefined && Boolean(merged.skyblockProfileId)) {
      merged.onboardingCompleted = true;
    }
    return merged;
  }

  public saveSettings(partial: Partial<AppSettings>): AppSettings {
    const prev = this.getSettings();
    const next = { ...prev, ...partial };
    next.quickForgeLevel = Math.max(0, Math.min(20, Math.round(next.quickForgeLevel)));
    next.unlockedForgeSlots = Math.max(1, Math.min(7, Math.round(next.unlockedForgeSlots)));
    next.notificationSoundPreset =
      next.notificationSoundPreset === 'bell' || next.notificationSoundPreset === 'anvil'
        ? next.notificationSoundPreset
        : 'chime';
    const rawVol = Number(next.notificationSoundVolume);
    next.notificationSoundVolume = Number.isFinite(rawVol)
      ? Math.max(0, Math.min(100, Math.round(rawVol)))
      : DEFAULT_SETTINGS.notificationSoundVolume;
    next.minimizeToTrayOnClose = Boolean(next.minimizeToTrayOnClose);
    next.language = next.language === 'en' ? 'en' : 'de';
    next.skyblockUsername = String(next.skyblockUsername ?? '').trim().slice(0, 32);
    next.skyblockUuid = String(next.skyblockUuid ?? '').trim().slice(0, 64);
    next.skyblockProfileId = String(next.skyblockProfileId ?? '').trim().slice(0, 64);
    next.skyblockProfileName = String(next.skyblockProfileName ?? '').trim().slice(0, 64);
    next.skyblockProfileGameMode = String(next.skyblockProfileGameMode ?? '').trim().slice(0, 32);
    next.skyblockSyncMode = next.skyblockSyncMode === 'max' ? 'max' : 'replace';
    next.skyblockAutoSync = Boolean(next.skyblockAutoSync);
    next.countFinishedPartsTowardRaw = true;
    next.onboardingCompleted = Boolean(next.onboardingCompleted);
    next.moltenForgeManualOverride =
      partial.moltenForgeManualOverride !== undefined
        ? partial.moltenForgeManualOverride === null
          ? null
          : Boolean(partial.moltenForgeManualOverride)
        : prev.moltenForgeManualOverride ?? null;
    this.db
      .prepare(`INSERT INTO settings (key, value_json) VALUES ('app_settings', ?) ON CONFLICT(key) DO UPDATE SET value_json = excluded.value_json`)
      .run(JSON.stringify(next));
    if (!next.skyblockProfileId) {
      this.saveCoopMembers([]);
      this.saveWardrobeSets([]);
      this.savePoolBreakdown({});
      this.saveSyncedDrills([]);
      this.saveMiningProfile(null);
    }
    return next;
  }

  public getPoolBreakdown(): Record<string, Record<string, number>> {
    const row = this.db.prepare(`SELECT value_json FROM settings WHERE key = 'pool_breakdown_snapshot'`).get();
    if (!row) return {};
    try {
      const parsed = JSON.parse(row.value_json);
      return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : {};
    } catch {
      return {};
    }
  }

  public savePoolBreakdown(breakdown: Record<string, Record<string, number>>): void {
    this.db
      .prepare(`INSERT INTO settings (key, value_json) VALUES ('pool_breakdown_snapshot', ?) ON CONFLICT(key) DO UPDATE SET value_json = excluded.value_json`)
      .run(JSON.stringify(breakdown));
  }

  public getWardrobeSets(): WardrobeSet[] {
    const row = this.db.prepare(`SELECT value_json FROM settings WHERE key = 'wardrobe_snapshot'`).get();
    if (!row) return [];
    try {
      const parsed = JSON.parse(row.value_json);
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  }

  public saveWardrobeSets(sets: WardrobeSet[]): void {
    this.db
      .prepare(`INSERT INTO settings (key, value_json) VALUES ('wardrobe_snapshot', ?) ON CONFLICT(key) DO UPDATE SET value_json = excluded.value_json`)
      .run(JSON.stringify(sets));
  }

  public getSyncedDrills(): SyncedDrill[] {
    const row = this.db.prepare(`SELECT value_json FROM settings WHERE key = 'synced_drills_snapshot'`).get();
    if (!row) return [];
    try {
      const parsed = JSON.parse(row.value_json);
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  }

  public saveSyncedDrills(drills: SyncedDrill[]): void {
    this.db
      .prepare(`INSERT INTO settings (key, value_json) VALUES ('synced_drills_snapshot', ?) ON CONFLICT(key) DO UPDATE SET value_json = excluded.value_json`)
      .run(JSON.stringify(drills));
  }

  public getMiningProfile(): MiningProfileStats | null {
    const row = this.db.prepare(`SELECT value_json FROM settings WHERE key = 'mining_profile_snapshot'`).get();
    if (!row) return null;
    try {
      const parsed = JSON.parse(row.value_json);
      return parsed && typeof parsed === 'object' ? (parsed as MiningProfileStats) : null;
    } catch {
      return null;
    }
  }

  public saveMiningProfile(profile: MiningProfileStats | null): void {
    this.db
      .prepare(`INSERT INTO settings (key, value_json) VALUES ('mining_profile_snapshot', ?) ON CONFLICT(key) DO UPDATE SET value_json = excluded.value_json`)
      .run(JSON.stringify(profile));
  }

  public getMayorStatus(): MayorStatus {
    const row = this.db.prepare(`SELECT value_json FROM settings WHERE key = 'mayor_status'`).get();
    if (!row) {
      return {
        mayorName: null,
        ministerName: null,
        moltenForgeDetected: false,
        source: 'none',
        checkedAt: null,
      };
    }
    try {
      const parsed = JSON.parse(row.value_json);
      return {
        mayorName: parsed?.mayorName ?? null,
        ministerName: parsed?.ministerName ?? null,
        moltenForgeDetected: Boolean(parsed?.moltenForgeDetected),
        source: parsed?.source ?? 'none',
        checkedAt: typeof parsed?.checkedAt === 'number' ? parsed.checkedAt : null,
      };
    } catch {
      return {
        mayorName: null,
        ministerName: null,
        moltenForgeDetected: false,
        source: 'none',
        checkedAt: null,
      };
    }
  }

  public saveMayorStatus(status: MayorStatus): void {
    this.db
      .prepare(`INSERT INTO settings (key, value_json) VALUES ('mayor_status', ?) ON CONFLICT(key) DO UPDATE SET value_json = excluded.value_json`)
      .run(JSON.stringify(status));
  }

  public getCoopMembers(): CoopMemberSnapshot[] {
    const row = this.db.prepare(`SELECT value_json FROM settings WHERE key = 'coop_members_snapshot'`).get();
    if (!row) return [];
    try {
      const parsed = JSON.parse(row.value_json);
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  }

  public saveCoopMembers(members: CoopMemberSnapshot[]): void {
    this.db
      .prepare(`INSERT INTO settings (key, value_json) VALUES ('coop_members_snapshot', ?) ON CONFLICT(key) DO UPDATE SET value_json = excluded.value_json`)
      .run(JSON.stringify(members));
  }

  public getProfileSyncStatus(): ProfileSyncStatus {
    const row = this.db.prepare(`SELECT value_json FROM settings WHERE key = 'profile_sync_status'`).get();
    if (!row) {
      return {
        lastProfileSyncAt: null,
        lastProfileSyncStatus: 'idle',
        lastProfileSyncMessage: null,
        inventoryApiEnabled: null,
        syncedItemsCount: 0,
        syncedForgeSlotsCount: 0,
        syncedQuickForgeLevel: null,
      };
    }
    return JSON.parse(row.value_json);
  }

  public saveProfileSyncStatus(status: ProfileSyncStatus): void {
    this.db
      .prepare(`INSERT INTO settings (key, value_json) VALUES ('profile_sync_status', ?) ON CONFLICT(key) DO UPDATE SET value_json = excluded.value_json`)
      .run(JSON.stringify(status));
  }

  public getSyncStatus(): SyncStatus {
    const row = this.db.prepare(`SELECT value_json FROM settings WHERE key = 'sync_status'`).get();
    if (!row) {
      return { lastWikiSyncAt: null, lastWikiSyncStatus: 'idle', lastWikiSyncMessage: null };
    }
    return JSON.parse(row.value_json);
  }

  public saveSyncStatus(status: SyncStatus): void {
    this.db
      .prepare(`INSERT INTO settings (key, value_json) VALUES ('sync_status', ?) ON CONFLICT(key) DO UPDATE SET value_json = excluded.value_json`)
      .run(JSON.stringify(status));
  }

  public upsertDailySnapshot(s: DailySnapshot): void {
    this.db
      .prepare(
        `INSERT INTO daily_snapshots (day, progress_pct, goals_key, mithril_powder, gemstone_powder, glacite_powder, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?)
         ON CONFLICT(day) DO UPDATE SET progress_pct = excluded.progress_pct, goals_key = excluded.goals_key,
           mithril_powder = excluded.mithril_powder, gemstone_powder = excluded.gemstone_powder,
           glacite_powder = excluded.glacite_powder, updated_at = excluded.updated_at`
      )
      .run(s.day, s.progressPct, s.goalsKey, s.mithrilPowder, s.gemstonePowder, s.glacitePowder, s.updatedAt);
    // Keep the table tiny: only what the UI can show.
    this.db.prepare(`DELETE FROM daily_snapshots WHERE day NOT IN (SELECT day FROM daily_snapshots ORDER BY day DESC LIMIT 60)`).run();
  }

  /** Most recent `days` rows, oldest first. */
  public getDailySnapshots(days: number): DailySnapshot[] {
    const rows = this.db.prepare(`SELECT * FROM daily_snapshots ORDER BY day DESC LIMIT ?`).all(days);
    return rows.reverse().map((r) => ({
      day: r.day,
      progressPct: r.progress_pct,
      goalsKey: r.goals_key,
      mithrilPowder: r.mithril_powder,
      gemstonePowder: r.gemstone_powder,
      glacitePowder: r.glacite_powder,
      updatedAt: r.updated_at,
    }));
  }

  public getForgeDurationsMap(): Map<string, { itemName: string; forgeTimeSec: number; updatedAt: number }> {
    const rows = this.db.prepare(`SELECT * FROM wiki_forge_durations`).all();
    const map = new Map<string, { itemName: string; forgeTimeSec: number; updatedAt: number }>();
    for (const r of rows) {
      map.set(r.normalized_name, {
        itemName: r.item_name,
        forgeTimeSec: r.forge_time_sec,
        updatedAt: r.updated_at,
      });
    }
    return map;
  }

  public saveForgeDurations(entries: Array<{ normalizedName: string; itemName: string; forgeTimeSec: number }>): void {
    const now = Date.now();
    this.transaction(() => {
      const stmt = this.db.prepare(`
        INSERT INTO wiki_forge_durations (normalized_name, item_name, forge_time_sec, updated_at)
        VALUES (?, ?, ?, ?)
        ON CONFLICT(normalized_name) DO UPDATE SET
          item_name = excluded.item_name,
          forge_time_sec = excluded.forge_time_sec,
          updated_at = excluded.updated_at
      `);
      for (const e of entries) {
        stmt.run(e.normalizedName, e.itemName, e.forgeTimeSec, now);
      }
    });
  }
}
