import type { CalculationKPIs, DailySnapshot } from '@skyblock-tracker/shared';
import { useI18n } from '../i18n/I18nContext';
import { ProgressHistory } from './ProgressHistory';

interface KpiBarProps {
  kpis: CalculationKPIs;
  onJumpToForge?: () => void;
  /** Hidden while a single goal is focused: the history covers all active goals. */
  history?: DailySnapshot[];
}

/** One quiet strip with the three numbers that matter; no card chrome per number. */
export function KpiBar({ kpis, onJumpToForge, history }: KpiBarProps) {
  const { lang, t, formatDur } = useI18n();
  const hasGoals = kpis.activeGoalsCount > 0;
  const pct = hasGoals ? Math.min(100, Math.max(0, kpis.overallProgressPct)) : 0;
  const progressDisplay = hasGoals
    ? `${(Math.round(pct * 10) / 10).toLocaleString(lang === 'en' ? 'en-US' : 'de-DE')} %`
    : '–';
  const isComplete = hasGoals && pct >= 99.99;

  return (
    <div className="panel grid grid-cols-1 sm:grid-cols-[minmax(0,2fr)_minmax(0,1fr)_minmax(0,1fr)] gap-x-8 gap-y-4 px-6 py-5">
      <div className="min-w-0">
        <div className="label-muted">{t.kpi.progress}</div>
        <div className="mt-1 flex items-center gap-4">
          <span className="font-display text-[28px] leading-none font-semibold text-slate-100 tabular-nums">
            {progressDisplay}
          </span>
          <div
            className="flex-1 h-1.5 rounded-full bg-sky-hover overflow-hidden"
            role="progressbar"
            aria-valuenow={Math.round(pct)}
            aria-valuemin={0}
            aria-valuemax={100}
            aria-label={t.kpi.progress}
          >
            <div
              className={`h-full rounded-full transition-[width] duration-300 ease-enter ${
                isComplete ? 'bg-emerald-400' : 'bg-teal-400'
              }`}
              style={{ width: `${pct}%` }}
            />
          </div>
        </div>
        {hasGoals && history && <ProgressHistory history={history} />}
      </div>

      <div>
        <div className="label-muted">{t.kpi.forgeTimeLeft}</div>
        <div className="mt-1 font-display text-[28px] leading-none font-semibold text-slate-100 tabular-nums">
          {formatDur(kpis.realisticMinRemainingSec)}
        </div>
      </div>

      <button
        type="button"
        onClick={onJumpToForge}
        className="text-left -m-2 p-2 rounded-lg hover:bg-sky-elevated transition-colors duration-150"
      >
        <div className="label-muted">{t.kpi.forgeSlots}</div>
        <div className="mt-1 font-display text-[28px] leading-none font-semibold text-slate-100 tabular-nums">
          {kpis.activeSlotsCount}
          <span className="text-lg font-medium text-slate-400"> / {kpis.unlockedSlotsCount}</span>
        </div>
      </button>
    </div>
  );
}
