import { useEffect, useMemo, useState } from 'react';
import { ChevronDown, ChevronRight, Search, Shield, Wrench } from 'lucide-react';
import {
  classifyStorageCategory,
  formatCompactPoolEntry,
  formatPetRarityLabel,
  getCompressionFamilyByItem,
  isPetItemId,
  isPowderItemId,
  parsePetPoolKey,
  STORAGE_CATEGORY_ORDER,
  type ArmorSlotType,
  type ItemDefinition,
  type ItemRarity,
  type MiningProfileStats,
  type RecipeDefinition,
  type StorageCategory,
  type SyncedDrill,
  type WardrobeArmorPiece,
  type WardrobeSet,
} from '@skyblock-tracker/shared';
import { useI18n } from '../i18n/I18nContext';
import type { PoolSortOption } from '../i18n/translations';
import {
  GEM_DOT_CLASS,
  RARITY_BORDER_CLASS,
  titleCap,
} from '../utils/rarity';
import { HotmPowderStrip } from './HotmPowderStrip';
import type { DrawerSelection } from './ItemDetailDrawer';
import { ItemIcon } from './ItemIcon';

interface PoolViewProps {
  items: ItemDefinition[];
  recipes: RecipeDefinition[];
  inventoryPool: Record<string, number>;
  wardrobeSets: WardrobeSet[];
  syncedDrills?: SyncedDrill[];
  miningProfile?: MiningProfileStats | null;
  isProfileLinked?: boolean;
  selectedItem: DrawerSelection | null;
  onSelectItem: (sel: DrawerSelection) => void;
}

const COLLAPSED_CATS_KEY = 'skyblock_pool_collapsed_categories';

const ARMOR_SLOTS: ArmorSlotType[] = ['helmet', 'chestplate', 'leggings', 'boots'];

const RARITY_RANK: Record<ItemRarity, number> = {
  common: 0,
  uncommon: 1,
  rare: 2,
  epic: 3,
  legendary: 4,
  mythic: 5,
  divine: 6,
};

function inferSetTitle(pieces: Partial<Record<ArmorSlotType, WardrobeArmorPiece>>): string {
  const present = ARMOR_SLOTS.map((s) => pieces[s]).filter((p): p is WardrobeArmorPiece => Boolean(p));
  if (present.length === 0) return '';
  const stripped = present.map((p) =>
    p.baseName
      .replace(/\b(Helmet|Chestplate|Leggings|Boots|Crown|Mask|Shirt|Pants|Sandals|Goggles|Helm)\b/gi, '')
      .replace(/\bof\s+$/i, '')
      .replace(/\s+/g, ' ')
      .trim()
  );
  const first = stripped[0];
  if (first && stripped.every((s) => s.toLowerCase() === first.toLowerCase())) {
    if (first.toLowerCase() === 'divan') return 'Armor of Divan';
    return first;
  }
  return present[0].baseName;
}

function wardrobeIconUrl(slot: ArmorSlotType, piece: WardrobeArmorPiece): string {
  return piece.trackerItemId
    ? `/api/icons/${encodeURIComponent(piece.trackerItemId)}`
    : `/api/icons/wardrobe/${encodeURIComponent(piece.skyblockId)}?name=${encodeURIComponent(piece.baseName)}&slot=${slot}&rarity=${piece.rarity}`;
}

