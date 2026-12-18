import { useState } from 'react';
import { ChevronDown, Mountain, Sparkles } from 'lucide-react';
import { formatCompactNumber, type MiningProfileStats, type PowderStat } from '@skyblock-tracker/shared';
import { useI18n } from '../i18n/I18nContext';
import { HotmPlanner } from './HotmPlanner';

interface HotmPowderStripProps {
  stats?: MiningProfileStats | null;
}

function PowderBadge({
  label,
  stat,
  dotClass,
  lang,
  tooltipFn,
}: {
  label: string;
  stat: PowderStat;
  dotClass: string;
  lang: 'de' | 'en';
  tooltipFn: (name: string, avail: string, total: string) => string;
}) {
  const locale = lang === 'en' ? 'en-US' : 'de-DE';
  const compact = formatCompactNumber(stat.available, lang);
  const availExact = stat.available.toLocaleString(locale);
  const totalExact = stat.total.toLocaleString(locale);

  return (
    <span
      title={tooltipFn(label, availExact, totalExact)}
      className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-sky-elevated text-xs font-medium text-slate-200 tabular-nums"
    >
      <span className={`w-2 h-2 rounded-full shrink-0 ${dotClass}`} />
      <span className="text-slate-400">{label}</span>
      <span className="font-semibold text-slate-100">{compact}</span>
    </span>
  );
}

/**
 * Slim, unobtrusive status bar displaying HotM level (plus CotM) and Mithril / Gemstone / Glacite powder.
 */
export function HotmPowderStrip({ stats }: HotmPowderStripProps) {
  const { lang, t } = useI18n();
  const [plannerOpen, setPlannerOpen] = useState(() => localStorage.getItem('skyblock_hotm_planner_open_v1') === '1');
  if (!stats) return null;

  const hasHotm = stats.hotmLevel !== null && stats.hotmLevel > 0;
  const hasPotm = stats.potmLevel !== null && stats.potmLevel > 0;
  const hasAnyPowder = Boolean(stats.mithrilPowder || stats.gemstonePowder || stats.glacitePowder);

  if (!hasHotm && !hasPotm && !hasAnyPowder) {
    return null;
  }

  const togglePlanner = () => {
    setPlannerOpen((open) => {
      localStorage.setItem('skyblock_hotm_planner_open_v1', open ? '0' : '1');
      return !open;
    });
  };

  return (
    <div className="space-y-2">
    <div className="flex flex-wrap items-center gap-2 px-3.5 py-2 rounded-xl bg-sky-surface">
      {hasHotm && (
        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-teal-500/15 border border-teal-500/30 text-xs font-semibold text-teal-200 tabular-nums">
          <Mountain className="w-3.5 h-3.5 text-teal-400" />
          {t.pool.hotmBadge(stats.hotmLevel!)}
        </span>
      )}

      {hasPotm && (
        <span className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-sky-elevated text-xs font-medium text-purple-200 tabular-nums">
          <Sparkles className="w-3 h-3 text-purple-400" />
          {t.pool.potmBadge(stats.potmLevel!)}
        </span>
      )}

      {hasAnyPowder && (hasHotm || hasPotm) && <div className="h-4 w-px bg-white/[0.08] mx-0.5 hidden sm:block" />}

      {stats.mithrilPowder && (
        <PowderBadge
          label={t.pool.mithrilPowder}
          stat={stats.mithrilPowder}
          dotClass="bg-emerald-400"
          lang={lang}
          tooltipFn={t.pool.powderTooltip}
        />
      )}
      {stats.gemstonePowder && (
        <PowderBadge
          label={t.pool.gemstonePowder}
          stat={stats.gemstonePowder}
          dotClass="bg-fuchsia-400"
          lang={lang}
          tooltipFn={t.pool.powderTooltip}
        />
      )}
      {stats.glacitePowder && (
        <PowderBadge
          label={t.pool.glacitePowder}
          stat={stats.glacitePowder}
          dotClass="bg-sky-400"
          lang={lang}
          tooltipFn={t.pool.powderTooltip}
        />
      )}

      <button
        type="button"
        onClick={togglePlanner}
        aria-expanded={plannerOpen}
        className="ml-auto inline-flex items-center gap-1 h-7 px-2 rounded-md text-xs font-medium text-slate-400 hover:text-slate-100 hover:bg-sky-hover transition-colors duration-150"
      >
        {t.hotmPlanner.toggle}
        <ChevronDown className={`w-3.5 h-3.5 transition-transform ${plannerOpen ? 'rotate-180' : ''}`} aria-hidden="true" />
      </button>
    </div>
    {plannerOpen && <HotmPlanner stats={stats} />}
    </div>
  );
}
