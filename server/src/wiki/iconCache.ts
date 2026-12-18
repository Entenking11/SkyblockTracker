import fs from 'node:fs';
import path from 'node:path';
import { isPowderItemId, type ArmorSlotType, type ItemCategory, type ItemDefinition, type ItemRarity } from '@skyblock-tracker/shared';
import type { TrackerDatabase } from '../db/database.js';
import type { WikiClient } from './wikiClient.js';

const MIME_BY_EXT: Record<string, string> = {
  '.png': 'image/png',
  '.gif': 'image/gif',
  '.webp': 'image/webp',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.svg': 'image/svg+xml',
};

function extFromContentTypeOrUrl(contentType: string, url: string): string {
  const lowerCt = contentType.toLowerCase();
  if (lowerCt.includes('gif') || url.toLowerCase().includes('.gif')) return '.gif';
  if (lowerCt.includes('webp') || url.toLowerCase().includes('.webp')) return '.webp';
  if (lowerCt.includes('jpeg') || lowerCt.includes('jpg')) return '.jpg';
  return '.png';
}

const EXPLICIT_ICON_FILES: Record<string, string[]> = {
  helmet_of_divan: ['File:Helmet_of_Divan.png'],
  chestplate_of_divan: ['File:Chestplate_of_Divan.png', 'File:Golden_Chestplate.png'],
  leggings_of_divan: ['File:Leggings_of_Divan.png', 'File:Golden_Leggings.png'],
  boots_of_divan: ['File:Boots_of_Divan.png', 'File:Golden_Boots.png'],
  gemstone_chamber: ['File:Gemstone_Chamber.png'],
  divan_fragment: ['File:Divan_Fragment.gif', 'File:Divan_Fragment.png'],
  hard_stone: ['File:Hard_Stone.png', 'File:Stone.png'],
  enchanted_hard_stone: ['File:Enchanted_Hard_Stone.png', 'File:Enchanted_Stone.png'],
  concentrated_stone: ['File:Concentrated_Stone.png'],
  super_enchanted_egg: ['File:Super_Enchanted_Egg.png', 'File:Enchanted_Turtle_Egg.png'],
  frozen_scute: ['File:Frozen_Scute.png'],
  burning_eye: ['File:Burning_Eye.png'],
  divans_powder_coating: ["File:Divan's_Powder_Coating.png"],
  sorrow_helmet: ['File:Sorrow_Helmet.png', 'File:Chainmail_Helmet.png'],
  sorrow_chestplate: ['File:Sorrow_Chestplate.png', 'File:Chainmail_Chestplate.png'],
  sorrow_leggings: ['File:Sorrow_Leggings.png', 'File:Chainmail_Leggings.png'],
  sorrow_boots: ['File:Sorrow_Boots.png', 'File:Chainmail_Boots.png'],
  flamebreaker_helmet: ['File:Flamebreaker_Helmet.png', 'File:Chainmail_Helmet.png'],
  flamebreaker_chestplate: ['File:Flamebreaker_Chestplate.png', 'File:Chainmail_Chestplate.png'],
  flamebreaker_leggings: ['File:Flamebreaker_Leggings.png', 'File:Chainmail_Leggings.png'],
  flamebreaker_boots: ['File:Flamebreaker_Boots.png', 'File:Chainmail_Boots.png'],
  hardened_diamond_helmet: ['File:Hardened_Diamond_Helmet.png', 'File:Diamond_Helmet.png'],
  hardened_diamond_chestplate: ['File:Hardened_Diamond_Chestplate.png', 'File:Diamond_Chestplate.png'],
  hardened_diamond_leggings: ['File:Hardened_Diamond_Leggings.png', 'File:Diamond_Leggings.png'],
  hardened_diamond_boots: ['File:Hardened_Diamond_Boots.png', 'File:Diamond_Boots.png'],
};

const MAX_CONCURRENT_FETCHES = 3;

export class IconCache {
  private readonly inFlight = new Map<string, Promise<string | null>>();
  private activeFetches = 0;
  private readonly waitQueue: Array<() => void> = [];
  private warmingPromise: Promise<number> | null = null;

  constructor(
    private readonly db: TrackerDatabase,
    private readonly client: WikiClient
  ) {}