/** One wardrobe set: title, shared reforge, and the four pieces as icon buttons (gem slots as dots). */
function WardrobeSetCard({
  set,
  title,
  badge,
  selectedKey,
  onSelectPiece,
}: {
  set: WardrobeSet;
  title: string;
  badge: string;
  selectedKey: string | null;
  onSelectPiece: (slot: ArmorSlotType, piece: WardrobeArmorPiece) => void;
}) {
  const pieces = ARMOR_SLOTS.map((slot) => set.pieces[slot]).filter((p): p is WardrobeArmorPiece => Boolean(p));
  const reforges = new Set(pieces.map((p) => p.reforge ?? ''));
  const sharedReforge = reforges.size === 1 ? [...reforges][0] : '';
  const minStars = pieces.length > 0 ? Math.min(...pieces.map((p) => p.stars)) : 0;

  return (
    <div className={`px-3 py-3 rounded-lg ${set.equipped ? 'bg-sky-selected' : ''}`}>
      <div className="flex items-baseline justify-between gap-2">
        <span className="text-[15px] font-semibold text-slate-100 leading-snug break-words">{title}</span>
        <span className={`text-xs font-medium shrink-0 ${set.equipped ? 'text-teal-300' : 'text-slate-500'}`}>{badge}</span>
      </div>
      {(sharedReforge || minStars > 0) && (
        <div className="text-xs text-slate-400">
          {sharedReforge}
          {minStars > 0 && <span className="text-amber-300 tabular-nums">{sharedReforge ? ' ' : ''}✪{minStars}</span>}
        </div>
      )}
      <div className="mt-2.5 grid grid-cols-4 gap-2">
        {ARMOR_SLOTS.map((slot) => {
          const piece = set.pieces[slot];
          if (!piece) {
            return <div key={slot} className="h-11 rounded-lg bg-sky-bg/60" aria-hidden="true" />;
          }
          const key = `wardrobe:${set.slotNumber}:${slot}`;
          return (
            <button
              key={slot}
              type="button"
              onClick={() => onSelectPiece(slot, piece)}
              title={[piece.reforge, piece.baseName].filter(Boolean).join(' ')}
              aria-label={piece.baseName}
              aria-pressed={selectedKey === key}
              className={`h-11 rounded-lg border flex flex-col items-center justify-center gap-0.5 transition-colors duration-150 ${
                RARITY_BORDER_CLASS[piece.rarity]
              } ${selectedKey === key ? 'bg-sky-hover' : 'bg-sky-bg hover:bg-sky-hover'}`}
            >
              <img src={wardrobeIconUrl(slot, piece)} alt="" loading="lazy" className="w-6 h-6 object-contain pixelated" />
              {piece.gemstones.length > 0 && (
                <span className="flex gap-0.5" aria-hidden="true">
                  {piece.gemstones.map((g, idx) => (
                    <span key={`${g.gemType}_${idx}`} className={`w-1 h-1 rounded-full ${GEM_DOT_CLASS[g.gemType] ?? 'bg-slate-400'}`} />
                  ))}
                </span>
              )}
            </button>
          );
        })}
      </div>
    </div>
  );
}

function SyncedDrillCard({
  drill,
  selected,
  onSelect,
}: {
  drill: SyncedDrill;
  selected: boolean;
  onSelect: () => void;
}) {
  const { t } = useI18n();
  const hasAnyPart = Boolean(drill.parts.fuelTank || drill.parts.engine || drill.parts.upgradeModule);

  return (
    <button
      type="button"
      onClick={onSelect}
      title={t.pool.clickDrillHint}
      className={`w-full rounded-lg px-3 py-2.5 flex items-center justify-between gap-2.5 text-left transition-colors duration-150 ${
        selected ? 'bg-sky-selected' : 'hover:bg-sky-elevated'
      }`}
    >
      <div className="flex items-center gap-2.5 min-w-0">
        <ItemIcon
          itemId={drill.trackerItemId ?? drill.skyblockId.toLowerCase()}
          name={drill.baseName}
          rarity={drill.rarity}
          size="sm"
        />
        <div className="min-w-0">
          <div className="flex items-center gap-1.5 min-w-0 flex-wrap">
            <span className="text-[14px] font-semibold leading-snug break-words text-slate-100">
              {drill.baseName}
            </span>
            {drill.stars > 0 && (
              <span className="text-[11px] text-amber-300 shrink-0 tabular-nums">
                ✪{drill.stars > 1 ? drill.stars : ''}
              </span>
            )}
          </div>
          {(hasAnyPart || drill.powderCoated) && (
            <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-[11px] text-slate-400">
              {drill.reforge && <span>{drill.reforge} ·</span>}
              <Wrench className="w-3 h-3 text-slate-400 shrink-0" />
              <span>
                {[drill.parts.fuelTank, drill.parts.engine, drill.parts.upgradeModule].filter(Boolean).length}/3 Parts
              </span>
              {drill.powderCoated && (
                <span className="text-amber-300 font-medium">· {t.pool.powderCoatedBadge}</span>
              )}
            </div>
          )}
        </div>
      </div>

      <div className="flex items-center gap-1.5 shrink-0">
        {drill.gemstones.length > 0 && (
          <span className="inline-flex items-center gap-0.5">
            {drill.gemstones.map((g, idx) => (
              <span
                key={`${g.gemType}_${idx}`}
                title={`${titleCap(g.quality)} ${titleCap(g.gemType)}`}
                className={`w-2 h-2 rounded-full ${GEM_DOT_CLASS[g.gemType] ?? 'bg-slate-400'}`}
              />
            ))}
          </span>
        )}
        <ChevronRight className="w-4 h-4 text-slate-500" />
      </div>
    </button>
  );
}

