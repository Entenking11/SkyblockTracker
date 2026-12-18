import { useEffect, useMemo, useState } from 'react';
import { Flame, Info, PawPrint, Search, X } from 'lucide-react';
import { EmptyState } from './EmptyState';
import {
  classifyStorageCategory,
  deriveMaxForgeSlots,
  formatCompactPoolEntry,
  formatPetRarityLabel,
  getCompressionFamilyByItem,
  getPetPoolKey,
  isPetItemId,
  parsePetPoolKey,
  STORAGE_CATEGORY_ORDER,
  type ActiveForgeSlot,
  type CoopMemberSnapshot,
  type ItemDefinition,
  type ItemRarity,
  type RecipeDefinition,
  type StorageCategory,
} from '@skyblock-tracker/shared';
import { useI18n } from '../i18n/I18nContext';
import { ForgeSlotCard } from './ForgeSlotCard';
import { HotmPowderStrip } from './HotmPowderStrip';
import type { DrawerSelection } from './ItemDetailDrawer';
import { ItemIcon } from './ItemIcon';
import { StorageList } from './StorageList';

interface CoopViewProps {
  members: CoopMemberSnapshot[];
  selfMember?: {
    username: string;
    inventoryPool: Record<string, number>;
    activeForgeSlots: ActiveForgeSlot[];
  };
  items: ItemDefinition[];
  recipes: RecipeDefinition[];
  selectedItem: DrawerSelection | null;
  onSelectItem: (sel: DrawerSelection) => void;
}

interface GlobalSearchOwnerHit {
  key: string;
  uuid: string | null;
  username: string;
  isSelf: boolean;
  formattedQty: string | null;
  forgeQty: number;
  tooltip: string;
}

interface GlobalSearchItemHit {
  itemKey: string;
  displayName: string;
  displayIconId: string;
  rarity: ItemRarity;
  owners: GlobalSearchOwnerHit[];
  totalWeight: number;
}