  public static getCandidateFileNames(item: ItemDefinition): string[] {
    const candidates: string[] = [];
    const explicit = EXPLICIT_ICON_FILES[item.id];
    if (explicit) {
      candidates.push(...explicit);
    }

    const baseUnderscored = item.name.trim().replace(/ /g, '_');
    if (baseUnderscored) {
      candidates.push(`File:${baseUnderscored}.png`, `File:${baseUnderscored}.gif`);
    }

    if (item.wikiTitle && item.wikiTitle !== item.name) {
      const titleUnderscored = item.wikiTitle.trim().replace(/ /g, '_');
      if (titleUnderscored) {
        candidates.push(`File:${titleUnderscored}.png`);
      }
    }

    return [...new Set(candidates)];
  }

  private async withSemaphore<T>(fn: () => Promise<T>): Promise<T> {
    if (this.activeFetches >= MAX_CONCURRENT_FETCHES) {
      await new Promise<void>((resolve) => this.waitQueue.push(resolve));
    }
    this.activeFetches++;
    try {
      return await fn();
    } finally {
      this.activeFetches--;
      const next = this.waitQueue.shift();
      if (next) next();
    }
  }

  public getCachedIconPath(item: ItemDefinition): { filePath: string; contentType: string } | null {
    if (item.iconFile) {
      const fullPath = path.join(this.db.iconsDir, item.iconFile);
      if (fs.existsSync(fullPath) && fs.statSync(fullPath).size > 0) {
        const ext = path.extname(item.iconFile).toLowerCase();
        return { filePath: fullPath, contentType: MIME_BY_EXT[ext] ?? 'image/png' };
      }
    }

    // Check common extensions on disk by item.id
    for (const ext of ['.png', '.gif', '.webp', '.jpg']) {
      const candidate = path.join(this.db.iconsDir, `${item.id}${ext}`);
      if (fs.existsSync(candidate) && fs.statSync(candidate).size > 0) {
        this.db.setItemIconFile(item.id, `${item.id}${ext}`);
        return { filePath: candidate, contentType: MIME_BY_EXT[ext] ?? 'image/png' };
      }
    }

    return null;
  }

  public async ensureIconCached(item: ItemDefinition, preferredFileName?: string | null): Promise<string | null> {
    if (isPowderItemId(item.id)) return null;
    const existing = this.getCachedIconPath(item);
    if (existing) {
      return path.basename(existing.filePath);
    }

    const pending = this.inFlight.get(item.id);
    if (pending) return pending;

    const task = this.withSemaphore(() => this.fetchAndStoreIcon(item, preferredFileName)).finally(() => {
      this.inFlight.delete(item.id);
    });
    this.inFlight.set(item.id, task);
    return task;
  }

  private async downloadAndSave(item: ItemDefinition, imageUrl: string): Promise<string | null> {
    const { buffer, contentType } = await this.client.downloadBinary(imageUrl);
    if (buffer.length < 32) return null;

    const ext = extFromContentTypeOrUrl(contentType, imageUrl);
    const filename = `${item.id}${ext}`;
    const targetPath = path.join(this.db.iconsDir, filename);
    fs.writeFileSync(targetPath, buffer);
    this.db.setItemIconFile(item.id, filename);
    return filename;
  }

  private async fetchAndStoreIcon(item: ItemDefinition, preferredFileName?: string | null): Promise<string | null> {
    try {
      let imageUrl: string | null = null;

      if (preferredFileName) {
        imageUrl = await this.client.resolveFileUrl(preferredFileName);
      }

      if (!imageUrl) {
        const candidates = IconCache.getCandidateFileNames(item);
        const batchMap = await this.client.resolveFileUrlsBatch(candidates);
        for (const candidate of candidates) {
          const hit = batchMap.get(candidate);
          if (hit) {
            imageUrl = hit;
            break;
          }
        }
      }

      if (!imageUrl) {
        const slot = await this.client.resolveSlotIconUrl(item.name);
        imageUrl = slot.imageUrl;
      }

      if (!imageUrl && item.wikiTitle && item.wikiTitle !== item.name) {
        const slot = await this.client.resolveSlotIconUrl(item.wikiTitle);
        imageUrl = slot.imageUrl;
      }

      if (!imageUrl) return null;

      return await this.downloadAndSave(item, imageUrl);
    } catch {
      return null;
    }
  }

