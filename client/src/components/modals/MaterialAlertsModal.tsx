import { useEffect, useMemo, useState } from 'react';
import { Bell, CheckCircle2, Gem, Package, Pickaxe, Plus, RotateCcw, Search, Trash2, X } from 'lucide-react';
import {
  COMPRESSION_FAMILIES,
  getItemOwnedQuantityInUnit,
  type ItemDefinition,
  type MaterialAlert,
  type MaterialAlertMode,
  type RecipeDefinition,
} from '@skyblock-tracker/shared';
import { useI18n } from '../../i18n/I18nContext';
import { RARITY_TEXT_CLASS } from '../../utils/rarity';
import { ItemIcon } from '../ItemIcon';

interface MaterialAlertsModalProps {
  open: boolean;
  alerts: MaterialAlert[];
  items: ItemDefinition[];
  recipes: RecipeDefinition[];
  inventoryPool: Record<string, number>;
  onCreateAlert: (body: { itemId: string; targetQty: number; mode: MaterialAlertMode }) => Promise<void>;
  onDeleteAlert: (id: string) => Promise<void>;
  onResetAlert: (id: string) => Promise<void>;
  onClose: () => void;
}

type AlertCategory = 'ore' | 'gemstone' | 'drop';

interface TierOption {
  id: string;
  label: string;
  itemId: string;
}

interface MaterialGroupEntry {
  key: string;
  category: AlertCategory;
  displayName: string;
  iconItemId: string;
  tiers: TierOption[];
}

