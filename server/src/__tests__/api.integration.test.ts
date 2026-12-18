import { EventEmitter } from 'node:events';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { Readable } from 'node:stream';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { BackupPayload, TrackerStatePayload } from '@skyblock-tracker/shared';
import { createApp } from '../index.js';
import { isMinecraftProcessMatch } from '../skyblock/minecraftProcessDetector.js';
import { MayorSyncService } from '../skyblock/mayorSyncService.js';
import { ProfileSyncService } from '../skyblock/profileSyncService.js';
import { IconCache } from '../wiki/iconCache.js';

describe('API & SQLite integration', () => {
  let tmpDir: string;
  let app: ReturnType<typeof createApp>['app'];
  let dbClose: () => void;
  let dbSaveCoop: (members: TrackerStatePayload['coopMembers']) => void;
  let dbInstance: ReturnType<typeof createApp>['db'];

  beforeAll(() => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'sb-tracker-test-'));
    const created = createApp({
      dbPath: path.join(tmpDir, 'test.db'),
      iconsDir: path.join(tmpDir, 'icons'),
      seedStarterList: false,
    });
    app = created.app;
    dbClose = () => created.db.close();
    dbSaveCoop = (members) => created.db.saveCoopMembers(members);
    dbInstance = created.db;
  });

  afterAll(() => {
    dbClose();
    fs.rmSync(tmpDir, { recursive: true, force: true });
  });

  async function apiJson<T>(urlPath: string, init?: RequestInit): Promise<{ status: number; data: T }> {
    return new Promise((resolve, reject) => {
      const bodyText = typeof init?.body === 'string' ? init.body : '';
      const bodyBuf = bodyText ? Buffer.from(bodyText, 'utf8') : null;
      const req: any = Readable.from(bodyBuf ? [bodyBuf] : []);
      req.method = init?.method ?? 'GET';
      req.url = urlPath;
      req.originalUrl = urlPath;
      req.headers = {
        'content-type': 'application/json',
        ...(bodyBuf ? { 'content-length': String(bodyBuf.length) } : {}),
        ...(init?.headers ?? {}),
      };
      req.socket = { remoteAddress: '127.0.0.1' };
      req.connection = req.socket;

      const resHeaders: Record<string, string | string[]> = {};
      const chunks: Buffer[] = [];

      const res: any = new EventEmitter();
      res.statusCode = 200;
      res.setHeader = (k: string, v: string | string[]) => {
        resHeaders[k.toLowerCase()] = v;
      };
      res.getHeader = (k: string) => resHeaders[k.toLowerCase()];
      res.removeHeader = (k: string) => {
        delete resHeaders[k.toLowerCase()];
      };
      res.writeHead = (code: number, headers?: Record<string, string>) => {
        res.statusCode = code;
        if (headers) {
          for (const [k, v] of Object.entries(headers)) res.setHeader(k, v);
        }
        return res;
      };
      res.write = (chunk: Buffer | string) => {
        chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
        return true;
      };
      res.end = (chunk?: Buffer | string) => {
        if (chunk) chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
        const raw = Buffer.concat(chunks).toString('utf8');
        try {
          resolve({ status: res.statusCode, data: raw ? (JSON.parse(raw) as T) : ({} as T) });
        } catch (err) {
          reject(err);
        }
      };

      (app as any).handle(req, res, (err: unknown) => {
        if (err) reject(err);
      });
    });
  }

  it('supports list CRUD, drill presets, shared pool updates, forge start/claim, goal complete & backup roundtrip', async () => {
    // 1. Create list
    const listRes = await apiJson<{ id: string; name: string }>('/api/lists', {
      method: 'POST',
      body: JSON.stringify({ name: 'Testliste' }),
    });
    expect(listRes.status).toBe(201);
    const listId = listRes.data.id;

    // 2. Add Drill Preset (DR-X355)
    const presetRes = await apiJson<{ goals: Array<{ id: string }> }>(`/api/lists/${listId}/presets/drill`, {
      method: 'POST',
      body: JSON.stringify({ drillItemId: 'titanium_drill_dr_x355', upgradeOnly: false }),
    });
    expect(presetRes.status).toBe(201);
    const goalId = presetRes.data.goals[0].id;

    // 3. Put 3,000 Titanium in shared pool & start forging 1 Refined Titanium (needs 16 Ench = 2,560 base)
    await apiJson('/api/inventory/titanium', {
      method: 'PUT',
      body: JSON.stringify({ quantityBase: 3000 }),
    });

    const startRes = await apiJson<{ slot: { id: string; slotNumber: number } }>('/api/forge/slots/start', {
      method: 'POST',
      body: JSON.stringify({ itemId: 'refined_titanium', quantity: 1 }),
    });
    expect(startRes.status).toBe(201);

    const stateAfterStart = await apiJson<TrackerStatePayload>('/api/state');
    expect(stateAfterStart.data.inventoryPool['titanium']).toBe(440); // 3000 - 2560
    expect(stateAfterStart.data.activeForgeSlots.length).toBe(1);

    // 4. Claim slot -> Refined Titanium added to pool
    const claimRes = await apiJson('/api/forge/slots/' + startRes.data.slot.id + '/claim', { method: 'POST' });
    expect(claimRes.status).toBe(200);

    const stateAfterClaim = await apiJson<TrackerStatePayload>('/api/state');
    expect(stateAfterClaim.data.inventoryPool['refined_titanium']).toBe(1);
    expect(stateAfterClaim.data.activeForgeSlots.length).toBe(0);

    // 5. Complete goal -> deducts 1 Refined Titanium from pool and marks goal completed
    const completeRes = await apiJson<{ goal: { completed: boolean } }>(`/api/goals/${goalId}/complete`, {
      method: 'POST',
    });
    expect(completeRes.status).toBe(200);
    expect(completeRes.data.goal.completed).toBe(true);

    const stateAfterComplete = await apiJson<TrackerStatePayload>('/api/state');
    expect(stateAfterComplete.data.inventoryPool['refined_titanium'] ?? 0).toBe(0);

    // 6. Export and re-import JSON backup
    const backup = await apiJson<BackupPayload>('/api/backup/export');
    expect(backup.status).toBe(200);
    expect(backup.data.lists.some((l) => l.id === listId)).toBe(true);

    await apiJson('/api/inventory/titanium', { method: 'PUT', body: JSON.stringify({ quantityBase: 99999 }) });
    const importRes = await apiJson('/api/backup/import', {
      method: 'POST',
      body: JSON.stringify(backup.data),
    });
    expect(importRes.status).toBe(200);

    const restoredState = await apiJson<TrackerStatePayload>('/api/state');
    expect(restoredState.data.inventoryPool['titanium'] ?? 0).toBe(0);
    expect(restoredState.data.lists.some((l) => l.id === listId)).toBe(true);

    // 7. Molten Forge + 7 Forge Slots setting + batch claim-ready endpoint
    const patchSettings = await apiJson<{ moltenForgeActive: boolean; unlockedForgeSlots: number }>('/api/settings', {
      method: 'PATCH',
      body: JSON.stringify({ moltenForgeActive: true, quickForgeLevel: 20, unlockedForgeSlots: 7 }),
    });
    expect(patchSettings.status).toBe(200);
    expect(patchSettings.data.moltenForgeActive).toBe(true);
    expect(patchSettings.data.unlockedForgeSlots).toBe(7);

    // Verify slots 1..7 can all be occupied simultaneously
    await apiJson('/api/inventory/glacite_jewel', { method: 'PUT', body: JSON.stringify({ quantityBase: 21 }) });
    for (let s = 1; s <= 7; s++) {
      const startHandle = await apiJson<{ slot: { id: string; slotNumber: number; effectiveDurationSec: number } }>(
        '/api/forge/slots/start',
        { method: 'POST', body: JSON.stringify({ itemId: 'bejeweled_handle', quantity: 1 }) }
      );
      expect(startHandle.status).toBe(201);
      expect(startHandle.data.slot.slotNumber).toBe(s);
      expect(startHandle.data.slot.effectiveDurationSec).toBe(16);
    }

    // Disabling Molten Forge retroactively recalculates active Forge slots (30s * 0.70 = 21s)
    await apiJson('/api/settings', { method: 'PATCH', body: JSON.stringify({ moltenForgeActive: false }) });
    const recalcState = await apiJson<{ activeForgeSlots: Array<{ effectiveDurationSec: number }> }>('/api/state');
    expect(recalcState.data.activeForgeSlots[0].effectiveDurationSec).toBe(21);
    await apiJson('/api/settings', { method: 'PATCH', body: JSON.stringify({ moltenForgeActive: true }) });

    // 8th slot fails with 409
    await apiJson('/api/inventory/glacite_jewel', { method: 'PUT', body: JSON.stringify({ quantityBase: 3 }) });
    const slot8 = await apiJson('/api/forge/slots/start', {
      method: 'POST',
      body: JSON.stringify({ itemId: 'bejeweled_handle', quantity: 1 }),
    });
    expect(slot8.status).toBe(409);

    // Not ready yet -> claim-ready claims 0
    const claimNone = await apiJson<{ claimedCount: number }>('/api/forge/slots/claim-ready', { method: 'POST' });
    expect(claimNone.status).toBe(200);
    expect(claimNone.data.claimedCount).toBe(0);

    // 8. Direct list-free goal creation, pause toggle, and elapsedSec Forge start
    const directGoal = await apiJson<{ id: string; active: boolean }>('/api/goals', {
      method: 'POST',
      body: JSON.stringify({ itemId: 'refined_titanium', quantity: 1 }),
    });
    expect(directGoal.status).toBe(201);
    expect(directGoal.data.active).toBe(true);

    const pausedGoal = await apiJson<{ id: string; active: boolean }>(`/api/goals/${directGoal.data.id}`, {
      method: 'PATCH',
      body: JSON.stringify({ active: false }),
    });
    expect(pausedGoal.status).toBe(200);
    expect(pausedGoal.data.active).toBe(false);

    // Cancel all slots and test elapsedSec
    const curState = await apiJson<TrackerStatePayload>('/api/state');
    for (const s of curState.data.activeForgeSlots) {
      await apiJson(`/api/forge/slots/${s.id}/cancel`, { method: 'POST', body: JSON.stringify({ refund: false }) });
    }

    await apiJson('/api/inventory/coal', { method: 'PUT', body: JSON.stringify({ quantityBase: 51200 }) });
    const startedWithElapsed = await apiJson<{ slot: { startedAt: number; endsAt: number; effectiveDurationSec: number } }>(
      '/api/forge/slots/start',
      { method: 'POST', body: JSON.stringify({ itemId: 'fuel_canister', quantity: 1, elapsedSec: 3600 }) }
    );
    expect(startedWithElapsed.status).toBe(201);
    const { startedAt, endsAt, effectiveDurationSec } = startedWithElapsed.data.slot;
    expect(endsAt - startedAt).toBe(effectiveDurationSec * 1000);
    expect(Date.now() - startedAt).toBeGreaterThanOrEqual(3590 * 1000);

    // 9. Verify new desktop & sound settings (minimizeToTrayOnClose, language, notificationSoundPreset, notificationSoundVolume)
    const desktopSettingsPatch = await apiJson<{
      minimizeToTrayOnClose: boolean;
      language: string;
      notificationSoundPreset: string;
      notificationSoundVolume: number;
    }>('/api/settings', {
      method: 'PATCH',
      body: JSON.stringify({
        minimizeToTrayOnClose: false,
        language: 'en',
        notificationSoundPreset: 'bell',
        notificationSoundVolume: 45,
      }),
    });
    expect(desktopSettingsPatch.status).toBe(200);
    expect(desktopSettingsPatch.data.minimizeToTrayOnClose).toBe(false);
    expect(desktopSettingsPatch.data.language).toBe('en');
    expect(desktopSettingsPatch.data.notificationSoundPreset).toBe('bell');
    expect(desktopSettingsPatch.data.notificationSoundVolume).toBe(45);

    // 10. Persist notified flag on active forge slot across GET /api/state
    const stateBeforeNotify = await apiJson<TrackerStatePayload>('/api/state');
    const slotIds = stateBeforeNotify.data.activeForgeSlots.map((s) => s.id);
    expect(slotIds.length).toBeGreaterThan(0);

    const markRes = await apiJson<{ ok: boolean; count: number }>('/api/forge/slots/mark-notified', {
      method: 'POST',
      body: JSON.stringify({ slotIds }),
    });
    expect(markRes.status).toBe(200);
    expect(markRes.data.count).toBe(slotIds.length);

    const stateAfterLang = await apiJson<TrackerStatePayload>('/api/state');
    expect(stateAfterLang.data.settings.minimizeToTrayOnClose).toBe(false);
    expect(stateAfterLang.data.settings.language).toBe('en');
    expect(stateAfterLang.data.settings.notificationSoundPreset).toBe('bell');
    expect(stateAfterLang.data.settings.notificationSoundVolume).toBe(45);
    expect(stateAfterLang.data.activeForgeSlots.every((s) => s.notified)).toBe(true);
  });

  it('resolves candidate Wiki icon filenames for Armor of Divan and all Gemstone tiers', async () => {
    const state = await apiJson<TrackerStatePayload>('/api/state');
    const itemsById = new Map(state.data.items.map((it) => [it.id, it]));

    const expectedDivan: Array<[string, string]> = [
      ['helmet_of_divan', 'File:Helmet_of_Divan.png'],
      ['chestplate_of_divan', 'File:Chestplate_of_Divan.png'],
      ['leggings_of_divan', 'File:Leggings_of_Divan.png'],
      ['boots_of_divan', 'File:Boots_of_Divan.png'],
      ['gemstone_chamber', 'File:Gemstone_Chamber.png'],
      ['divan_fragment', 'File:Divan_Fragment.gif'],
    ];
    for (const [id, expectedFile] of expectedDivan) {
      const item = itemsById.get(id);
      expect(item).toBeDefined();
      expect(IconCache.getCandidateFileNames(item!)).toContain(expectedFile);
    }

    const gemTiers = ['rough', 'flawed', 'fine', 'flawless', 'perfect'];
    for (const tier of gemTiers) {
      for (const gem of ['jade', 'amber', 'topaz', 'ruby', 'sapphire', 'amethyst']) {
        const id = `${tier}_${gem}_gemstone`;
        const item = itemsById.get(id);
        expect(item).toBeDefined();
        const capTier = tier.charAt(0).toUpperCase() + tier.slice(1);
        const capGem = gem.charAt(0).toUpperCase() + gem.slice(1);
        expect(IconCache.getCandidateFileNames(item!)).toContain(`File:${capTier}_${capGem}_Gemstone.png`);
      }
    }
  });

  it('persists Pet Goals with targetRarity & katFromRarity', async () => {
    const petGoal = await apiJson<{ id: string; itemId: string; targetRarity: string; katFromRarity: string }>(
      '/api/goals',
      {
        method: 'POST',
        body: JSON.stringify({
          itemId: 'scatha_pet',
          quantity: 1,
          targetRarity: 'legendary',
          katFromRarity: 'rare',
        }),
      }
    );
    expect(petGoal.status).toBe(201);
    expect(petGoal.data.targetRarity).toBe('legendary');
    expect(petGoal.data.katFromRarity).toBe('rare');
  });

  it('exposes Co-op members in GET /api/state and clears them when profile is unlinked', async () => {
    await apiJson('/api/settings', {
      method: 'PATCH',
      body: JSON.stringify({
        skyblockUsername: 'PlayerOne',
        skyblockUuid: 'uuid1',
        skyblockProfileId: 'prof1',
        skyblockProfileName: 'Banana',
      }),
    });

    dbSaveCoop([
      {
        uuid: 'uuid2',
        username: 'CoopMate',
        inventoryApiEnabled: false,
        quickForgeLevel: 18,
        activeForgeSlots: [],
        pets: [{ itemId: 'scatha_pet', rarity: 'legendary', level: 100 }],
        inventoryPool: {},
        syncedAt: Date.now(),
      },
    ]);

    const stateWithCoop = await apiJson<TrackerStatePayload>('/api/state');
    expect(stateWithCoop.data.coopMembers).toHaveLength(1);
    expect(stateWithCoop.data.coopMembers[0].username).toBe('CoopMate');
    expect(stateWithCoop.data.coopMembers[0].quickForgeLevel).toBe(18);

    // Unlink profile -> Co-op members cleared automatically
    await apiJson('/api/settings', {
      method: 'PATCH',
      body: JSON.stringify({
        skyblockUuid: '',
        skyblockProfileId: '',
        skyblockProfileName: '',
      }),
    });

    const stateAfterUnlink = await apiJson<TrackerStatePayload>('/api/state');
    expect(stateAfterUnlink.data.coopMembers).toEqual([]);
  });

  it('keeps Co-op sync fast and resilient via Promise.allSettled when one member request fails', async () => {
    const fakeClient: any = {
      async lookupProfiles() {
        return { uuid: 'uuid_self', username: 'SelfPlayer', profiles: [] };
      },
      async fetchCoopMembers() {
        return [
          { uuid: 'uuid_ok', username: 'WorkingMate' },
          { uuid: 'uuid_fail', username: 'TimeoutMate' },
        ];
      },
      async fetchProfileData(uuid: string) {
        if (uuid === 'uuid_fail') {
          throw new Error('Request timed out');
        }
        return {
          profileId: 'prof_coop',
          profileName: 'Pear',
          gameMode: 'ironman',
          inventoryApiEnabled: true,
          sackCounts: { TITANIUM_ORE: 320 },
          containerItems: [],
          pets: [{ type: 'SCATHA', tier: 'EPIC', level: 100 }],
          miningStats: { nodes: { quick_forge: 15 }, nodeToggles: { quick_forge: true } },
          forgeProcesses: [],
        };
      },
    };

    const syncSvc = new ProfileSyncService(dbInstance, fakeClient);
    const status = await syncSvc.syncNow({
      uuid: 'uuid_self',
      username: 'SelfPlayer',
      profileId: 'prof_coop',
      profileName: 'Pear',
      syncMode: 'replace',
    });

    expect(status.lastProfileSyncStatus).toBe('ok');
    const coop = dbInstance.getCoopMembers();
    expect(coop).toHaveLength(2);
    expect(coop[0].username).toBe('WorkingMate');
    expect(coop[0].quickForgeLevel).toBe(15);
    expect(coop[0].pets).toEqual([{ itemId: 'scatha_pet', rarity: 'epic', level: 100 }]);
    expect(coop[1].username).toBe('TimeoutMate');
    expect(coop[1].inventoryApiEnabled).toBe(false);

    // Clean up linked profile state at end of test
    dbInstance.saveSettings({ skyblockUuid: '', skyblockProfileId: '', skyblockProfileName: '' });
  });

  it('queues and executes newly switched profile sync when another sync is already in-flight', async () => {
    const syncedProfiles: string[] = [];
    let releaseFirst!: () => void;
    const firstBlocked = new Promise<void>((resolve) => {
      releaseFirst = resolve;
    });

    const slowSwitchClient: any = {
      async lookupProfiles() {
        return { uuid: 'uuid_a', username: 'PlayerA', profiles: [] };
      },
      async fetchCoopMembers() {
        return [];
      },
      async fetchProfileData(_uuid: string, profileId: string) {
        if (profileId === 'prof_old') {
          await firstBlocked;
        }
        syncedProfiles.push(profileId);
        return {
          profileId,
          profileName: profileId === 'prof_new' ? 'Pear' : 'Apple',
          gameMode: null,
          inventoryApiEnabled: true,
          sackCounts: profileId === 'prof_new' ? { TITANIUM_ORE: 640 } : { MITHRIL_ORE: 320 },
          containerItems: [],
          rawArmorItems: null,
          rawWardrobeItems: null,
          rawWardrobeMetadata: null,
          pets: [],
          miningStats: { nodes: { quick_forge: 10 }, nodeToggles: { quick_forge: true } },
          forgeProcesses: [],
        };
      },
    };

    const syncSvc = new ProfileSyncService(dbInstance, slowSwitchClient);
    const p1 = syncSvc.syncNow({
      uuid: 'uuid_a',
      username: 'PlayerA',
      profileId: 'prof_old',
      profileName: 'Apple',
      syncMode: 'replace',
    });

    // Wait a tick so prof_old is in-flight, then immediately switch to prof_new
    await new Promise((r) => setTimeout(r, 15));
    const p2 = syncSvc.syncNow({
      uuid: 'uuid_a',
      username: 'PlayerA',
      profileId: 'prof_new',
      profileName: 'Pear',
      syncMode: 'replace',
    });

    releaseFirst();
    const [res1, res2] = await Promise.all([p1, p2]);
    expect(res1.lastProfileSyncStatus).toBe('ok');
    expect(res2.lastProfileSyncStatus).toBe('ok');
    expect(syncedProfiles).toEqual(['prof_old', 'prof_new']);
    expect(dbInstance.getInventoryPool()['titanium']).toBe(640);

    dbInstance.saveSettings({ skyblockUuid: '', skyblockProfileId: '', skyblockProfileName: '' });
  });

  it('persists onboardingCompleted across settings updates and profile unlinks', async () => {
    const freshSettings = dbInstance.getSettings();
    expect(freshSettings.onboardingCompleted).toBe(false);

    // Simulate legacy DB with linked profile but no onboardingCompleted key
    dbInstance.db
      .prepare(`INSERT OR REPLACE INTO settings (key, value_json) VALUES ('app_settings', ?)`)
      .run(JSON.stringify({ skyblockUsername: 'LegacyUser', skyblockProfileId: 'legacy_prof' }));
    expect(dbInstance.getSettings().onboardingCompleted).toBe(true);

    // Explicit onboarding completion remains true even after unlinking profile
    await apiJson('/api/settings', {
      method: 'PATCH',
      body: JSON.stringify({ onboardingCompleted: true }),
    });
    await apiJson('/api/settings', {
      method: 'PATCH',
      body: JSON.stringify({ skyblockUuid: '', skyblockProfileId: '', skyblockProfileName: '' }),
    });
    expect(dbInstance.getSettings().onboardingCompleted).toBe(true);
  });

  it('validates request payloads cleanly with Zod schemas and returns 400 on invalid inputs', async () => {
    const badList = await apiJson<{ error: string }>('/api/lists', {
      method: 'POST',
      body: JSON.stringify({ name: '   ' }),
    });
    expect(badList.status).toBe(400);
    expect(badList.data.error).toBeTruthy();

    const badInv = await apiJson<{ error: string }>('/api/inventory/diamond', {
      method: 'PUT',
      body: JSON.stringify({ quantityBase: -5 }),
    });
    expect(badInv.status).toBe(400);

    const badSettings = await apiJson<{ error: string }>('/api/settings', {
      method: 'PATCH',
      body: JSON.stringify({ unlockedForgeSlots: 99 }),
    });
    expect(badSettings.status).toBe(400);

    const badBackup = await apiJson<{ error: string }>('/api/backup/import', {
      method: 'POST',
      body: JSON.stringify({ version: 'wrong', lists: 'not-an-array' }),
    });
    expect(badBackup.status).toBe(400);
  });

  it('auto-detects Mayor Cole Molten Forge perk and supports manual override + reset to Auto', async () => {
    dbInstance.saveSettings({ moltenForgeActive: false, moltenForgeManualOverride: null });

    const fakeElectionFetch = (async () => ({
      ok: true,
      json: async () => ({
        mayor: {
          name: 'Cole',
          perks: [{ name: 'Molten Forge', description: 'Forge time decreased by 25%.' }],
        },
      }),
    })) as unknown as typeof fetch;

    const mayorSvc = new MayorSyncService(dbInstance, undefined, fakeElectionFetch);
    const status = await mayorSvc.refreshNow();
    expect(status.moltenForgeDetected).toBe(true);
    expect(status.source).toBe('mayor');
    expect(dbInstance.getSettings().moltenForgeActive).toBe(true);
    expect(dbInstance.getSettings().moltenForgeManualOverride).toBeNull();

    // User manually overrides Cole OFF -> preserved across mayor syncs
    await apiJson('/api/settings', {
      method: 'PATCH',
      body: JSON.stringify({ moltenForgeActive: false }),
    });
    expect(dbInstance.getSettings().moltenForgeActive).toBe(false);
    expect(dbInstance.getSettings().moltenForgeManualOverride).toBe(false);

    await mayorSvc.refreshNow();
    expect(dbInstance.getSettings().moltenForgeActive).toBe(false);

    // Resetting override back to null adopts detected Mayor Cole state again
    await apiJson('/api/settings', {
      method: 'PATCH',
      body: JSON.stringify({ moltenForgeManualOverride: null }),
    });
    expect(dbInstance.getSettings().moltenForgeActive).toBe(true);
    expect(dbInstance.getSettings().moltenForgeManualOverride).toBeNull();

    // Restore clean test DB default
    dbInstance.saveSettings({ moltenForgeActive: false, moltenForgeManualOverride: null });
  });

  it('supports Material Alerts CRUD, delta baseline tracking, mark-notified & reset', async () => {
    await apiJson('/api/inventory/mithril', { method: 'PUT', body: JSON.stringify({ quantityBase: 1600 }) });

    const createdDelta = await apiJson<{ id: string; itemId: string; targetQty: number; mode: string; baselineQty: number; notified: boolean }>(
      '/api/material-alerts',
      {
        method: 'POST',
        body: JSON.stringify({ itemId: 'enchanted_mithril', targetQty: 5, mode: 'delta' }),
      }
    );
    expect(createdDelta.status).toBe(201);
    expect(createdDelta.data.baselineQty).toBe(10); // 1600 / 160 = 10 Enchanted Mithril
    expect(createdDelta.data.mode).toBe('delta');
    expect(createdDelta.data.notified).toBe(false);

    const markRes = await apiJson<{ ok: boolean; count: number }>('/api/material-alerts/mark-notified', {
      method: 'POST',
      body: JSON.stringify({ alertIds: [createdDelta.data.id] }),
    });
    expect(markRes.status).toBe(200);
    expect(markRes.data.count).toBe(1);

    await apiJson('/api/inventory/mithril', { method: 'PUT', body: JSON.stringify({ quantityBase: 3200 }) });
    const resetRes = await apiJson<{ baselineQty: number; notified: boolean }>(
      `/api/material-alerts/${createdDelta.data.id}/reset`,
      { method: 'POST' }
    );
    expect(resetRes.status).toBe(200);
    expect(resetRes.data.baselineQty).toBe(20);
    expect(resetRes.data.notified).toBe(false);

    const delRes = await apiJson<{ ok: boolean }>(`/api/material-alerts/${createdDelta.data.id}`, {
      method: 'DELETE',
    });
    expect(delRes.status).toBe(200);
    expect(delRes.data.ok).toBe(true);
  });

  it('matches Minecraft game Java processes (incl. Modrinth) without false positives from unrelated Java apps', () => {
    expect(isMinecraftProcessMatch('Minecraft 1.8.9', '')).toBe(true);
    expect(isMinecraftProcessMatch('Minecraft* 26.2 - Multiplayer (3rd-party Server)', '')).toBe(true);
    expect(isMinecraftProcessMatch('Feather Client 1.21.4', '')).toBe(true);
    expect(isMinecraftProcessMatch('', 'javaw.exe -Xmx4G net.minecraft.client.main.Main --username Entenking11')).toBe(
      true
    );
    expect(
      isMinecraftProcessMatch(
        'Custom Modpack Title',
        '"C:\\Users\\Paul\\AppData\\Roaming\\ModrinthApp\\meta\\java_versions\\zulu25\\bin\\javaw.exe" -Dminecraft.launcher.brand=theseus'
      )
    ).toBe(true);
    expect(isMinecraftProcessMatch('', 'java.exe -jar fabricmc.loader.jar --uuid abc')).toBe(true);
    expect(isMinecraftProcessMatch('IntelliJ IDEA', 'java.exe -jar idea.jar')).toBe(false);
    expect(isMinecraftProcessMatch('', '')).toBe(false);
  });

  it('exposes live autoSyncMode and nextAutoSyncAt via getState()', async () => {
    await apiJson('/api/settings', {
      method: 'PATCH',
      body: JSON.stringify({
        skyblockUuid: 'test-uuid',
        skyblockProfileId: 'test-prof',
        skyblockAutoSync: true,
        skyblockAdaptiveAutoSync: false,
      }),
    });
    const activeState = await apiJson<{
      profileSyncStatus: { autoSyncMode?: string; nextAutoSyncAt?: number | null };
    }>('/api/state');
    expect(activeState.data.profileSyncStatus.autoSyncMode).toBe('active_1m');
    expect(typeof activeState.data.profileSyncStatus.nextAutoSyncAt).toBe('number');

    await apiJson('/api/settings', {
      method: 'PATCH',
      body: JSON.stringify({
        skyblockUuid: '',
        skyblockProfileId: '',
        skyblockAutoSync: false,
        skyblockAdaptiveAutoSync: true,
      }),
    });
    const offState = await apiJson<{
      profileSyncStatus: { autoSyncMode?: string; nextAutoSyncAt?: number | null };
    }>('/api/state');
    expect(offState.data.profileSyncStatus.autoSyncMode).toBe('off');
    expect(offState.data.profileSyncStatus.nextAutoSyncAt).toBeNull();
  });

  it('skips redundant state updates on unchanged API responses and aligns nextAutoSyncAt to learned API interval', async () => {
    await apiJson('/api/settings', {
      method: 'PATCH',
      body: JSON.stringify({
        skyblockUuid: 'smart-uuid',
        skyblockProfileId: 'smart-prof',
        skyblockAutoSync: true,
        skyblockAdaptiveAutoSync: false,
      }),
    });

    const baseSec = Math.floor(Date.now() / 1000);
    const t1 = baseSec - 180;
    const t2 = baseSec;
    let callIdx = 0;
    let sawSkipHintOnSecondCall = false;

    const fakeClient = {
      async fetchProfileData(
        _uuid: string,
        profileId: string,
        options?: { skipIfUnchanged?: { lastUpdated: number | null; lastDataChanged: number | null } }
      ) {
        callIdx += 1;
        if (callIdx === 1) {
          return {
            profileId,
            profileName: 'Orange',
            gameMode: 'ironman',
            inventoryApiEnabled: true,
            containersFetched: true,
            containersIncomplete: false,
            containerRateLimited: false,
            apiLastUpdated: t1,
            apiLastDataChanged: t1,
            unchanged: false,
            sackCounts: {},
            containerItems: [],
            rawArmorItems: null,
            rawWardrobeItems: null,
            rawWardrobeMetadata: null,
            pets: [],
            miningStats: null,
            forgeProcesses: [],
          };
        }
        if (callIdx === 2) {
          sawSkipHintOnSecondCall =
            options?.skipIfUnchanged?.lastUpdated === t1 && options?.skipIfUnchanged?.lastDataChanged === t1;
          return {
            profileId,
            profileName: 'Orange',
            gameMode: 'ironman',
            inventoryApiEnabled: true,
            containersFetched: false,
            containersIncomplete: false,
            containerRateLimited: false,
            apiLastUpdated: t1,
            apiLastDataChanged: t1,
            unchanged: true,
            sackCounts: {},
            containerItems: [],
            rawArmorItems: null,
            rawWardrobeItems: null,
            rawWardrobeMetadata: null,
            pets: [],
            miningStats: null,
            forgeProcesses: [],
          };
        }
        return {
          profileId,
          profileName: 'Orange',
          gameMode: 'ironman',
          inventoryApiEnabled: true,
          containersFetched: false,
          containersIncomplete: false,
          containerRateLimited: false,
          apiLastUpdated: t2,
          apiLastDataChanged: t1,
          unchanged: true,
          sackCounts: {},
          containerItems: [],
          rawArmorItems: null,
          rawWardrobeItems: null,
          rawWardrobeMetadata: null,
          pets: [],
          miningStats: null,
          forgeProcesses: [],
        };
      },
      async fetchCoopMembers() {
        return [];
      },
    };

    const emitted: string[] = [];
    const fakeBus = {
      emitStateUpdated(reason: string) {
        emitted.push(reason);
      },
    };

    const syncSvc = new ProfileSyncService(
      dbInstance,
      fakeClient as any,
      fakeBus as any,
      async () => true
    );

    const firstStatus = await syncSvc.syncNow({ isAutoSync: true, lightMode: false });
    expect(emitted.length).toBe(1);
    const firstSyncAt = firstStatus.lastProfileSyncAt;

    const secondStatus = await syncSvc.syncNow({ isAutoSync: true, lightMode: false });
    expect(sawSkipHintOnSecondCall).toBe(true);
    expect(emitted.length).toBe(1);
    expect(secondStatus.lastProfileSyncAt).toBe(firstSyncAt);

    // Hypixel refreshed (newer lastUpdated) without data changes: no full sync, but the
    // data age shown in the nav moves forward, so the client is told once.
    const thirdStatus = await syncSvc.syncNow({ isAutoSync: true, lightMode: false });
    expect(emitted.length).toBe(2);
    expect(thirdStatus.lastProfileSyncAt).toBe(firstSyncAt);
    expect(thirdStatus.dataUpdatedAt).toBe(t2 * 1000);

    const runtimeStatus = syncSvc.getRuntimeProfileSyncStatus();
    expect(runtimeStatus.nextAutoSyncAt).toBe(t2 * 1000 + 180_000 + 3_000);

    // Restore clean test DB defaults
    await apiJson('/api/settings', {
      method: 'PATCH',
      body: JSON.stringify({
        skyblockUuid: '',
        skyblockProfileId: '',
        skyblockAutoSync: false,
        skyblockAdaptiveAutoSync: true,
      }),
    });
  });
});
