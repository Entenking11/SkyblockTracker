import { useState } from 'react';
import { estimateRemaining, localDayKey, type DailySnapshot } from '@skyblock-tracker/shared';
import { useI18n } from '../i18n/I18nContext';

const RANGE_KEY = 'skyblock_history_range_v1';
const W = 120;
const H = 22;

function daysBetween(a: string, b: string): number {
  const toUtc = (d: string) => {
    const [y, m, dd] = d.split('-').map(Number);
    return Date.UTC(y, m - 1, dd);
  };
  return Math.round((toUtc(b) - toUtc(a)) / 86_400_000);
}

/** A tiny line of daily progress plus a rough "done in about N days". Stays hidden until there is something to show. */
export function ProgressHistory({ history }: { history: DailySnapshot[] }) {
  const { lang, t } = useI18n();
  const [range, setRange] = useState<7 | 30>(() => (localStorage.getItem(RANGE_KEY) === '30' ? 30 : 7));
  const today = localDayKey(Date.now());
  const points = history
    .filter((s) => s.progressPct !== null && daysBetween(s.day, today) < range && daysBetween(s.day, today) >= 0)
    .map((s) => ({ x: ((range - 1 - daysBetween(s.day, today)) / (range - 1)) * W, pct: s.progressPct as number, day: s.day }));
  if (points.length < 2) return null;

  const estimate = estimateRemaining(history);
  const min = Math.min(...points.map((p) => p.pct));
  const max = Math.max(...points.map((p) => p.pct));
  const span = Math.max(1, max - min);
  const y = (pct: number) => H - 2 - ((pct - min) / span) * (H - 4);
  const d = points.map((p, i) => `${i ? 'L' : 'M'}${p.x.toFixed(1)} ${y(p.pct).toFixed(1)}`).join(' ');
  const last = points[points.length - 1];
  const fmt = (n: number) => n.toLocaleString(lang === 'en' ? 'en-US' : 'de-DE', { maximumFractionDigits: 1 });
  const change = last.pct - points[0].pct;

  const toggle = () => {
    const next = range === 7 ? 30 : 7;
    setRange(next);
    localStorage.setItem(RANGE_KEY, String(next));
  };

  return (
    <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-500">
      <button
        type="button"
        onClick={toggle}
        title={t.history.toggleTitle}
        className="inline-flex items-center gap-2 -m-1 p-1 rounded-md hover:bg-sky-elevated transition-colors duration-150"
      >
        <svg width={W} height={H} viewBox={`0 0 ${W} ${H}`} className="overflow-visible" role="img" aria-label={t.history.chartLabel(range, fmt(change))}>
          <path d={d} fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" className="text-teal-400/70" />
          <circle cx={last.x} cy={y(last.pct)} r="2.5" className="fill-teal-400" />
        </svg>
        <span className="tabular-nums">{t.history.rangeLabel(range)}</span>
      </button>
      <span className="tabular-nums">{t.history.change(change >= 0 ? `+${fmt(change)}` : fmt(change))}</span>
      {estimate && (
        <span className="tabular-nums" title={t.history.estimateTitle(estimate.basedOnDays)}>
          {t.history.estimate(Math.max(1, Math.round(estimate.remainingDays)))}
        </span>
      )}
    </div>
  );
}