export function MaterialAlertsModal({
  open,
  alerts,
  items,
  recipes,
  inventoryPool,
  onCreateAlert,
  onDeleteAlert,
  onResetAlert,
  onClose,
}: MaterialAlertsModalProps) {
  const { t, formatQty } = useI18n();
  const isElectron = Boolean(window.skyblockDesktop?.isElectron);

  const [query, setQuery] = useState('');
  const [category, setCategory] = useState<AlertCategory>('ore');
  const [selectedGroupKey, setSelectedGroupKey] = useState<string>('mithril');
  const [selectedItemId, setSelectedItemId] = useState<string>('mithril');
  const [amountInput, setAmountInput] = useState('');
  const [mode, setMode] = useState<MaterialAlertMode>('total');
  const [submitting, setSubmitting] = useState(false);

  const itemsById = useMemo(() => new Map(items.map((i) => [i.id, i])), [items]);
  const recipesById = useMemo(() => new Map(recipes.map((r) => [r.itemId, r])), [recipes]);

  // Strictly farmable/mineable materials: Ores (incl. Refined), Gemstones (incl. Perfect), and Drops.
  // Never includes Drills, Drill Parts, Armors, Equipment/Gear, or Pets.
  const materialGroups = useMemo<MaterialGroupEntry[]>(() => {
    const groups: MaterialGroupEntry[] = [];

    for (const fam of Object.values(COMPRESSION_FAMILIES)) {
      if (fam.category === 'ore') {
        const tiers: TierOption[] = fam.tiers
          .filter((tr) => itemsById.has(tr.itemId))
          .map((tr) => ({
            id: tr.id,
            label: tr.shortLabel === 'Ref' ? 'Refined' : tr.shortLabel === 'Ench' ? 'Enchanted' : tr.shortLabel,
            itemId: tr.itemId,
          }));
        if (tiers.length > 0) {
          groups.push({
            key: fam.id,
            category: 'ore',
            displayName: fam.displayName,
            iconItemId: tiers[0].itemId,
            tiers,
          });
        }
      } else if (fam.category === 'gemstone') {
        const tiers: TierOption[] = fam.tiers
          .filter((tr) => itemsById.has(tr.itemId))
          .map((tr) => ({
            id: tr.id,
            label: tr.shortLabel,
            itemId: tr.itemId,
          }));
        const perfectId = `perfect_${fam.id}_gemstone`;
        if (itemsById.has(perfectId)) {
          tiers.push({ id: 'perfect', label: 'Perfect', itemId: perfectId });
        }
        if (tiers.length > 0) {
          groups.push({
            key: fam.id,
            category: 'gemstone',
            displayName: fam.displayName.replace(/\s+Gemstone$/i, ''),
            iconItemId: tiers.find((tr) => tr.id === 'fine')?.itemId ?? tiers[0].itemId,
            tiers,
          });
        }
      }
    }

    for (const it of items) {
      if (it.category !== 'drop') continue;
      groups.push({
        key: it.id,
        category: 'drop',
        displayName: it.name,
        iconItemId: it.id,
        tiers: [{ id: 'base', label: 'Base', itemId: it.id }],
      });
    }

    return groups;
  }, [items, itemsById]);

  const groupsByCategory = useMemo(() => {
    return {
      ore: materialGroups.filter((g) => g.category === 'ore'),
      gemstone: materialGroups.filter((g) => g.category === 'gemstone'),
      drop: materialGroups.filter((g) => g.category === 'drop'),
    };
  }, [materialGroups]);

  // Flat searchable list of all farmable items across all tiers (for instant cross-tier search)
  const searchableItems = useMemo(() => {
    const list: Array<{ item: ItemDefinition; group: MaterialGroupEntry }> = [];
    const seen = new Set<string>();
    for (const group of materialGroups) {
      for (const tier of group.tiers) {
        if (seen.has(tier.itemId)) continue;
        const item = itemsById.get(tier.itemId);
        if (!item) continue;
        seen.add(tier.itemId);
        list.push({ item, group });
      }
    }
    return list;
  }, [materialGroups, itemsById]);

  const searchResults = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return [];
    return searchableItems
      .filter(({ item, group }) => {
        return (
          item.name.toLowerCase().includes(q) ||
          item.id.toLowerCase().includes(q) ||
          group.displayName.toLowerCase().includes(q)
        );
      })
      .sort((a, b) => {
        const aStarts = a.item.name.toLowerCase().startsWith(q) ? 0 : 1;
        const bStarts = b.item.name.toLowerCase().startsWith(q) ? 0 : 1;
        if (aStarts !== bStarts) return aStarts - bStarts;
        return a.item.name.localeCompare(b.item.name);
      })
      .slice(0, 10);
  }, [query, searchableItems]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !e.defaultPrevented) {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  const activeCategoryGroups = groupsByCategory[category];
  const activeGroup =
    materialGroups.find((g) => g.key === selectedGroupKey) ??
    activeCategoryGroups[0] ??
    materialGroups[0] ??
    null;

  const selectedItem =
    itemsById.get(selectedItemId) ??
    (activeGroup ? itemsById.get(activeGroup.tiers[0].itemId) : null) ??
    null;

  const selectedOwned = selectedItem
    ? getItemOwnedQuantityInUnit(selectedItem.id, inventoryPool, itemsById, recipesById)
    : 0;

  const parsedAmount = Number(amountInput.replace(/\s+/g, '').replace(',', '.'));
  const canSubmit = Boolean(selectedItem && Number.isFinite(parsedAmount) && parsedAmount > 0 && !submitting);

  const selectCategory = (nextCat: AlertCategory) => {
    setCategory(nextCat);
    const firstGroup = groupsByCategory[nextCat][0];
    if (firstGroup) {
      setSelectedGroupKey(firstGroup.key);
      setSelectedItemId(firstGroup.tiers[0].itemId);
    }
  };

  const selectGroup = (group: MaterialGroupEntry) => {
    setCategory(group.category);
    setSelectedGroupKey(group.key);
    setSelectedItemId(group.tiers[0].itemId);
  };

  const selectSearchHit = (item: ItemDefinition, group: MaterialGroupEntry) => {
    setCategory(group.category);
    setSelectedGroupKey(group.key);
    setSelectedItemId(item.id);
    setQuery('');
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canSubmit || !selectedItem) return;
    setSubmitting(true);
    try {
      await onCreateAlert({
        itemId: selectedItem.id,
        targetQty: parsedAmount,
        mode,
      });
      setAmountInput('');
    } finally {
      setSubmitting(false);
    }
  };

  const categoryTabs: Array<{ id: AlertCategory; label: string; icon: typeof Pickaxe }> = [
    { id: 'ore', label: t.alerts.categories.ore, icon: Pickaxe },
    { id: 'gemstone', label: t.alerts.categories.gemstone, icon: Gem },
    { id: 'drop', label: t.alerts.categories.drop, icon: Package },
  ];

  return (
    <div
      className={`fixed inset-x-0 bottom-0 ${isElectron ? 'top-[56px]' : 'top-0'} z-40 flex items-center justify-center bg-black/70 backdrop-blur-sm p-3 sm:p-4 electron-no-drag`}
      onClick={onClose}
    >
      <div
        className="w-full max-w-2xl max-h-full flex flex-col rounded-2xl border border-sky-border bg-sky-surface shadow-2xl overflow-hidden electron-no-drag"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-3.5 border-b border-sky-border shrink-0">
          <div className="flex items-center gap-2.5">
            <Bell className="w-4 h-4 text-amber-400" />
            <h3 className="text-base font-semibold text-slate-100">{t.alerts.title}</h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={t.confirm.closeAria}
            className="text-slate-400 hover:text-slate-200 p-1.5 rounded-md hover:bg-white/5"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="p-5 space-y-5 flex-1 min-h-0 overflow-y-auto">
          <form
            onSubmit={(e) => void handleSubmit(e)}
            className="rounded-xl bg-sky-bg border border-sky-border p-4 space-y-3.5"
          >
            {/* 1. Search bar (cross-tier instant selection) */}
            <div className="space-y-2">
              <div className="relative">
                <Search className="w-4 h-4 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder={t.alerts.itemPlaceholder}
                  className="w-full pl-9 pr-8 py-2 rounded-lg bg-sky-surface border border-white/[0.09] text-sm text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-teal-500"
                />
                {query && (
                  <button
                    type="button"
                    onClick={() => setQuery('')}
                    aria-label={t.confirm.closeAria}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-500 hover:text-slate-200"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>

              {/* Direct search matches when searching */}
              {query.trim().length > 0 && (
                <div className="flex flex-wrap gap-1.5">
                  {searchResults.map(({ item, group }) => {
                    const active = item.id === selectedItem?.id;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => selectSearchHit(item, group)}
                        className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border text-xs font-medium transition ${
                          active
                            ? 'bg-teal-500/20 border-teal-500/50 text-teal-100'
                            : 'bg-sky-surface border-sky-border text-slate-300 hover:border-sky-border-strong'
                        }`}
                      >
                        <ItemIcon itemId={item.id} name={item.name} rarity={item.rarity} size="sm" />
                        <span className={RARITY_TEXT_CLASS[item.rarity]}>{item.name}</span>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            {/* 2. Category Tabs + Material Picker (shown when not filtering by search) */}
            {query.trim().length === 0 && (
              <div className="space-y-2.5">
                <div className="grid grid-cols-3 gap-1.5 p-1 rounded-xl bg-sky-surface border border-sky-border">
                  {categoryTabs.map((tabItem) => {
                    const Icon = tabItem.icon;
                    const active = category === tabItem.id;
                    return (
                      <button
                        key={tabItem.id}
                        type="button"
                        onClick={() => selectCategory(tabItem.id)}
                        className={`inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition ${
                          active
                            ? 'bg-teal-500/20 text-teal-200 border border-teal-500/40'
                            : 'text-slate-400 hover:text-slate-200 border border-transparent'
                        }`}
                      >
                        <Icon className="w-3.5 h-3.5" />
                        <span>{tabItem.label}</span>
                      </button>
                    );
                  })}
                </div>

                {/* Material grid for selected category */}
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5 max-h-[168px] overflow-y-auto pr-0.5">
                  {activeCategoryGroups.map((group) => {
                    const isSelected = activeGroup?.key === group.key;
                    const previewItem = itemsById.get(group.iconItemId);
                    return (
                      <button
                        key={group.key}
                        type="button"
                        onClick={() => selectGroup(group)}
                        className={`flex items-center gap-2 px-2.5 py-1.5 rounded-lg border text-left transition min-w-0 ${
                          isSelected
                            ? 'bg-teal-500/15 border-teal-500/50 text-teal-100'
                            : 'bg-sky-surface border-sky-border text-slate-300 hover:border-sky-border-strong'
                        }`}
                      >
                        <ItemIcon
                          itemId={group.iconItemId}
                          name={group.displayName}
                          rarity={previewItem?.rarity ?? 'common'}
                          size="sm"
                        />
                        <span className="text-xs font-semibold truncate">{group.displayName}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {/* 3. Tier Selector directly below material picker (for Ores & Gemstones with multiple stages) */}
            {activeGroup && activeGroup.tiers.length > 1 && (
              <div className="flex flex-wrap items-center gap-1.5 pt-1 border-t border-sky-border">
                <span className="text-xs font-medium text-slate-400 mr-1">{t.alerts.tierLabel}:</span>
                {activeGroup.tiers.map((tier) => {
                  const tierItem = itemsById.get(tier.itemId);
                  const active = selectedItem?.id === tier.itemId;
                  return (
                    <button
                      key={tier.itemId}
                      type="button"
                      onClick={() => setSelectedItemId(tier.itemId)}
                      className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border text-xs font-semibold transition ${
                        active
                          ? tier.id === 'refined' || tier.id === 'perfect'
                            ? 'bg-amber-500/20 border-amber-500/50 text-amber-200'
                            : 'bg-teal-500/20 border-teal-500/50 text-teal-200'
                          : 'bg-sky-surface border-sky-border text-slate-300 hover:border-sky-border-strong'
                      }`}
                    >
                      <ItemIcon
                        itemId={tier.itemId}
                        name={tierItem?.name ?? tier.label}
                        rarity={tierItem?.rarity ?? 'common'}
                        size="sm"
                      />
                      <span>{tier.label}</span>
                    </button>
                  );
                })}
              </div>
            )}

            {/* Selected item + live stock preview */}
            {selectedItem && (
              <div className="flex items-center justify-between gap-2 px-3 py-2 rounded-lg bg-sky-surface border border-sky-border">
                <div className="flex items-center gap-2.5 min-w-0">
                  <ItemIcon itemId={selectedItem.id} name={selectedItem.name} rarity={selectedItem.rarity} size="sm" />
                  <span className={`text-sm font-semibold truncate ${RARITY_TEXT_CLASS[selectedItem.rarity]}`}>
                    {selectedItem.name}
                  </span>
                </div>
                <span className="text-xs text-slate-400 tabular-nums shrink-0">
                  {t.alerts.currentStock(formatQty(selectedOwned, 1))}
                </span>
              </div>
            )}

            {/* 4. Mode toggle (Total vs From now) */}
            <div className="grid grid-cols-2 gap-2">
              {([
                ['total', t.alerts.modeTotal, t.alerts.modeTotalHint],
                ['delta', t.alerts.modeDelta, t.alerts.modeDeltaHint],
              ] as const).map(([m, label, hint]) => {
                const active = mode === m;
                return (
                  <button
                    key={m}
                    type="button"
                    onClick={() => setMode(m)}
                    title={hint}
                    className={`px-3 py-2 rounded-lg border text-left transition ${
                      active
                        ? 'bg-amber-500/15 border-amber-500/50 text-amber-200'
                        : 'bg-sky-surface border-sky-border text-slate-300 hover:border-sky-border-strong'
                    }`}
                  >
                    <div className="text-xs font-semibold">{label}</div>
                    <div className="text-[11px] text-slate-400 leading-tight mt-0.5 line-clamp-1">{hint}</div>
                  </button>
                );
              })}
            </div>

            {/* 5. Amount + Submit */}
            <div className="flex items-center gap-2">
              <input
                type="number"
                min="0"
                step="any"
                value={amountInput}
                onChange={(e) => setAmountInput(e.target.value)}
                placeholder={t.alerts.amountPlaceholder}
                className="flex-1 px-3 py-2 rounded-lg bg-sky-surface border border-white/[0.09] text-sm text-slate-100 placeholder:text-slate-500 tabular-nums focus:outline-none focus:border-teal-500"
              />
              <button
                type="submit"
                disabled={!canSubmit}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-sm font-semibold bg-amber-600 hover:bg-amber-500 disabled:opacity-40 text-accent-on transition shrink-0"
              >
                <Plus className="w-4 h-4" />
                {t.alerts.addBtn}
              </button>
            </div>
          </form>

          {/* Active & Reached Alerts List */}
          {alerts.length === 0 ? (
            <div className="rounded-xl bg-sky-bg/60 border border-dashed border-sky-border px-4 py-6 text-center text-sm text-slate-500">
              {t.alerts.emptyText}
            </div>
          ) : (
            <div className="space-y-2">
              {alerts.map((alert) => {
                const item = itemsById.get(alert.itemId);
                const name = item?.name ?? alert.itemId;
                const rarity = item?.rarity ?? 'common';
                const currentOwned = getItemOwnedQuantityInUnit(alert.itemId, inventoryPool, itemsById, recipesById);
                const progressValue =
                  alert.mode === 'delta' ? Math.max(0, currentOwned - alert.baselineQty) : currentOwned;
                const pct = alert.targetQty > 0 ? Math.min(100, (progressValue / alert.targetQty) * 100) : 100;
                const isReached = alert.notified || progressValue >= alert.targetQty - 1e-6;

                return (
                  <div
                    key={alert.id}
                    className={`rounded-xl border px-4 py-3 space-y-2 ${
                      isReached
                        ? 'bg-emerald-500/[0.07] border-emerald-500/40'
                        : 'bg-sky-bg border-sky-border'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-3">
                      <div className="flex items-center gap-2.5 min-w-0">
                        <ItemIcon itemId={alert.itemId} name={name} rarity={rarity} size="sm" />
                        <div className="min-w-0">
                          <div className="flex items-center gap-2">
                            <span className={`text-sm font-semibold truncate ${RARITY_TEXT_CLASS[rarity]}`}>
                              {name}
                            </span>
                            <span
                              className={`px-1.5 py-0.5 rounded text-[11px] font-semibold shrink-0 ${
                                isReached
                                  ? 'bg-emerald-500/20 text-emerald-300'
                                  : 'bg-amber-500/15 text-amber-200'
                              }`}
                            >
                              {isReached
                                ? t.alerts.reachedBadge
                                : alert.mode === 'delta'
                                  ? t.alerts.modeDelta
                                  : t.alerts.modeTotal}
                            </span>
                          </div>
                          <div className="text-xs text-slate-400 tabular-nums mt-0.5">
                            {alert.mode === 'delta' ? '+' : ''}
                            {formatQty(Math.min(progressValue, alert.targetQty), 1)} /{' '}
                            {alert.mode === 'delta' ? '+' : ''}
                            {formatQty(alert.targetQty, 1)}
                          </div>
                        </div>
                      </div>

                      <div className="flex items-center gap-1 shrink-0">
                        {isReached && <CheckCircle2 className="w-4 h-4 text-emerald-400 mr-1" />}
                        <button
                          type="button"
                          onClick={() => void onResetAlert(alert.id)}
                          title={t.alerts.resetTitle}
                          aria-label={t.alerts.resetTitle}
                          className="p-1.5 rounded-lg text-slate-400 hover:text-teal-300 hover:bg-white/[0.05] transition"
                        >
                          <RotateCcw className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => void onDeleteAlert(alert.id)}
                          title={t.alerts.deleteTitle}
                          aria-label={t.alerts.deleteTitle}
                          className="p-1.5 rounded-lg text-slate-400 hover:text-rose-400 hover:bg-white/[0.05] transition"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>

                    <div className="h-1.5 rounded-full bg-sky-hover overflow-hidden">
                      <div
                        className={`h-full transition-all duration-300 ${
                          isReached ? 'bg-emerald-400' : 'bg-amber-400'
                        }`}
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
