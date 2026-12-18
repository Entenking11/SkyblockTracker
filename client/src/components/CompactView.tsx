import { useMemo } from 'react';
import {
  formatCompactNumber,
  formatWholeTierAmount,
  isPowderItemId,
  parsePetPoolKey,
  pickBestReadableTier,
  type ActiveForgeSlot,
  type CalculationResult,
  type DailySnapshot,
  type ItemDefinition,
} from '@skyblock-tracker/shared';
import { Plus } from 'lucide-react';
import { useI18n } from '../i18n/I18nContext';
import { EmptyState } from './EmptyState';
import { ForgeSlotCard } from './ForgeSlotCard';
import { ItemIcon } from './ItemIcon';
import { ProgressHistory } from './ProgressHistory';

const TOP_MISSING = 5;

interface CompactViewProps {
  calculation: CalculationResult;
  items: ItemDefinition[];
  slots: ActiveForgeSlot[];
  unlockedSlots: number;
  history?: DailySnapshot[];
  onOpenAddGoal: () => void;
}

/** Everything important on one narrow screen: progress, what is missing most, Forge timers. */
export function CompactView({ calculation, items, slots, unlockedSlots, history, onOpenAddGoal }: CompactViewProps) {
  const { lang, t } = useI18n();
  const itemsById = useMemo(() => new Map(items.map((i) => [i.id, i])), [items]);
  const kpis = calculation.kpis;
  const hasGoals = kpis.activeGoalsCount > 0;
  const pct = hasGoals ? Math.min(100, Math.max(0, kpis.overallProgressPct)) : 0;

  const topMissing = useMemo(
    () =>
      calculation.rawMaterials
        .filter((m) => m.missingBase > 0.001)
        .sort((a, b) => a.progressPct - b.progressPct)
        .slice(0, TOP_MISSING)
        .map((mat) => {
          const pet = parsePetPoolKey(mat.itemId);
          const fam = mat.compressionFamily;
          const tier =
            (fam && mat.preferredTierId
              ? fam.tiers.find((x) => x.id === mat.preferredTierId && !x.isForgedEquivalent)
              : null) ?? (fam ? pickBestReadableTier(fam.id, mat.requiredBase, mat.effectiveOwnedBase) : null);
          const base = tier?.baseUnits ?? 1;
          const iconId = pet ? pet.itemId : (tier?.itemId ?? mat.itemId);
          const powder = isPowderItemId(mat.itemId);
          const fmt = (v: number, mode: 'floor' | 'ceil') =>
            powder ? formatCompactNumber(v, lang) : formatWholeTierAmount(v, base, lang, mode).formatted;
          return {
            key: mat.itemId,
            name: tier?.label ?? mat.item.name,
            iconId,
            rarity: itemsById.get(iconId)?.rarity ?? mat.item.rarity,
            pct: mat.progressPct,
            text: `${fmt(mat.effectiveOwnedBase, 'floor')} / ${fmt(mat.requiredBase, 'ceil')}`,
          };
        }),
    [calculation.rawMaterials, itemsById, lang]
  );

  const sortedSlots = [...slots].sort((a, b) => a.endsAt - b.endsAt);

  return (
    <div className="space-y-5">
      <section className="panel px-5 py-4">
        <div className="flex items-baseline justify-between gap-3">
          <span className="label-muted">{t.kpi.progress}</span>
          <span className="font-display text-2xl font-semibold text-slate-100 tabular-nums">
            {hasGoals ? `${(Math.round(pct * 10) / 10).toLocaleString(lang === 'en' ? 'en-US' : 'de-DE')} %` : '–'}
          </span>
        </div>
        <div className="mt-2 h-1.5 rounded-full bg-sky-hover overflow-hidden">
          <div className={`h-full rounded-full ${pct >= 99.99 ? 'bg-emerald-400' : 'bg-teal-400'}`} style={{ width: `${pct}%` }} />
        </div>
        {hasGoals && history && <ProgressHistory history={history} />}
      </section>

      <section className="space-y-2">
        <h2 className="text-base font-semibold text-slate-100">{t.compact.missingHeading}</h2>
        {!hasGoals ? (
          <EmptyState
            art="goals"
            title={t.empty.goalsTitle}
            action={
              <button type="button" onClick={onOpenAddGoal} className="btn-primary">
                <Plus className="w-4 h-4" aria-hidden="true" />
                {t.goals.addGoalButton}
              </button>
            }
          />
        ) : topMissing.length === 0 ? (
          <EmptyState art="done" variant="quiet" title={t.empty.mineDoneTitle} />
        ) : (
          <div className="panel p-1.5">
            {topMissing.map((row) => (
              <div key={row.key} className="flex items-center gap-3 px-2.5 py-2">
                <ItemIcon itemId={row.iconId} name={row.name} rarity={row.rarity} size="sm" />
                <div className="min-w-0 flex-1">
                  <div className="flex items-baseline justify-between gap-2">
                    <span className="text-sm font-medium text-slate-100 truncate">{row.name}</span>
                    <span className="text-xs text-slate-400 tabular-nums whitespace-nowrap">{row.text}</span>
                  </div>
                  <div className="mt-1 h-1 rounded-full bg-sky-hover overflow-hidden">
                    <div className="h-full rounded-full bg-teal-400/80" style={{ width: `${row.pct}%` }} />
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      <section className="space-y-2">
        <h2 className="text-base font-semibold text-slate-100">{t.forge.slotsHeading(slots.length, unlockedSlots)}</h2>
        {sortedSlots.length === 0 ? (
          <EmptyState art="forge" variant="quiet" title={t.empty.forgeTitle} />
        ) : (
          <div className="space-y-2">
            {sortedSlots.map((slot) => (
              <ForgeSlotCard key={slot.id} slot={slot} item={itemsById.get(slot.itemId)} readOnly compact />
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
