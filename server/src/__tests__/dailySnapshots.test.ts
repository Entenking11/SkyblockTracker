import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';
import { TrackerDatabase } from '../db/database.js';
import { DailySnapshotRecorder } from '../history/dailySnapshotRecorder.js';

describe('daily snapshots', () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'sb-history-'));
  const db = new TrackerDatabase({ dbPath: path.join(tmpDir, 'test.db'), iconsDir: path.join(tmpDir, 'icons') });
  afterAll(() => {
    db.close();
    try {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    } catch {
      // Windows may still hold the WAL file
    }
  });

  it('keeps one row per day and throttles writes', () => {
    const rec = new DailySnapshotRecorder(db);
    const day1 = new Date(2026, 4, 1, 10, 0).getTime();
    rec.maybeRecord(day1);
    rec.maybeRecord(day1 + 60_000); // throttled
    rec.maybeRecord(day1 + 10 * 60_000);
    rec.maybeRecord(new Date(2026, 4, 2, 9, 0).getTime());

    const rows = db.getDailySnapshots(30);
    expect(rows.map((r) => r.day)).toEqual(['2026-05-01', '2026-05-02']);
    expect(rows[0].updatedAt).toBe(day1 + 10 * 60_000);
  });

  it('returns only the requested number of most recent days, oldest first', () => {
    for (let d = 3; d <= 9; d++) {
      db.upsertDailySnapshot({ day: `2026-05-0${d}`, progressPct: d, goalsKey: '', mithrilPowder: null, gemstonePowder: null, glacitePowder: null, updatedAt: d });
    }
    expect(db.getDailySnapshots(3).map((r) => r.day)).toEqual(['2026-05-07', '2026-05-08', '2026-05-09']);
  });
});