  /**
   * Batches imageinfo resolution and downloads all missing item icons in background
   * without overwriting already cached files on disk.
   */
  public async warmMissingIcons(): Promise<number> {
    if (this.warmingPromise) return this.warmingPromise;

    this.warmingPromise = (async () => {
      try {
        const items = this.db.getAllItems();
        const missing = items.filter((it) => !isPowderItemId(it.id) && !this.getCachedIconPath(it));
        if (missing.length === 0) return 0;

        // Collect all primary (.png + explicit) candidates for a single batched query pass
        const allCandidates: string[] = [];
        for (const it of missing) {
          const explicit = EXPLICIT_ICON_FILES[it.id];
          if (explicit) {
            allCandidates.push(...explicit);
          } else {
            allCandidates.push(`File:${it.name.trim().replace(/ /g, '_')}.png`);
          }
        }

        let resolvedMap = new Map<string, string>();
        try {
          resolvedMap = await this.client.resolveFileUrlsBatch(allCandidates);
        } catch {
          // Individual fallback below still works
        }

        let cachedCount = 0;
        const downloadTasks = missing.map(async (it) => {
          const explicit = EXPLICIT_ICON_FILES[it.id] ?? [`File:${it.name.trim().replace(/ /g, '_')}.png`];
          let matchedUrl: string | undefined;
          for (const title of explicit) {
            const url = resolvedMap.get(title);
            if (url) {
              matchedUrl = url;
              break;
            }
          }

          if (matchedUrl) {
            try {
              const saved = await this.withSemaphore(async () => {
                if (this.getCachedIconPath(it)) return null;
                return this.downloadAndSave(it, matchedUrl!);
              });
              if (saved) {
                cachedCount++;
                return;
              }
            } catch {
              // Fall through to full lookup
            }
          }

          const fallbackSaved = await this.ensureIconCached(it);
          if (fallbackSaved) {
            cachedCount++;
          }
        });

        await Promise.all(downloadTasks);
        return cachedCount;
      } finally {
        this.warmingPromise = null;
      }
    })();

    return this.warmingPromise;
  }

  public generateFallbackSvg(item: ItemDefinition): string {
    if (item.id === 'mithril_powder' || item.id === 'gemstone_powder') {
      const isGemstone = item.id === 'gemstone_powder';
      const bg = isGemstone ? '#261830' : '#142929';
      const stroke = isGemstone ? '#e879f9' : '#2dd4bf';
      return `<svg xmlns="http://www.w3.org/2000/svg" width="32" height="32" viewBox="0 0 32 32">
  <rect x="1" y="1" width="30" height="30" rx="6" fill="${bg}" stroke="${stroke}" stroke-width="1.5"/>
  <circle cx="16" cy="18" r="5.5" fill="${stroke}" fill-opacity="0.25" stroke="${stroke}" stroke-width="1.4"/>
  <circle cx="12.5" cy="11.5" r="1.4" fill="${stroke}"/>
  <circle cx="19" cy="10.5" r="1.1" fill="${stroke}"/>
  <circle cx="16" cy="15.5" r="1.8" fill="${stroke}"/>
</svg>`;
    }
    const palette: Record<ItemCategory, { bg: string; stroke: string; label: string }> = {
      ore: { bg: '#16272e', stroke: '#2dd4bf', label: 'ORE' },
      gemstone: { bg: '#261830', stroke: '#e879f9', label: 'GEM' },
      drop: { bg: '#291e14', stroke: '#fbbf24', label: 'DROP' },
      forged: { bg: '#1a2333', stroke: '#60a5fa', label: 'FRG' },
      gear: { bg: '#2a1c17', stroke: '#fb923c', label: 'GEAR' },
      other: { bg: '#1c212b', stroke: '#94a3b8', label: 'ITEM' },
    };
    const style = palette[item.category] ?? palette.other;
    const initials = item.name
      .split(/\s+/)
      .slice(0, 2)
      .map((w) => w[0]?.toUpperCase() ?? '')
      .join('');

    return `<svg xmlns="http://www.w3.org/2000/svg" width="32" height="32" viewBox="0 0 32 32">
  <rect x="1" y="1" width="30" height="30" rx="6" fill="${style.bg}" stroke="${style.stroke}" stroke-width="1.5"/>
  <text x="16" y="20" text-anchor="middle" font-family="ui-monospace,monospace" font-size="11" font-weight="700" fill="${style.stroke}">${initials || style.label}</text>
</svg>`;
  }

