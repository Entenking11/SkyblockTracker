import { describe, expect, it } from 'vitest';
import { describeSyncFreshness, SYNC_STALE_AFTER_MS } from '../syncFreshness.js';

const NOW = 1_800_000_000_000;
const base = { lastProfileSyncAt: NOW - 60_000, lastProfileSyncStatus: 'ok' as const, dataUpdatedAt: NOW - 4 * 60_000, lastErrorKind: null };

describe('describeSyncFreshness', () => {
  it('uses the Hypixel data time, not the last sync time', () => {
    const f = describeSyncFreshness(base, NOW);
    expect(f.state).toBe('synced');
    expect(f.ageMs).toBe(4 * 60_000);
  });

  it('falls back to the last sync time when the API gave no data time', () => {
    expect(describeSyncFreshness({ ...base, dataUpdatedAt: null }, NOW).ageMs).toBe(60_000);
  });

  it('calls data stale only past the threshold', () => {
    expect(describeSyncFreshness({ ...base, dataUpdatedAt: NOW - SYNC_STALE_AFTER_MS }, NOW).state).toBe('synced');
    expect(describeSyncFreshness({ ...base, dataUpdatedAt: NOW - SYNC_STALE_AFTER_MS - 1 }, NOW).state).toBe('stale');
  });

  it('tells a rate limit from other errors and keeps the data age', () => {
    const rl = describeSyncFreshness({ ...base, lastProfileSyncStatus: 'error', lastErrorKind: 'rate_limit' }, NOW);
    expect(rl.state).toBe('rate_limit');
    expect(rl.ageMs).toBe(4 * 60_000);
    expect(describeSyncFreshness({ ...base, lastProfileSyncStatus: 'error', lastErrorKind: 'other' }, NOW).state).toBe('error');
    expect(describeSyncFreshness({ ...base, lastProfileSyncStatus: 'error' }, NOW).state).toBe('error');
  });

  it('shows syncing while a sync runs, and never before the first sync', () => {
    expect(describeSyncFreshness(base, NOW, true).state).toBe('syncing');
    expect(describeSyncFreshness(null, NOW).state).toBe('never');
  });
});
