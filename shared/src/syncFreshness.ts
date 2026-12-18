import type { ProfileSyncStatus } from './types.js';

/** Data older than this is called "stale". Elite refreshes about every 10 min, so this is ~3 missed refreshes. */
export const SYNC_STALE_AFTER_MS = 30 * 60_000;

export type SyncDisplayState = 'never' | 'syncing' | 'synced' | 'stale' | 'error' | 'rate_limit';

export interface SyncFreshness {
  state: SyncDisplayState;
  /** Timestamp the "x min ago" text is based on: when Hypixel made the data, else when we last synced. */
  dataAt: number | null;
  ageMs: number | null;
}

export function describeSyncFreshness(
  status: Pick<ProfileSyncStatus, 'lastProfileSyncAt' | 'lastProfileSyncStatus' | 'dataUpdatedAt' | 'lastErrorKind'> | null | undefined,
  now: number,
  syncing = false
): SyncFreshness {
  const dataAt = status?.dataUpdatedAt ?? status?.lastProfileSyncAt ?? null;
  const ageMs = dataAt !== null ? Math.max(0, now - dataAt) : null;
  if (syncing || status?.lastProfileSyncStatus === 'running') return { state: 'syncing', dataAt, ageMs };
  if (status?.lastProfileSyncStatus === 'error') {
    return { state: status.lastErrorKind === 'rate_limit' ? 'rate_limit' : 'error', dataAt, ageMs };
  }
  if (dataAt === null) return { state: 'never', dataAt, ageMs };
  return { state: ageMs !== null && ageMs > SYNC_STALE_AFTER_MS ? 'stale' : 'synced', dataAt, ageMs };
}