export function PoolView({
  items,
  recipes,
  inventoryPool,
  wardrobeSets,
  syncedDrills = [],
  miningProfile = null,
  isProfileLinked = false,
  selectedItem,
  onSelectItem,
}: PoolViewProps) {
  const { lang, t } = useI18n();
  const [search, setSearch] = useState('');
  const [sortBy, setSortBy] = useState<PoolSortOption>('qty_desc');

  const [collapsedCategories, setCollapsedCategories] = useState<Set<StorageCategory>>(() => {
    try {
      const raw = localStorage.getItem(COLLAPSED_CATS_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) {
          return new Set(parsed as StorageCategory[]);
        }
      }
    } catch {
      // Ignore storage errors
    }
    return new Set();
  });

  useEffect(() => {
    try {
      localStorage.setItem(COLLAPSED_CATS_KEY, JSON.stringify([...collapsedCategories]));
    } catch {
      // Ignore
    }
  }, [collapsedCategories]);

  const toggleCategory = (cat: StorageCategory) => {
    setCollapsedCategories((prev) => {
      const next = new Set(prev);
      if (next.has(cat)) {
        next.delete(cat);
      } else {
        next.add(cat);
      }
      return next;
    });
  };

  const itemsById = useMemo(() => new Map(items.map((i) => [i.id, i])), [items]);
  const recipesById = useMemo(() => new Map(recipes.map((r) => [r.itemId, r])), [recipes]);

  // Count how many copies of each catalog trackerItemId are already shown inside Wardrobe sets or Synced Drills
  const detailedItemCounts = useMemo(() => {
    const counts = new Map<string, number>();
    for (const set of wardrobeSets) {
      for (const slot of ARMOR_SLOTS) {
        const p = set.pieces[slot];
        if (p?.trackerItemId) {
          counts.set(p.trackerItemId, (counts.get(p.trackerItemId) ?? 0) + 1);
        }
      }
    }
    for (const drill of syncedDrills) {
      if (drill.trackerItemId) {
        counts.set(drill.trackerItemId, (counts.get(drill.trackerItemId) ?? 0) + 1);
      }
    }
    return counts;
  }, [wardrobeSets, syncedDrills]);

  const petsWithSpecificRarities = useMemo(() => {
    const set = new Set<string>();
    for (const [key, qty] of Object.entries(inventoryPool)) {
      if (qty > 0.001) {
        const parsed = parsePetPoolKey(key);
        if (parsed) set.add(parsed.itemId);
      }
    }
    return set;
  }, [inventoryPool]);

  const q = search.trim().toLowerCase();

  const filteredWardrobeSets = useMemo(() => {
    if (wardrobeSets.length === 0) return [];
    if (!q) return wardrobeSets;
    return wardrobeSets.filter((set) => {
      const setTitle = inferSetTitle(set.pieces).toLowerCase();
      if (setTitle.includes(q)) return true;
      return ARMOR_SLOTS.some((slot) => {
        const p = set.pieces[slot];
        if (!p) return false;
        return (
          p.name.toLowerCase().includes(q) ||
          p.baseName.toLowerCase().includes(q) ||
          p.enchantments.some((e) => e.name.toLowerCase().includes(q))
        );
      });
    });
  }, [wardrobeSets, q]);

  const filteredSyncedDrills = useMemo(() => {
    const list = !q
      ? [...syncedDrills]
      : syncedDrills.filter(
          (d) =>
            d.name.toLowerCase().includes(q) ||
            d.baseName.toLowerCase().includes(q) ||
            d.parts.fuelTank?.name.toLowerCase().includes(q) ||
            d.parts.engine?.name.toLowerCase().includes(q) ||
            d.parts.upgradeModule?.name.toLowerCase().includes(q) ||
            d.enchantments.some((e) => e.name.toLowerCase().includes(q))
        );
    list.sort((a, b) => {
      if (sortBy === 'rarity') {
        const rDiff = (RARITY_RANK[b.rarity] ?? 0) - (RARITY_RANK[a.rarity] ?? 0);
        if (rDiff !== 0) return rDiff;
      }
      return a.baseName.localeCompare(b.baseName);
    });
    return list;
  }, [syncedDrills, q, sortBy]);

  const entries = useMemo(() => {
    const built = Object.entries(inventoryPool)
      .map(([itemId, rawQty]) => {
        const excludedCount = detailedItemCounts.get(itemId) ?? 0;
        const qty = excludedCount > 0 ? Math.max(0, rawQty - excludedCount) : rawQty;
        return { itemId, qty };
      })
      .filter(({ itemId, qty }) => {
        if (qty <= 0.001) return false;
        if (isPowderItemId(itemId)) return false;
        if (isPetItemId(itemId) && petsWithSpecificRarities.has(itemId)) return false;
        return true;
      })
      .map(({ itemId, qty }) => {
        const parsedPet = parsePetPoolKey(itemId);
        const basePet = parsedPet ? itemsById.get(parsedPet.itemId) : undefined;
        const item =
          parsedPet && basePet
            ? {
                ...basePet,
                name: `${formatPetRarityLabel(parsedPet.rarity)} ${basePet.name}`,
                rarity: parsedPet.rarity,
              }
            : itemsById.get(itemId);
        const rec = !parsedPet ? recipesById.get(itemId) : undefined;
        const isForged = rec?.recipeType === 'forge' || item?.category === 'forged';
        const fam = !isForged && !parsedPet ? getCompressionFamilyByItem(itemId, item) : null;
        const formatted = formatCompactPoolEntry(
          qty,
          fam && fam.baseItemId === itemId ? fam : null,
          lang
        );

        const displayName = formatted.tier?.label ?? item?.name ?? itemId;
        const displayIconId = parsedPet ? parsedPet.itemId : (formatted.tier?.itemId ?? itemId);
        const rarity: ItemRarity = item?.rarity ?? 'common';
        const storageCategory = classifyStorageCategory(itemId, item, rec);
        const drawerKind = (isForged ? 'forge' : 'pool') as 'forge' | 'pool';
        const clickedTierId = parsedPet ? parsedPet.rarity : (formatted.tier?.id ?? null);
        const breakdownTooltip =
          formatted.tier ? `${displayName}\n${formatted.breakdownTooltip}` : displayName;

        return {
          itemId,
          qtyBase: qty,
          displayQty: formatted.displayQty,
          formattedQty: formatted.formattedQty,
          breakdownTooltip,
          displayName,
          displayIconId,
          rarity,
          storageCategory,
          drawerKind,
          clickedTierId,
        };
      })
      .filter((entry) => {
        if (!q) return true;
        return entry.displayName.toLowerCase().includes(q) || entry.itemId.toLowerCase().includes(q);
      });

    built.sort((a, b) => {
      if (sortBy === 'qty_desc') {
        if (b.qtyBase !== a.qtyBase) return b.qtyBase - a.qtyBase;
        return a.displayName.localeCompare(b.displayName);
      }
      if (sortBy === 'rarity') {
        const rDiff = (RARITY_RANK[b.rarity] ?? 0) - (RARITY_RANK[a.rarity] ?? 0);
        if (rDiff !== 0) return rDiff;
        return a.displayName.localeCompare(b.displayName);
      }
      return a.displayName.localeCompare(b.displayName);
    });

    return built;
  }, [inventoryPool, detailedItemCounts, petsWithSpecificRarities, itemsById, recipesById, lang, q, sortBy]);

  const categoryGroups = useMemo(() => {
    const byCat = new Map<StorageCategory, typeof entries>();
    for (const cat of STORAGE_CATEGORY_ORDER) {
      byCat.set(cat, []);
    }
    for (const entry of entries) {
      byCat.get(entry.storageCategory)!.push(entry);
    }

    const groups: Array<[StorageCategory, typeof entries]> = [];
    for (const cat of STORAGE_CATEGORY_ORDER) {
      const catEntries = byCat.get(cat) ?? [];
      if (catEntries.length > 0) {
        groups.push([cat, catEntries]);
      }
    }
    return groups;
  }, [entries]);


  const renderRow = (entry: (typeof entries)[number]) => {
    const isSelected =
      selectedItem?.kind === entry.drawerKind &&
      selectedItem.itemId === entry.itemId &&
      !selectedItem.coopMemberUuid;
    return (
      <button
        key={entry.itemId}
        type="button"
        onClick={() => onSelectItem({ kind: entry.drawerKind, itemId: entry.itemId, tierId: entry.clickedTierId })}
        title={entry.breakdownTooltip}
        aria-pressed={isSelected}
        className={`w-full flex items-center justify-between gap-3 px-3 py-2 min-h-[48px] rounded-md border-b border-sky-border/70 text-left transition-colors duration-150 ${
          isSelected ? 'bg-sky-selected' : 'hover:bg-sky-elevated'
        }`}
      >
        <span className="flex items-center gap-3 min-w-0">
          <ItemIcon itemId={entry.displayIconId} name={entry.displayName} rarity={entry.rarity} size="sm" />
          <span className="text-[14px] font-medium leading-snug break-words text-slate-100">{entry.displayName}</span>
        </span>
        <span className="text-[14px] font-semibold text-slate-100 tabular-nums shrink-0">{entry.formattedQty}</span>
      </button>
    );
  };

  const hasGear = filteredWardrobeSets.length > 0 || filteredSyncedDrills.length > 0;
  const selectedArmorKey = selectedItem?.kind === 'armor' ? selectedItem.selectionKey : null;

  return (
    <div className="space-y-6">
      <div className="space-y-4">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h2 className="text-2xl font-semibold text-slate-100">{t.pool.heading}</h2>
            <p className="text-sm text-slate-400 tabular-nums">
              {t.pool.itemsCount(entries.length)}
              {isProfileLinked && (
                <>
                  {' · '}
                  <a
                    href="https://eliteskyblock.com/"
                    target="_blank"
                    rel="noreferrer"
                    className="underline decoration-slate-600 underline-offset-2 hover:text-slate-200"
                  >
                    {t.pool.dataSourceLink}
                  </a>
                </>
              )}
            </p>
          </div>

          <div className="flex items-center gap-2 w-full sm:w-auto">
            <div className="relative flex-1 sm:w-56">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" aria-hidden="true" />
              <input
                type="search"
                data-tab-search="true"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder={t.pool.searchPlaceholder}
                aria-label={t.pool.searchPlaceholder}
                className="w-full h-9 pl-9 pr-3 rounded-lg bg-sky-surface text-sm text-slate-100 placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-teal-500/60"
              />
            </div>
            <select
              aria-label={t.pool.sortLabel}
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as PoolSortOption)}
              className="h-9 px-3 rounded-lg bg-sky-surface text-sm font-medium text-slate-200 focus:outline-none focus:ring-2 focus:ring-teal-500/60"
            >
              {(['qty_desc', 'name_asc', 'rarity'] as const).map((opt) => (
                <option key={opt} value={opt}>
                  {t.pool.sortOptions[opt]}
                </option>
              ))}
            </select>
          </div>
        </div>

        <HotmPowderStrip stats={miningProfile} />
      </div>

      <div className={`grid grid-cols-1 gap-8 items-start ${hasGear ? 'xl:grid-cols-12' : ''}`}>
        {/* Materials: one quiet list per category */}
        <section className={`min-w-0 space-y-5 ${hasGear ? 'xl:col-span-8' : ''}`}>
          {entries.length === 0 ? (
            !hasGear && <div className="panel px-6 py-10 text-center text-base text-slate-400">{t.pool.emptyText}</div>
          ) : (
            categoryGroups.map(([cat, catEntries]) => {
              const isCollapsed = collapsedCategories.has(cat);
              return (
                <div key={cat}>
                  <button
                    type="button"
                    onClick={() => toggleCategory(cat)}
                    aria-expanded={!isCollapsed}
                    className="h-9 inline-flex items-center gap-2 px-1 text-sm font-semibold text-slate-300 hover:text-white transition-colors duration-150"
                  >
                    {isCollapsed ? (
                      <ChevronRight className="w-4 h-4 text-slate-400" aria-hidden="true" />
                    ) : (
                      <ChevronDown className="w-4 h-4 text-slate-400" aria-hidden="true" />
                    )}
                    {t.pool.storageCategories[cat]}
                    <span className="text-xs font-medium text-slate-500 tabular-nums">{catEntries.length}</span>
                  </button>
                  {!isCollapsed && (
                    <div className="panel p-1.5">
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-x-4 [&>*:last-child]:border-b-0 md:[&>*:nth-last-child(2):nth-child(odd)]:border-b-0">{catEntries.map(renderRow)}</div>
                    </div>
                  )}
                </div>
              );
            })
          )}
        </section>

        {/* Gear: wardrobe sets and drills */}
        {hasGear && (
          <aside className="xl:col-span-4 min-w-0 space-y-5 xl:sticky xl:top-[76px]">
            {filteredWardrobeSets.length > 0 && (
              <section>
                <h3 className="h-9 flex items-center gap-2 px-1 text-sm font-semibold text-slate-300">
                  <Shield className="w-4 h-4 text-slate-400" aria-hidden="true" />
                  {t.pool.wardrobeHeading}
                </h3>
                <div className="panel p-1.5 divide-y divide-sky-border/70">
                  {filteredWardrobeSets.map((set) => {
                    const setTitle = inferSetTitle(set.pieces) || t.pool.wardrobeSlotTitle(set.slotNumber);
                    return (
                      <WardrobeSetCard
                        key={`wardrobe_${set.slotNumber}`}
                        set={set}
                        title={setTitle}
                        badge={set.equipped ? t.pool.equippedBadge : t.pool.wardrobeSlotTitle(set.slotNumber)}
                        selectedKey={selectedArmorKey}
                        onSelectPiece={(slot, piece) =>
                          onSelectItem({
                            kind: 'armor',
                            itemId: piece.trackerItemId ?? piece.skyblockId.toLowerCase(),
                            selectionKey: `wardrobe:${set.slotNumber}:${slot}`,
                            piece,
                            setTitle,
                            slotNumber: set.slotNumber,
                            equipped: set.equipped,
                          })
                        }
                      />
                    );
                  })}
                </div>
              </section>
            )}

            {filteredSyncedDrills.length > 0 && (
              <section>
                <h3 className="h-9 flex items-center gap-2 px-1 text-sm font-semibold text-slate-300">
                  <Wrench className="w-4 h-4 text-slate-400" aria-hidden="true" />
                  {t.pool.storageCategories.drills}
                </h3>
                <div className="panel p-1.5 divide-y divide-sky-border/70">
                  {filteredSyncedDrills.map((drill, idx) => {
                    const drillKey = `drill:${drill.uuid ?? `${drill.skyblockId}_${idx}`}`;
                    return (
                      <SyncedDrillCard
                        key={drillKey}
                        drill={drill}
                        selected={selectedItem?.kind === 'drill' && selectedItem.selectionKey === drillKey}
                        onSelect={() =>
                          onSelectItem({
                            kind: 'drill',
                            itemId: drill.trackerItemId ?? drill.skyblockId.toLowerCase(),
                            selectionKey: drillKey,
                            drill,
                          })
                        }
                      />
                    );
                  })}
                </div>
              </section>
            )}
          </aside>
        )}
      </div>
    </div>
  );
}
