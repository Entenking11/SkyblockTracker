import { useMemo, useState, type ReactNode } from 'react';
import { ChevronDown, ChevronRight, Hammer, Pickaxe, Search } from 'lucide-react';
import { EmptyState } from './EmptyState';
import {
  formatCompactNumber,
  formatMultiTierBreakdown,
  formatWholeTierAmount,
  isPowderItemId,
  parsePetPoolKey,
  pickBestReadableTier,
  type ForgeStepNeed,
  type ItemCategory,
  type ItemDefinition,
  type RawMaterialNeed,
} from '@skyblock-tracker/shared';
import { useI18n } from '../i18n/I18nContext';
import type { DrawerSelection } from './ItemDetailDrawer';
import { MinimalItemRow } from './MinimalItemRow';

type NeedsStep = 'mine' | 'forge';

interface MaterialListViewProps {
  items: ItemDefinition[];
  rawMaterials: RawMaterialNeed[];
  forgeSteps: ForgeStepNeed[];
  selectedItem: DrawerSelection | null;
  onSelectItem: (sel: DrawerSelection) => void;
}

const DONE_EPSILON = 0.001;

/**
 * "Was noch fehlt": everything the active goals still need, in the order you get it —
 * first mine the raw materials, then forge the parts. Finished rows collapse at the bottom.
 */