  public getCachedWardrobeIconPath(skyblockId: string): { filePath: string; contentType: string } | null {
    const safeKey = `wardrobe_${skyblockId.trim().toLowerCase().replace(/[^a-z0-9_-]/g, '_')}`;
    for (const ext of ['.png', '.gif', '.webp', '.jpg']) {
      const candidate = path.join(this.db.iconsDir, `${safeKey}${ext}`);
      if (fs.existsSync(candidate) && fs.statSync(candidate).size > 0) {
        return { filePath: candidate, contentType: MIME_BY_EXT[ext] ?? 'image/png' };
      }
    }
    return null;
  }

  public async ensureWardrobeIconCached(
    skyblockId: string,
    baseName: string
  ): Promise<{ filePath: string; contentType: string } | null> {
    const existing = this.getCachedWardrobeIconPath(skyblockId);
    if (existing) return existing;

    const safeKey = `wardrobe_${skyblockId.trim().toLowerCase().replace(/[^a-z0-9_-]/g, '_')}`;
    const inflightKey = `wardrobe:${safeKey}`;
    const pending = this.inFlight.get(inflightKey);
    if (pending) {
      await pending;
      return this.getCachedWardrobeIconPath(skyblockId);
    }

    const task = this.withSemaphore(async () => {
      try {
        const cleanBase = baseName.trim();
        const underscored = cleanBase.replace(/ /g, '_');
        const candidates = underscored
          ? [`File:${underscored}.png`, `File:${underscored}.gif`]
          : [];
        let imageUrl: string | null = null;

        if (candidates.length > 0) {
          const batchMap = await this.client.resolveFileUrlsBatch(candidates);
          for (const c of candidates) {
            const hit = batchMap.get(c);
            if (hit) {
              imageUrl = hit;
              break;
            }
          }
        }
        if (!imageUrl && cleanBase) {
          const slot = await this.client.resolveSlotIconUrl(cleanBase);
          imageUrl = slot.imageUrl;
        }
        if (!imageUrl) return null;

        const { buffer, contentType } = await this.client.downloadBinary(imageUrl);
        if (buffer.length < 32) return null;
        const ext = extFromContentTypeOrUrl(contentType, imageUrl);
        const filename = `${safeKey}${ext}`;
        fs.writeFileSync(path.join(this.db.iconsDir, filename), buffer);
        return filename;
      } catch {
        return null;
      }
    }).finally(() => {
      this.inFlight.delete(inflightKey);
    });

    this.inFlight.set(inflightKey, task);
    await task;
    return this.getCachedWardrobeIconPath(skyblockId);
  }

  public generateArmorFallbackSvg(slot: ArmorSlotType, rarity: ItemRarity = 'common'): string {
    const strokeByRarity: Record<ItemRarity, string> = {
      common: '#cbd5e1',
      uncommon: '#4ade80',
      rare: '#38bdf8',
      epic: '#c084fc',
      legendary: '#fbbf24',
      mythic: '#e879f9',
      divine: '#22d3ee',
    };
    const stroke = strokeByRarity[rarity] ?? '#94a3b8';
    const labelMap: Record<ArmorSlotType, string> = {
      helmet: 'H',
      chestplate: 'C',
      leggings: 'L',
      boots: 'B',
    };
    const shapeMap: Record<ArmorSlotType, string> = {
      helmet: 'M9 19v-5a7 7 0 0 1 14 0v5h-3v-3h-8v3H9z',
      chestplate: 'M8 10l3-2h10l3 2-2 5h-2v9h-8v-9h-2l-2-5z',
      leggings: 'M10 9h12v6l-2 9h-3l-1-7-1 7h-3l-2-9V9z',
      boots: 'M9 12h5v7h4v4H9v-11zm10 0h4v11h-6v-3h2v-8z',
    };
    return `<svg xmlns="http://www.w3.org/2000/svg" width="32" height="32" viewBox="0 0 32 32">
  <rect x="1" y="1" width="30" height="30" rx="6" fill="#141822" stroke="${stroke}" stroke-width="1.4"/>
  <path d="${shapeMap[slot] ?? ''}" fill="none" stroke="${stroke}" stroke-width="1.6" stroke-linejoin="round"/>
  <title>${labelMap[slot] ?? 'A'}</title>
</svg>`;
  }
}