export function CoopView({ members, selfMember, items, recipes, selectedItem, onSelectItem }: CoopViewProps) {
  const { lang, t } = useI18n();
  const [selectedUuid, setSelectedUuid] = useState<string>(members[0]?.uuid ?? '');
  const [search, setSearch] = useState('');
  const [collapsed, setCollapsed] = useState<Set<string>>(() => new Set());

  useEffect(() => {
    if (members.length === 0) {
      setSelectedUuid('');
      return;
    }
    if (!members.some((m) => m.uuid === selectedUuid)) {
      setSelectedUuid(members[0].uuid);
    }
  }, [members, selectedUuid]);

  const itemsById = useMemo(() => new Map(items.map((i) => [i.id, i])), [items]);
  const recipesById = useMemo(() => new Map(recipes.map((r) => [r.itemId, r])), [recipes]);

  const selectedMember = members.find((m) => m.uuid === selectedUuid) ?? members[0];
  const selectedMaxSlots = useMemo(() => {
    if (!selectedMember) return 5;
    return (
      selectedMember.maxForgeSlots ??
      deriveMaxForgeSlots({
        hotmLevel: selectedMember.miningProfile?.hotmLevel,
        potmLevel: selectedMember.miningProfile?.potmLevel,
        activeSlots: selectedMember.activeForgeSlots,
      })
    );
  }, [selectedMember]);

  const q = search.trim().toLowerCase();
  const storageEntries = useMemo(() => {
    if (!selectedMember) return [];

    const petsWithSpecificRarities = new Set<string>();
    for (const [key, qty] of Object.entries(selectedMember.inventoryPool)) {
      if (qty > 0.001) {
        const parsed = parsePetPoolKey(key);
        if (parsed) petsWithSpecificRarities.add(parsed.itemId);
      }
    }

    return Object.entries(selectedMember.inventoryPool)
      .filter(([key, qty]) => {
        if (qty <= 0.001) return false;
        if (isPetItemId(key) && petsWithSpecificRarities.has(key)) return false;
        return true;
      })
      .map(([itemId, qty]) => {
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
        const formatted = formatCompactPoolEntry(qty, fam && fam.baseItemId === itemId ? fam : null, lang);
        const displayName = formatted.tier?.label ?? item?.name ?? itemId;
        const displayIconId = parsedPet ? parsedPet.itemId : (formatted.tier?.itemId ?? itemId);
        const rarity = item?.rarity ?? 'common';
        const drawerKind = (isForged ? 'forge' : 'pool') as 'forge' | 'pool';
        const clickedTierId = parsedPet ? parsedPet.rarity : (formatted.tier?.id ?? null);
        const tooltip = formatted.tier ? `${displayName}\n${formatted.breakdownTooltip}` : displayName;

        return {
          key: itemId,
          storageCategory: classifyStorageCategory(itemId, item, rec),
          itemId,
          qtyBase: qty,
          formattedQty: formatted.formattedQty,
          tooltip,
          displayName,
          displayIconId,
          rarity,
          drawerKind,
          clickedTierId,
        };
      })
      .filter((entry) => {
        if (!q) return true;
        return entry.displayName.toLowerCase().includes(q) || entry.itemId.toLowerCase().includes(q);
      })
      .sort((a, b) => b.qtyBase - a.qtyBase || a.displayName.localeCompare(b.displayName));
  }, [selectedMember, itemsById, recipesById, lang, q]);

  const gq = q;
  const globalResults = useMemo<GlobalSearchItemHit[]>(() => {
    if (!gq) return [];

    type SearchParticipant = {
      key: string;
      uuid: string | null;
      username: string;
      isSelf: boolean;
      inventoryPool: Record<string, number>;
      activeForgeSlots: ActiveForgeSlot[];
      pets: CoopMemberSnapshot['pets'];
    };

    const participants: SearchParticipant[] = [];
    if (selfMember) {
      participants.push({
        key: 'self',
        uuid: null,
        username: selfMember.username || t.coop.youLabel,
        isSelf: true,
        inventoryPool: selfMember.inventoryPool,
        activeForgeSlots: selfMember.activeForgeSlots,
        pets: [],
      });
    }
    for (const m of members) {
      participants.push({
        key: m.uuid,
        uuid: m.uuid,
        username: m.username,
        isSelf: false,
        inventoryPool: m.inventoryPool,
        activeForgeSlots: m.activeForgeSlots,
        pets: m.pets,
      });
    }

    const grouped = new Map<string, GlobalSearchItemHit>();

    const upsertHit = (
      itemKey: string,
      meta: { displayName: string; displayIconId: string; rarity: ItemRarity },
      participant: SearchParticipant,
      patch: { formattedQty?: string | null; forgeQty?: number; weight?: number; tooltip?: string }
    ) => {
      let group = grouped.get(itemKey);
      if (!group) {
        group = {
          itemKey,
          displayName: meta.displayName,
          displayIconId: meta.displayIconId,
          rarity: meta.rarity,
          owners: [],
          totalWeight: 0,
        };
        grouped.set(itemKey, group);
      }
      group.totalWeight += patch.weight ?? 1;

      const existingOwner = group.owners.find((o) => o.key === participant.key);
      if (existingOwner) {
        if (patch.formattedQty && !existingOwner.formattedQty) {
          existingOwner.formattedQty = patch.formattedQty;
        }
        if (patch.forgeQty) {
          existingOwner.forgeQty += patch.forgeQty;
        }
        if (patch.tooltip && !existingOwner.tooltip.includes(patch.tooltip)) {
          existingOwner.tooltip = `${existingOwner.tooltip} · ${patch.tooltip}`;
        }
      } else {
        group.owners.push({
          key: participant.key,
          uuid: participant.uuid,
          username: participant.username,
          isSelf: participant.isSelf,
          formattedQty: patch.formattedQty ?? null,
          forgeQty: patch.forgeQty ?? 0,
          tooltip: patch.tooltip ?? meta.displayName,
        });
      }
    };

    for (const participant of participants) {
      const petsWithSpecificRarities = new Set<string>();
      for (const [key, qty] of Object.entries(participant.inventoryPool)) {
        if (qty > 0.001) {
          const parsed = parsePetPoolKey(key);
          if (parsed) petsWithSpecificRarities.add(parsed.itemId);
        }
      }

      const seenPets = new Set<string>();

      for (const [poolId, qty] of Object.entries(participant.inventoryPool)) {
        if (qty <= 0.001) continue;
        if (isPetItemId(poolId) && petsWithSpecificRarities.has(poolId)) continue;

        const parsedPet = parsePetPoolKey(poolId);
        if (parsedPet) {
          const basePet = itemsById.get(parsedPet.itemId);
          const displayName = `${formatPetRarityLabel(parsedPet.rarity)} ${basePet?.name ?? parsedPet.itemId}`;
          if (!displayName.toLowerCase().includes(gq) && !poolId.toLowerCase().includes(gq)) continue;
          const dedupeKey = `${parsedPet.itemId}:${parsedPet.rarity}`;
          seenPets.add(dedupeKey);
          upsertHit(
            dedupeKey,
            { displayName, displayIconId: parsedPet.itemId, rarity: parsedPet.rarity },
            participant,
            { formattedQty: `${Math.round(qty)}×`, weight: qty, tooltip: displayName }
          );
          continue;
        }

        const item = itemsById.get(poolId);
        const rec = recipesById.get(poolId);
        const isForged = rec?.recipeType === 'forge' || item?.category === 'forged';
        const fam = !isForged ? getCompressionFamilyByItem(poolId, item) : null;
        const formatted = formatCompactPoolEntry(qty, fam && fam.baseItemId === poolId ? fam : null, lang);
        const displayName = formatted.tier?.label ?? item?.name ?? poolId;

        const matchesSelf =
          displayName.toLowerCase().includes(gq) ||
          (item?.name.toLowerCase().includes(gq) ?? false) ||
          poolId.toLowerCase().includes(gq);
        const matchesFamilyTier =
          fam?.tiers.some(
            (tier) => tier.label.toLowerCase().includes(gq) || tier.itemId.toLowerCase().includes(gq)
          ) ?? false;

        if (!matchesSelf && !matchesFamilyTier) continue;

        upsertHit(
          poolId,
          {
            displayName,
            displayIconId: formatted.tier?.itemId ?? poolId,
            rarity: item?.rarity ?? 'common',
          },
          participant,
          {
            formattedQty: formatted.formattedQty,
            weight: qty,
            tooltip: formatted.tier ? `${displayName} · ${formatted.breakdownTooltip}` : displayName,
          }
        );
      }

      for (const pet of participant.pets) {
        const dedupeKey = `${pet.itemId}:${pet.rarity}`;
        if (seenPets.has(dedupeKey)) continue;
        const basePet = itemsById.get(pet.itemId);
        const displayName = `${formatPetRarityLabel(pet.rarity)} ${basePet?.name ?? pet.itemId}`;
        if (!displayName.toLowerCase().includes(gq) && !pet.itemId.toLowerCase().includes(gq)) continue;
        seenPets.add(dedupeKey);
        upsertHit(
          dedupeKey,
          { displayName, displayIconId: pet.itemId, rarity: pet.rarity },
          participant,
          {
            formattedQty: pet.level !== null ? `Lv. ${pet.level}` : '1×',
            weight: 1,
            tooltip: displayName,
          }
        );
      }

      for (const slot of participant.activeForgeSlots) {
        const item = itemsById.get(slot.itemId);
        const displayName = item?.name ?? slot.itemId;
        if (!displayName.toLowerCase().includes(gq) && !slot.itemId.toLowerCase().includes(gq)) continue;
        upsertHit(
          slot.itemId,
          {
            displayName,
            displayIconId: slot.itemId,
            rarity: item?.rarity ?? 'common',
          },
          participant,
          {
            forgeQty: slot.quantity,
            weight: slot.quantity,
            tooltip: t.coop.inForgeTag(slot.quantity),
          }
        );
      }
    }

    return [...grouped.values()]
      .sort((a, b) => b.owners.length - a.owners.length || b.totalWeight - a.totalWeight || a.displayName.localeCompare(b.displayName))
      .slice(0, 25);
  }, [gq, selfMember, members, itemsById, recipesById, lang, t.coop]);

  const storageGroups = useMemo(() => {
    const byCat = new Map<StorageCategory, typeof storageEntries>();
    for (const entry of storageEntries) {
      // Pets have their own list in the side column.
      if (entry.storageCategory === 'pets') continue;
      const list = byCat.get(entry.storageCategory) ?? [];
      list.push(entry);
      byCat.set(entry.storageCategory, list);
    }
    return STORAGE_CATEGORY_ORDER.filter((cat) => byCat.has(cat)).map((cat) => ({
      id: cat,
      label: t.pool.storageCategories[cat],
      entries: byCat.get(cat)!,
    }));
  }, [storageEntries, t.pool.storageCategories]);

  if (members.length === 0 || !selectedMember) return null;

  return (
    <div className="space-y-6">
      {/* Header: same shape as Storage */}
      <div className="space-y-4">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h2 className="text-2xl font-semibold text-slate-100">{t.coop.heading}</h2>
            <p className="text-sm text-slate-400 tabular-nums">
              {t.pool.itemsCount(storageEntries.length)} · {t.coop.syncedAtLabel}{' '}
              {new Date(selectedMember.syncedAt).toLocaleString(lang === 'en' ? 'en-US' : 'de-DE', {
                dateStyle: 'short',
                timeStyle: 'short',
              })}
            </p>
          </div>
          <div className="relative w-full sm:w-72">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" aria-hidden="true" />
            <input
              type="search"
              data-tab-search="true"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={t.coop.globalSearchPlaceholder}
              aria-label={t.coop.globalSearchPlaceholder}
              className="w-full h-9 pl-9 pr-9 rounded-lg bg-sky-surface text-sm text-slate-100 placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-teal-500/60"
            />
            {search && (
              <button
                type="button"
                onClick={() => setSearch('')}
                aria-label={t.confirm.closeAria}
                className="absolute right-1 top-1/2 -translate-y-1/2 w-7 h-7 inline-flex items-center justify-center rounded text-slate-400 hover:text-slate-100"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </div>

        {/* Member switcher */}
        <div className="inline-flex flex-wrap p-1 rounded-xl bg-sky-surface gap-1" role="tablist" aria-label={t.coop.membersLabel}>
          {members.map((member) => {
            const isSelected = member.uuid === selectedMember.uuid;
            const maxSlots =
              member.maxForgeSlots ??
              deriveMaxForgeSlots({
                hotmLevel: member.miningProfile?.hotmLevel,
                potmLevel: member.miningProfile?.potmLevel,
                activeSlots: member.activeForgeSlots,
              });
            const freeSlots = Math.max(0, maxSlots - member.activeForgeSlots.length);
            return (
              <button
                key={member.uuid}
                type="button"
                role="tab"
                aria-selected={isSelected}
                onClick={() => setSelectedUuid(member.uuid)}
                className={`h-9 px-3.5 rounded-lg inline-flex items-center gap-2 text-sm font-semibold transition-colors duration-150 ${
                  isSelected ? 'bg-sky-hover text-white' : 'text-slate-400 hover:text-white'
                }`}
              >
                {member.username}
                <span className={`text-xs font-medium tabular-nums ${freeSlots > 0 ? 'text-emerald-300' : 'text-slate-500'}`}>
                  {t.coop.freeSlotsBadge(freeSlots)}
                </span>
              </button>
            );
          })}
        </div>

        <HotmPowderStrip stats={selectedMember.miningProfile} />
      </div>

      {/* Search across the whole Co-op */}
      {gq && (
        <section>
          <h3 className="h-9 flex items-center px-1 text-sm font-semibold text-slate-300">
            {t.coop.globalSearchHeading(globalResults.length)}
          </h3>
          <div className="panel p-1.5">
            {globalResults.length === 0 ? (
              <div className="px-3 py-3 text-sm text-slate-400">{t.coop.globalSearchEmpty}</div>
            ) : (
              <div className="divide-y divide-sky-border/70">
                {globalResults.map((hit) => (
                  <div key={hit.itemKey} className="px-3 py-2.5 flex flex-wrap items-center justify-between gap-3">
                    <span className="flex items-center gap-3 min-w-[180px]">
                      <ItemIcon itemId={hit.displayIconId} name={hit.displayName} rarity={hit.rarity} size="sm" />
                      <span className="text-sm font-medium text-slate-100">{hit.displayName}</span>
                    </span>
                    <span className="flex flex-wrap items-center gap-1.5">
                      {hit.owners.map((owner) => (
                        <button
                          key={owner.key}
                          type="button"
                          disabled={!owner.uuid}
                          title={owner.tooltip}
                          onClick={() => owner.uuid && setSelectedUuid(owner.uuid)}
                          className={`inline-flex items-center gap-1.5 h-7 px-2.5 rounded-md text-xs tabular-nums transition-colors duration-150 ${
                            owner.uuid === selectedMember.uuid ? 'bg-sky-selected text-slate-100' : 'bg-sky-elevated text-slate-200 enabled:hover:bg-sky-hover'
                          }`}
                        >
                          <span className="font-semibold">
                            {owner.username}
                            {owner.isSelf ? ` (${t.coop.youLabel})` : ''}
                          </span>
                          {owner.formattedQty && <span className="text-slate-400">{owner.formattedQty}</span>}
                          {owner.forgeQty > 0 && (
                            <span className="inline-flex items-center gap-1 text-amber-300">
                              <Flame className="w-3 h-3" aria-hidden="true" />
                              {t.coop.inForgeTag(owner.forgeQty)}
                            </span>
                          )}
                        </button>
                      ))}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </section>
      )}

      {!selectedMember.inventoryApiEnabled && (
        <div className="flex items-start gap-2.5 rounded-xl bg-amber-500/10 px-4 py-3 text-sm text-amber-200">
          <Info className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
          <span>{t.coop.inventoryApiOffNotice}</span>
        </div>
      )}

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-8 items-start">
        {/* Materials, exactly like the own Storage tab */}
        <section className="xl:col-span-8 min-w-0">
          {storageEntries.length === 0 ? (
            selectedMember.inventoryApiEnabled && (
              <EmptyState art="coop" title={t.empty.coopStorageTitle} text={t.coop.emptyStorage} />
            )
          ) : (
            <StorageList
              groups={storageGroups}
              collapsed={collapsed}
              onToggleGroup={(id) =>
                setCollapsed((prev) => {
                  const next = new Set(prev);
                  if (next.has(id)) next.delete(id);
                  else next.add(id);
                  return next;
                })
              }
              isSelected={(entry) =>
                selectedItem?.kind === entry.drawerKind &&
                selectedItem.itemId === entry.itemId &&
                selectedItem.coopMemberUuid === selectedMember.uuid
              }
              onSelect={(entry) =>
                onSelectItem({
                  kind: entry.drawerKind,
                  itemId: entry.itemId,
                  tierId: entry.clickedTierId,
                  coopMemberUuid: selectedMember.uuid,
                })
              }
            />
          )}
        </section>

        {/* Side column: their Forge and their mining pets */}
        <aside className="xl:col-span-4 min-w-0 space-y-5 xl:sticky xl:top-[76px]">
          <section>
            <h3 className="h-9 flex items-center justify-between gap-2 px-1 text-sm font-semibold text-slate-300">
              <span className="inline-flex items-center gap-2">
                <Flame className="w-4 h-4 text-slate-400" aria-hidden="true" />
                {t.coop.forgeSlotsTitle}
              </span>
              <span className="text-xs font-medium text-slate-500 tabular-nums">
                {t.coop.forgeSlotsCount(selectedMember.activeForgeSlots.length, selectedMaxSlots)}
                {selectedMember.quickForgeLevel !== null ? ` · ${t.coop.quickForgeBadge(selectedMember.quickForgeLevel)}` : ''}
              </span>
            </h3>
            {selectedMember.activeForgeSlots.length === 0 ? (
              <div className="panel px-4 py-4 text-sm text-slate-400">{t.coop.noActiveForge}</div>
            ) : (
              <div className="space-y-2">
                {selectedMember.activeForgeSlots.map((slot) => (
                  <ForgeSlotCard
                    key={slot.id}
                    slot={slot}
                    item={itemsById.get(slot.itemId)}
                    readOnly
                    compact
                    selected={
                      selectedItem?.kind === 'forge' &&
                      selectedItem.itemId === slot.itemId &&
                      selectedItem.coopMemberUuid === selectedMember.uuid
                    }
                    onSelect={(sl) =>
                      onSelectItem({ kind: 'forge', itemId: sl.itemId, activeSlotId: sl.id, coopMemberUuid: selectedMember.uuid })
                    }
                  />
                ))}
              </div>
            )}
          </section>

          <section>
            <h3 className="h-9 flex items-center gap-2 px-1 text-sm font-semibold text-slate-300">
              <PawPrint className="w-4 h-4 text-slate-400" aria-hidden="true" />
              {t.coop.petsTitle}
            </h3>
            {selectedMember.pets.length === 0 ? (
              <div className="panel px-4 py-4 text-sm text-slate-400">{t.coop.noMiningPets}</div>
            ) : (
              <div className="panel p-1.5 divide-y divide-sky-border/70">
                {selectedMember.pets.map((pet, idx) => {
                  const baseItem = itemsById.get(pet.itemId);
                  const label = `${formatPetRarityLabel(pet.rarity)} ${baseItem?.name ?? pet.itemId}`;
                  const petPoolKey = getPetPoolKey(pet.itemId, pet.rarity);
                  const isSelected =
                    selectedItem?.kind === 'pool' &&
                    selectedItem.itemId === petPoolKey &&
                    selectedItem.coopMemberUuid === selectedMember.uuid;
                  return (
                    <button
                      key={`${pet.itemId}_${pet.rarity}_${idx}`}
                      type="button"
                      aria-pressed={isSelected}
                      onClick={() =>
                        onSelectItem({ kind: 'pool', itemId: petPoolKey, tierId: pet.rarity, coopMemberUuid: selectedMember.uuid })
                      }
                      className={`w-full flex items-center justify-between gap-3 px-3 py-2 min-h-[48px] rounded-md text-left transition-colors duration-150 ${
                        isSelected ? 'bg-sky-selected' : 'hover:bg-sky-elevated'
                      }`}
                    >
                      <span className="flex items-center gap-3 min-w-0">
                        <ItemIcon itemId={pet.itemId} name={label} rarity={pet.rarity} size="sm" />
                        <span className="text-[14px] font-medium text-slate-100">{label}</span>
                      </span>
                      {pet.level !== null && <span className="text-sm text-slate-400 tabular-nums">Lv. {pet.level}</span>}
                    </button>
                  );
                })}
              </div>
            )}
          </section>
        </aside>
      </div>
    </div>
  );
}
