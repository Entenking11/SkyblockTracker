import type {
  ActiveForgeSlot,
  AppSettings,
  BackupPayload,
  CompletionPreview,
  DivanArmorPresetConfig,
  GoalItem,
  ItemDefinition,
  MaterialAlert,
  MaterialAlertMode,
  PetRarity,
  ProfileSyncMode,
  ProfileSyncStatus,
  RecipeDefinition,
  SkyBlockProfileSummary,
  SyncStatus,
  TrackerStatePayload,
} from '@skyblock-tracker/shared';

async function requestJson<T>(url: string, init?: RequestInit & { timeoutMs?: number }): Promise<T> {
  const timeoutMs = init?.timeoutMs ?? 15_000;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const res = await fetch(url, {
      cache: 'no-store',
      ...init,
      headers: {
        'Content-Type': 'application/json',
        ...(init?.headers ?? {}),
      },
      signal: controller.signal,
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error(data?.error || `HTTP ${res.status}`);
    }
    return data as T;
  } catch (err) {
    if (err instanceof Error && err.name === 'AbortError') {
      throw new Error('Zeitüberschreitung beim Server-Abruf / Request timed out');
    }
    throw err;
  } finally {
    clearTimeout(timer);
  }
}

export const api = {
  getState: () => requestJson<TrackerStatePayload>('/api/state'),

  addGoalDirect: (body: {
    itemId: string;
    quantity?: number;
    upgradeOnly?: boolean;
    targetRarity?: PetRarity | null;
    katFromRarity?: PetRarity | null;
  }) => requestJson<GoalItem>('/api/goals', { method: 'POST', body: JSON.stringify(body) }),

  addDrillPresetDirect: (drillItemId: string, upgradeOnly: boolean) =>
    requestJson<{ goals: GoalItem[] }>('/api/presets/drill', {
      method: 'POST',
      body: JSON.stringify({ drillItemId, upgradeOnly }),
    }),

  addDivanPresetDirect: (config: DivanArmorPresetConfig) =>
    requestJson<{ goals: GoalItem[] }>('/api/presets/divan', {
      method: 'POST',
      body: JSON.stringify(config),
    }),

  updateGoal: (
    id: string,
    patch: Partial<Pick<GoalItem, 'quantity' | 'upgradeOnly' | 'targetRarity' | 'katFromRarity' | 'active' | 'completed'>>
  ) => requestJson<GoalItem>(`/api/goals/${id}`, { method: 'PATCH', body: JSON.stringify(patch) }),

  deleteGoal: (id: string) => requestJson<{ ok: boolean }>(`/api/goals/${id}`, { method: 'DELETE' }),

  getCompletionPreview: (goalId: string) =>
    requestJson<CompletionPreview>(`/api/goals/${goalId}/complete-preview`),

  completeGoal: (goalId: string) =>
    requestJson<{ goal: GoalItem; preview: CompletionPreview }>(`/api/goals/${goalId}/complete`, {
      method: 'POST',
    }),

  setInventory: (itemId: string, quantityBase: number) =>
    requestJson<{ itemId: string; quantityBase: number }>(`/api/inventory/${encodeURIComponent(itemId)}`, {
      method: 'PUT',
      body: JSON.stringify({ quantityBase }),
    }),

  resetInventory: () => requestJson<{ ok: boolean }>('/api/inventory/reset', { method: 'POST' }),

  startForgeSlot: (
    itemId: string,
    quantity = 1,
    options?: { skipUpgradesFrom?: boolean; elapsedSec?: number }
  ) =>
    requestJson<{ slot: ActiveForgeSlot }>('/api/forge/slots/start', {
      method: 'POST',
      body: JSON.stringify({
        itemId,
        quantity,
        skipUpgradesFrom: options?.skipUpgradesFrom,
        elapsedSec: options?.elapsedSec ?? 0,
      }),
    }),

  claimForgeSlot: (slotId: string) =>
    requestJson<{ ok: boolean; claimedItemId: string; quantity: number }>(
      `/api/forge/slots/${slotId}/claim`,
      { method: 'POST' }
    ),

  claimReadyForgeSlots: () =>
    requestJson<{ claimedCount: number; claimedItems: Array<{ itemId: string; quantity: number }> }>(
      '/api/forge/slots/claim-ready',
      { method: 'POST' }
    ),

  markForgeSlotsNotified: (slotIds: string[]) =>
    requestJson<{ ok: boolean; count: number }>('/api/forge/slots/mark-notified', {
      method: 'POST',
      body: JSON.stringify({ slotIds }),
    }),

  createMaterialAlert: (body: { itemId: string; targetQty: number; mode: MaterialAlertMode }) =>
    requestJson<MaterialAlert>('/api/material-alerts', {
      method: 'POST',
      body: JSON.stringify(body),
    }),

  deleteMaterialAlert: (id: string) =>
    requestJson<{ ok: boolean }>(`/api/material-alerts/${encodeURIComponent(id)}`, { method: 'DELETE' }),

  resetMaterialAlert: (id: string) =>
    requestJson<MaterialAlert>(`/api/material-alerts/${encodeURIComponent(id)}/reset`, { method: 'POST' }),

  markMaterialAlertsNotified: (alertIds: string[]) =>
    requestJson<{ ok: boolean; count: number }>('/api/material-alerts/mark-notified', {
      method: 'POST',
      body: JSON.stringify({ alertIds }),
    }),

  cancelForgeSlot: (slotId: string, refund = true) =>
    requestJson<{ ok: boolean }>(`/api/forge/slots/${slotId}/cancel`, {
      method: 'POST',
      body: JSON.stringify({ refund }),
    }),

  importWikiItem: (urlOrTitle: string, listId: string | null, quantity = 1) =>
    requestJson<{
      rootItem: ItemDefinition;
      importedItemsCount: number;
      updatedRecipesCount: number;
      cachedIconsCount: number;
      createdGoal: GoalItem | null;
    }>('/api/wiki/import', {
      method: 'POST',
      timeoutMs: 35_000,
      body: JSON.stringify({ urlOrTitle, listId, quantity }),
    }),

  syncWikiNow: () => requestJson<SyncStatus>('/api/wiki/sync', { method: 'POST', timeoutMs: 45_000 }),

  lookupSkyBlockProfiles: (username: string) =>
    requestJson<{
      uuid: string;
      username: string;
      profiles: SkyBlockProfileSummary[];
    }>(`/api/skyblock/profiles/${encodeURIComponent(username.trim())}`, { timeoutMs: 20_000 }),

  syncSkyBlockProfile: (body?: {
    uuid?: string;
    username?: string;
    profileId?: string;
    profileName?: string;
    profileGameMode?: string;
    syncMode?: ProfileSyncMode;
  }) =>
    requestJson<ProfileSyncStatus>('/api/skyblock/sync', {
      method: 'POST',
      timeoutMs: 45_000,
      body: JSON.stringify(body ?? {}),
    }),

  checkSkyBlockAutoSync: () =>
    requestJson<{ ok: boolean }>('/api/skyblock/check-auto-sync', {
      method: 'POST',
      timeoutMs: 5_000,
    }),

  updateRecipe: (
    itemId: string,
    payload: {
      recipeType: RecipeDefinition['recipeType'];
      forgeTimeSec: number;
      outputQty?: number;
      upgradesFrom?: string | null;
      ingredients: Array<{ itemId: string; qty: number }>;
    }
  ) =>
    requestJson<RecipeDefinition>(`/api/recipes/${encodeURIComponent(itemId)}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),

  resetRecipeOverride: (itemId: string) =>
    requestJson<RecipeDefinition>(`/api/recipes/${encodeURIComponent(itemId)}/reset-override`, {
      method: 'POST',
    }),

  updateSettings: (patch: Partial<AppSettings>) =>
    requestJson<AppSettings>('/api/settings', { method: 'PATCH', body: JSON.stringify(patch) }),

  exportBackup: () => requestJson<BackupPayload>('/api/backup/export'),

  importBackup: (payload: BackupPayload) =>
    requestJson<{ ok: boolean }>('/api/backup/import', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
};