export function MaterialListView({ items, rawMaterials, forgeSteps, selectedItem, onSelectItem }: MaterialListViewProps) {
  const { lang, t, formatQty } = useI18n();
  const [step, setStep] = useState<NeedsStep>('mine');
  const [search, setSearch] = useState('');
  const [collapsedCats, setCollapsedCats] = useState<Record<string, boolean>>({});
  const [showDone, setShowDone] = useState(false);

  const itemsById = useMemo(() => new Map(items.map((i) => [i.id, i])), [items]);
  const q = search.trim().toLowerCase();

  const openRaw = rawMaterials.filter((m) => m.missingBase > DONE_EPSILON);
  const openForge = forgeSteps.filter((s) => s.remainingToForge > 0);

  const rawRows = useMemo(
    () =>
      rawMaterials
        .map((mat) => {
          const parsedPet = parsePetPoolKey(mat.itemId);
          const fam = mat.compressionFamily;
          // Show the tier you actually mine; forged tiers (Refined …) belong to step 2.
          const preferredTier =
            fam && mat.preferredTierId
              ? fam.tiers.find((tier) => tier.id === mat.preferredTierId && !tier.isForgedEquivalent) ?? null
              : null;
          const bestTier =
            preferredTier ?? (fam ? pickBestReadableTier(fam.id, mat.requiredBase, mat.effectiveOwnedBase) : null);
          const tierBase = bestTier?.baseUnits ?? 1;
          const name = bestTier?.label ?? mat.item.name;
          const iconId = parsedPet ? parsedPet.itemId : (bestTier?.itemId ?? mat.itemId);
          const isPowder = isPowderItemId(mat.itemId);
          const fmt = (base: number, mode: 'floor' | 'ceil') =>
            isPowder ? formatCompactNumber(base, lang) : formatWholeTierAmount(base, tierBase, lang, mode).formatted;
          return {
            key: mat.itemId,
            category: mat.category,
            done: mat.missingBase <= DONE_EPSILON,
            name,
            iconId,
            rarity: itemsById.get(iconId)?.rarity ?? mat.item.rarity,
            progressPct: mat.progressPct,
            owned: fmt(mat.effectiveOwnedBase, 'floor'),
            required: fmt(mat.requiredBase, 'ceil'),
            tooltip: t.materials.multiTierTooltip(
              formatMultiTierBreakdown(mat.effectiveOwnedBase, fam, lang, name),
              formatMultiTierBreakdown(mat.requiredBase, fam, lang, name)
            ),
            selection: { kind: 'raw', itemId: mat.itemId, tierId: parsedPet ? parsedPet.rarity : (bestTier?.id ?? null) } as DrawerSelection,
            selected: selectedItem?.kind === 'raw' && selectedItem.itemId === mat.itemId,
            matches: !q || name.toLowerCase().includes(q) || mat.item.name.toLowerCase().includes(q),
          };
        })
        .filter((row) => row.matches),
    [rawMaterials, itemsById, lang, t, selectedItem, q]
  );

  const forgeRows = useMemo(
    () =>
      forgeSteps
        .filter((s) => !q || s.item.name.toLowerCase().includes(q))
        .map((s) => {
          const covered = s.owned + s.inForge;
          return {
            key: s.itemId,
            done: s.remainingToForge === 0,
            name: s.item.name,
            iconId: s.itemId,
            rarity: s.item.rarity,
            progressPct: s.required > 0 ? Math.min(100, (covered / s.required) * 100) : 100,
            owned: formatQty(covered, 0),
            required: formatQty(s.required, 0),
            selection: { kind: 'forge', itemId: s.itemId } as DrawerSelection,
            selected: selectedItem?.kind === 'forge' && selectedItem.itemId === s.itemId,
          };
        }),
    [forgeSteps, q, formatQty, t, selectedItem]
  );

  const renderRow = (row: (typeof forgeRows)[number] & { tooltip?: string }) => (
    <MinimalItemRow
      key={row.key}
      iconItemId={row.iconId}
      name={row.name}
      rarity={row.rarity}
      progressPct={row.progressPct}
      ownedLabel={row.owned}
      requiredLabel={row.required}
      amountTitle={row.tooltip}
      accent={step === 'forge' ? 'amber' : 'teal'}
      selected={row.selected}
      onClick={() => onSelectItem(row.selection)}
    />
  );

  const rows = step === 'mine' ? rawRows : forgeRows;
  const openRows = rows.filter((r) => !r.done);
  const doneRows = rows.filter((r) => r.done);

  let body: ReactNode;
  if (rows.length === 0) {
    body = (
      q ? (
        <div className="px-6 py-10 flex flex-col items-center gap-4 text-center text-base text-slate-300">
          <span>{t.materials.noRawMatches}</span>
          <button type="button" onClick={() => setSearch('')} className="btn-subtle">
            {t.materials.resetFilters}
          </button>
        </div>
      ) : (
        <EmptyState
          art="done"
          variant="quiet"
          className="m-3"
          title={step === 'mine' ? t.empty.mineDoneTitle : t.empty.forgeDoneTitle}
          text={step === 'mine' ? t.materials.emptyMine : t.materials.emptyForge}
          action={
            step === 'mine' && forgeRows.length > 0 ? (
              <button type="button" onClick={() => setStep('forge')} className="btn-subtle">
                {t.empty.showForgeList}
              </button>
            ) : undefined
          }
        />
      )
    );
  } else {
    const grouped =
      step === 'mine'
        ? [...rawRows.filter((r) => !r.done).reduce((map, row) => {
            const arr = map.get(row.category) ?? [];
            arr.push(row);
            return map.set(row.category, arr);
          }, new Map<ItemCategory, typeof rawRows>())]
        : null;

    body = (
      <div className="space-y-4">
        {openRows.length === 0 && (
          <p className="px-3 pt-3 text-sm text-emerald-300">
            {step === 'mine' ? t.materials.allDoneMine : t.materials.allDoneForge}
          </p>
        )}

        {grouped
          ? grouped.map(([category, catRows]) => {
              const isCollapsed = Boolean(collapsedCats[category]);
              return (
                <div key={category}>
                  <button
                    type="button"
                    aria-expanded={!isCollapsed}
                    onClick={() => setCollapsedCats((prev) => ({ ...prev, [category]: !prev[category] }))}
                    className="w-full h-9 px-3 rounded-lg flex items-center justify-between text-sm font-semibold text-slate-300 hover:text-white hover:bg-sky-elevated transition-colors duration-150"
                  >
                    <span className="flex items-center gap-2">
                      {isCollapsed ? (
                        <ChevronRight className="w-4 h-4 text-slate-400" aria-hidden="true" />
                      ) : (
                        <ChevronDown className="w-4 h-4 text-slate-400" aria-hidden="true" />
                      )}
                      {t.materials.categories[category] ?? category}
                    </span>
                    <span className="text-xs font-medium text-slate-400 tabular-nums">
                      {t.materials.openCountLabel(catRows.length)}
                    </span>
                  </button>
                  {!isCollapsed && <div className="mt-0.5 divide-y divide-sky-border/70">{catRows.map(renderRow)}</div>}
                </div>
              );
            })
          : openRows.length > 0 && <div className="divide-y divide-sky-border/70">{openRows.map(renderRow)}</div>}

        {doneRows.length > 0 && (
          <div>
            <button
              type="button"
              aria-expanded={showDone}
              onClick={() => setShowDone((v) => !v)}
              className="w-full h-9 px-3 rounded-lg flex items-center gap-2 text-sm font-medium text-slate-400 hover:text-white hover:bg-sky-elevated transition-colors duration-150"
            >
              {showDone ? <ChevronDown className="w-4 h-4" aria-hidden="true" /> : <ChevronRight className="w-4 h-4" aria-hidden="true" />}
              {t.materials.doneSection(doneRows.length)}
            </button>
            {showDone && <div className="mt-0.5 divide-y divide-sky-border/70">{doneRows.map(renderRow)}</div>}
          </div>
        )}
      </div>
    );
  }

  const steps: Array<{ id: NeedsStep; label: string; hint: string; icon: typeof Pickaxe; open: number }> = [
    { id: 'mine', label: t.materials.stepMine, hint: t.materials.stepMineHint, icon: Pickaxe, open: openRaw.length },
    { id: 'forge', label: t.materials.stepForge, hint: t.materials.stepForgeHint, icon: Hammer, open: openForge.length },
  ];

  return (
    <section className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-2xl font-semibold text-slate-100">{t.materials.needsHeading}</h2>
        <div className="relative w-56">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" aria-hidden="true" />
          <input
            type="search"
            data-tab-search="true"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={t.materials.searchPlaceholder}
            aria-label={t.materials.searchPlaceholder}
            className="w-full h-9 pl-9 pr-3 rounded-lg bg-sky-surface text-sm text-slate-100 placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-teal-500/60"
          />
        </div>
      </div>

      <div className="panel p-1.5">
        {/* The two steps of every goal, in order: mine first, then forge. */}
        <div className="grid grid-cols-2 gap-1.5" role="tablist" aria-label={t.materials.needsHeading}>
          {steps.map((s) => {
            const Icon = s.icon;
            const active = s.id === step;
            return (
              <button
                key={s.id}
                type="button"
                role="tab"
                aria-selected={active}
                title={s.hint}
                onClick={() => {
                  setStep(s.id);
                  setShowDone(false);
                }}
                className={`text-left px-4 py-3 rounded-lg transition-colors duration-150 ${
                  active ? 'bg-sky-elevated' : 'hover:bg-sky-elevated/60'
                }`}
              >
                <span className="flex items-center gap-2.5">
                  <Icon className={`w-4 h-4 ${active ? 'text-teal-300' : 'text-slate-400'}`} aria-hidden="true" />
                  <span className={`text-[15px] font-semibold ${active ? 'text-white' : 'text-slate-300'}`}>{s.label}</span>
                  <span
                    className={`ml-auto text-xs font-medium tabular-nums ${s.open === 0 ? 'text-emerald-300' : 'text-slate-400'}`}
                  >
                    {s.open === 0 ? t.materials.doneLabel : t.materials.openCountLabel(s.open)}
                  </span>
                </span>
              </button>
            );
          })}
        </div>

        <div className="pt-2">{body}</div>
      </div>
    </section>
  );
}
