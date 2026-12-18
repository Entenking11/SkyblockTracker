import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';
import { parseSkyBlockForgeProcesses } from '@skyblock-tracker/shared';
import { TrackerDatabase } from '../db/database.js';
import { ProfileSyncService } from '../skyblock/profileSyncService.js';
import { normalizeWikiKey } from '../wiki/wikitextParser.js';

describe('Forge jobs for items the tracker does not know yet', () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'sb-forge-unknown-'));
  const db = new TrackerDatabase({ dbPath: path.join(tmpDir, 'test.db'), iconsDir: path.join(tmpDir, 'icons') });
  afterAll(() => {
    db.close();
    try {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    } catch {
      // Windows may still hold the WAL file for a moment; the OS cleans temp later
    }
  });

  it('registers the item with its wiki Forge time so the slot is shown', () => {
    db.saveForgeDurations([{ normalizedName: normalizeWikiKey('Amber Necklace'), itemName: 'Amber Necklace', forgeTimeSec: 86_400 }]);
    const processes = [{ type: 'FORGING', id: 'AMBER_NECKLACE', slot: 2, startTime: Date.now() - 60_000 }];

    expect(db.getAllItems().some((i) => i.id === 'amber_necklace')).toBe(false);
    const service = new ProfileSyncService(db);
    const changed = (service as unknown as { registerUnknownForgeItems: (p: typeof processes) => boolean }).registerUnknownForgeItems(
      processes
    );
    expect(changed).toBe(true);

    const item = db.getAllItems().find((i) => i.id === 'amber_necklace');
    expect(item?.name).toBe('Amber Necklace');

    const slots = parseSkyBlockForgeProcesses({
      rawProcesses: processes,
      items: db.getAllItems(),
      recipes: db.getAllRecipes(),
      quickForgeLevel: 0,
      moltenForgeActive: false,
    });
    expect(slots).toHaveLength(1);
    expect(slots[0].itemId).toBe('amber_necklace');
    expect(slots[0].slotNumber).toBe(2);
    expect(slots[0].baseDurationSec).toBe(86_400);
  });

  it('does nothing for items it already knows', () => {
    const service = new ProfileSyncService(db);
    const changed = (service as unknown as { registerUnknownForgeItems: (p: unknown[]) => boolean }).registerUnknownForgeItems([
      { id: 'REFINED_MITHRIL', slot: 1, startTime: Date.now() },
    ]);
    expect(changed).toBe(false);
  });
});
