import { useEffect, useMemo, useState } from 'react';
import { Archive, Flame, Info, PawPrint, Search, Users, X } from 'lucide-react';
import {
  deriveMaxForgeSlots,
  formatCompactPoolEntry,
  formatPetRarityLabel,
  getCompressionFamilyByItem,
  getPetPoolKey,
  isPetItemId,
  parsePetPoolKey,
  type ActiveForgeSlot,
  type CoopMemberSnapshot,
  type ItemDefinition,
  type ItemRarity,
  type RecipeDefinition,
} from '@skyblock-tracker/shared';
import { useI18n } from '../i18n/I18nContext';
import { ForgeSlotCard } from './ForgeSlotCard';
import { HotmPowderStrip } from './HotmPowderStrip';
import type { DrawerSelection } from './ItemDetailDrawer';
import { ItemIcon } from './ItemIcon';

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
  const [storageSearch, setStorageSearch] = useState('');
  const [globalSearch, setGlobalSearch] = useState('');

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

  const q = storageSearch.trim().toLowerCase();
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

  const gq = globalSearch.trim().toLowerCase();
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

  if (members.length === 0 || !selectedMember) return null;

  return (
    <div className="space-y-7">
      {/* Co-op-weite Item-Suche (unabhängig vom ausgewählten Member) */}
      <section className="space-y-3">
        <div className="relative max-w-md">
          <Search className="w-4 h-4 text-slate-500 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            data-tab-search="true"
            value={globalSearch}
            onChange={(e) => setGlobalSearch(e.target.value)}
            placeholder={t.coop.globalSearchPlaceholder}
            className="w-full pl-10 pr-9 py-2 rounded-xl bg-sky-surface text-sm text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-teal-500"
          />
          {globalSearch && (
            <button
              type="button"
              onClick={() => setGlobalSearch('')}
              aria-label={t.confirm.closeAria}
              className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 rounded text-slate-400 hover:text-slate-100 transition-colors"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>

        {gq && (
          <div className="rounded-xl bg-sky-surface overflow-hidden">
            <div className="px-4 py-2.5 border-b border-sky-border/70 text-xs font-semibold text-slate-400">
              {t.coop.globalSearchHeading(globalResults.length)}
            </div>
            {globalResults.length === 0 ? (
              <div className="px-4 py-4 text-sm text-slate-400">{t.coop.globalSearchEmpty}</div>
            ) : (
              <div className="divide-y divide-sky-border/70">
                {globalResults.map((hit) => (
                  <div
                    key={hit.itemKey}
                    className="px-4 py-3 flex flex-wrap items-center justify-between gap-3"
                  >
                    <div className="flex items-center gap-2.5 min-w-[180px]">
                      <ItemIcon itemId={hit.displayIconId} name={hit.displayName} rarity={hit.rarity} size="sm" />
                      <span className={`text-sm font-semibold text-slate-100`}>
                        {hit.displayName}
                      </span>
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5">
                      {hit.owners.map((owner) => (
                        <button
                          key={owner.key}
                          type="button"
                          disabled={!owner.uuid}
                          title={owner.tooltip}
                          onClick={() => {
                            if (owner.uuid) setSelectedUuid(owner.uuid);
                          }}
                          className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border text-xs tabular-nums transition-colors ${
                            owner.isSelf
                              ? 'bg-teal-500/10 border-teal-500/35 text-teal-200 cursor-default'
                              : owner.uuid === selectedMember.uuid
                                ? 'bg-sky-selected border-teal-500/40 text-slate-100'
                                : 'bg-sky-elevated border-transparent text-slate-200 hover:bg-sky-hover'
                          }`}
                        >
                          <span className="font-semibold">
                            {owner.username}
                            {owner.isSelf ? ` (${t.coop.youLabel})` : ''}
                          </span>
                          {owner.formattedQty && (
                            <span className="text-slate-300">{owner.formattedQty}</span>
                          )}
                          {owner.forgeQty > 0 && (
                            <span className="inline-flex items-center gap-1 text-amber-300 font-medium">
                              <Flame className="w-3 h-3" />
                              {t.coop.inForgeTag(owner.forgeQty)}
                            </span>
                          )}
                        </button>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </section>

      {/* Member Switcher + Compact HotM & Powder Strip */}
      <section className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <Users className="w-6 h-6 text-slate-400" aria-hidden="true" />
            <h2 className="text-2xl font-semibold text-slate-100">{t.coop.heading}</h2>
          </div>
          <span className="text-xs text-slate-400">
            {t.coop.syncedAtLabel}{' '}
            {new Date(selectedMember.syncedAt).toLocaleString(lang === 'en' ? 'en-US' : 'de-DE')}
          </span>
        </div>

        <div className="flex flex-wrap gap-2">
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
                onClick={() => setSelectedUuid(member.uuid)}
                className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl text-[15px] font-semibold border transition ${
                  isSelected
                    ? 'bg-sky-hover border-transparent text-white'
                    : 'bg-sky-surface border-transparent text-slate-300 hover:text-white hover:bg-sky-elevated'
                }`}
              >
                <span>{member.username}</span>
                <span
                  className={`px-2 py-0.5 rounded-full text-xs tabular-nums ${
                    freeSlots > 0
                      ? 'bg-emerald-500/20 text-emerald-300'
                      : 'bg-white/[0.07] text-slate-400'
                  }`}
                >
                  {t.coop.freeSlotsBadge(freeSlots)}
                </span>
              </button>
            );
          })}
        </div>

        <HotmPowderStrip stats={selectedMember.miningProfile} />
      </section>

      {/* 1. Active Forge Slots + Quick Forge */}
      <section className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <Flame className="w-5 h-5 text-slate-400" aria-hidden="true" />
            <h3 className="text-lg font-semibold text-slate-100">{t.coop.forgeSlotsTitle}</h3>
            <span className="px-2 py-0.5 rounded-md bg-sky-hover text-xs font-semibold text-slate-300 tabular-nums">
              {t.coop.forgeSlotsCount(selectedMember.activeForgeSlots.length, selectedMaxSlots)}
            </span>
          </div>
          {selectedMember.quickForgeLevel !== null && (
            <span className="px-3 py-1 rounded-lg bg-sky-surface border border-sky-border text-sm font-semibold text-teal-300 tabular-nums">
              {t.coop.quickForgeBadge(selectedMember.quickForgeLevel)}
            </span>
          )}
        </div>

        {selectedMember.activeForgeSlots.length === 0 ? (
          <div className="rounded-xl bg-sky-surface px-6 py-5 text-base text-slate-400">
            {t.coop.noActiveForge}
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 min-[1750px]:grid-cols-5 gap-3.5">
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
                onSelect={(s) =>
                  onSelectItem({
                    kind: 'forge',
                    itemId: s.itemId,
                    activeSlotId: s.id,
                    coopMemberUuid: selectedMember.uuid,
                  })
                }
              />
            ))}
          </div>
        )}
      </section>

      {/* 2. Mining Pets */}
      <section className="space-y-3">
        <div className="flex items-center gap-2.5">
          <PawPrint className="w-5 h-5 text-slate-400" aria-hidden="true" />
          <h3 className="text-lg font-semibold text-slate-100">{t.coop.petsTitle}</h3>
        </div>

        {selectedMember.pets.length === 0 ? (
          <div className="rounded-xl bg-sky-surface px-6 py-5 text-base text-slate-400">
            {t.coop.noMiningPets}
          </div>
        ) : (
          <div className="flex flex-wrap gap-2.5">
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
                  onClick={() =>
                    onSelectItem({
                      kind: 'pool',
                      itemId: petPoolKey,
                      tierId: pet.rarity,
                      coopMemberUuid: selectedMember.uuid,
                    })
                  }
                  className={`inline-flex items-center gap-3 px-4 py-2.5 rounded-xl border text-left transition ${
                    isSelected
                      ? 'bg-sky-selected border-teal-500/40'
                      : 'bg-sky-surface border-transparent hover:bg-sky-elevated'
                  }`}
                >
                  <ItemIcon itemId={pet.itemId} name={label} rarity={pet.rarity} size="sm" />
                  <span className={`text-[15px] font-semibold text-slate-100`}>{label}</span>
                  {pet.level !== null && (
                    <span className="text-xs px-2 py-0.5 rounded-md bg-sky-bg border border-sky-border text-slate-300 tabular-nums">
                      Lv. {pet.level}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        )}
      </section>

      {/* 3. Mining & Forge Storage (Unified compact grid, read-only) */}
      <section className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <Archive className="w-5 h-5 text-slate-400" aria-hidden="true" />
            <h3 className="text-lg font-semibold text-slate-100">{t.coop.storageTitle}</h3>
            {storageEntries.length > 0 && (
              <span className="px-2 py-0.5 rounded-md bg-sky-hover text-xs font-medium text-slate-400 tabular-nums">
                {t.pool.itemsCount(storageEntries.length)}
              </span>
            )}
          </div>

          <div className="relative w-56 sm:w-64 ml-auto">
            <Search className="w-4 h-4 text-slate-500 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={storageSearch}
              onChange={(e) => setStorageSearch(e.target.value)}
              placeholder={t.coop.storageSearchPlaceholder}
              className="w-full pl-10 pr-4 py-2 rounded-xl bg-sky-surface text-sm text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-teal-500"
            />
          </div>
        </div>

        {!selectedMember.inventoryApiEnabled && (
          <div className="flex items-start gap-2.5 rounded-xl bg-amber-500/10 border border-amber-500/30 px-4 py-3 text-sm text-amber-200">
            <Info className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{t.coop.inventoryApiOffNotice}</span>
          </div>
        )}

        {storageEntries.length === 0 ? (
          selectedMember.inventoryApiEnabled ? (
            <div className="rounded-xl bg-sky-surface px-6 py-6 text-base text-slate-400">
              {t.coop.emptyStorage}
            </div>
          ) : null
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 min-[1700px]:grid-cols-5 gap-2">
            {storageEntries.map((entry) => {
              const isSelected =
                selectedItem?.kind === entry.drawerKind &&
                selectedItem.itemId === entry.itemId &&
                selectedItem.coopMemberUuid === selectedMember.uuid;
              return (
                <button
                  key={entry.itemId}
                  type="button"
                  onClick={() =>
                    onSelectItem({
                      kind: entry.drawerKind,
                      itemId: entry.itemId,
                      tierId: entry.clickedTierId,
                      coopMemberUuid: selectedMember.uuid,
                    })
                  }
                  title={entry.tooltip}
                  className={`flex items-center justify-between gap-2.5 px-3 py-2 min-h-[46px] rounded-lg border text-left transition ${
                    isSelected
                      ? 'bg-sky-selected border-teal-500/40'
                      : 'bg-sky-surface border-transparent hover:bg-sky-elevated'
                  }`}
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <ItemIcon
                      itemId={entry.displayIconId}
                      name={entry.displayName}
                      rarity={entry.rarity}
                      size="sm"
                    />
                    <span className={`text-[14px] font-medium leading-snug break-words text-slate-100`}>
                      {entry.displayName}
                    </span>
                  </div>

                  <span className="text-[14px] font-semibold text-slate-200 tabular-nums shrink-0">
                    {entry.formattedQty}
                  </span>
                </button>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
