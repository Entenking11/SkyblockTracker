import { useMemo, useState } from 'react';
import { ExternalLink } from 'lucide-react';
import {
  getHotmPerk,
  HOTM_PERKS,
  HOTM_WIKI_URL,
  hotmUpgradeCost,
  type MiningProfileStats,
  type PowderKind,
} from '@skyblock-tracker/shared';
import { useI18n } from '../i18n/I18nContext';

const PERK_KEY = 'skyblock_hotm_planner_perk_v1';
const POWDER_DOT: Record<PowderKind, string> = {
  mithril: 'bg-emerald-400',
  gemstone: 'bg-fuchsia-400',
  glacite: 'bg-sky-400',
};

function clampInt(value: string, min: number, max: number): number {
  const n = Math.floor(Number(value));
  return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : min;
}

/** Pick a perk and a target level; shows the powder still missing. No advice on what to level first. */
export function HotmPlanner({ stats }: { stats: MiningProfileStats }) {
  const { lang, t } = useI18n();
  const locale = lang === 'en' ? 'en-US' : 'de-DE';
  const levels = stats.perkLevels ?? {};
  const [perkId, setPerkId] = useState(() => {
    const saved = localStorage.getItem(PERK_KEY);
    return saved && getHotmPerk(saved) ? saved : 'mining_speed';
  });
  const perk = getHotmPerk(perkId) ?? HOTM_PERKS[0];
  const apiLevel = levels[perk.id] ?? 0;
  const [current, setCurrent] = useState<Record<string, number>>({});
  const [target, setTarget] = useState<Record<string, number>>({});
  const currentLevel = current[perk.id] ?? apiLevel;
  const targetLevel = Math.max(currentLevel, target[perk.id] ?? perk.maxLevel);

  const cost = useMemo(() => hotmUpgradeCost(perk, currentLevel, targetLevel), [perk, currentLevel, targetLevel]);
  const powderStat =
    perk.powder === 'mithril' ? stats.mithrilPowder : perk.powder === 'gemstone' ? stats.gemstonePowder : stats.glacitePowder;
  const available = powderStat?.available ?? 0;
  const missing = Math.max(0, cost - available);
  const pct = cost > 0 ? Math.min(100, (available / cost) * 100) : 100;
  const fmt = (n: number) => n.toLocaleString(locale);
  const powderName = t.hotmPlanner.powder[perk.powder];

  const tiers = Array.from(new Set(HOTM_PERKS.map((p) => p.tier)));
  const inputClass =
    'h-9 w-[4.5rem] px-2 rounded-lg bg-sky-elevated text-sm text-slate-100 tabular-nums focus:outline-none focus:ring-2 focus:ring-teal-500/60';

  return (
    <div className="rounded-xl bg-sky-surface px-4 py-3.5 space-y-3">
      <div className="flex flex-wrap items-end gap-3">
        <label className="flex flex-col gap-1 text-xs text-slate-400 min-w-[12rem] flex-1">
          {t.hotmPlanner.perkLabel}
          <select
            value={perk.id}
            onChange={(e) => {
              setPerkId(e.target.value);
              localStorage.setItem(PERK_KEY, e.target.value);
            }}
            className="h-9 px-2.5 rounded-lg bg-sky-elevated text-sm font-medium text-slate-100 focus:outline-none focus:ring-2 focus:ring-teal-500/60"
          >
            {tiers.map((tier) => (
              <optgroup key={tier} label={t.hotmPlanner.tier(tier)}>
                {HOTM_PERKS.filter((p) => p.tier === tier).map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                    {levels[p.id] ? ` · ${levels[p.id]}/${p.maxLevel}` : ''}
                  </option>
                ))}
              </optgroup>
            ))}
          </select>
        </label>
        <label className="flex flex-col gap-1 text-xs text-slate-400">
          {t.hotmPlanner.currentLabel}
          <input
            type="number"
            min={0}
            max={perk.maxLevel}
            value={currentLevel}
            onChange={(e) => setCurrent((c) => ({ ...c, [perk.id]: clampInt(e.target.value, 0, perk.maxLevel) }))}
            className={inputClass}
          />
        </label>
        <label className="flex flex-col gap-1 text-xs text-slate-400">
          {t.hotmPlanner.targetLabel(perk.maxLevel)}
          <input
            type="number"
            min={0}
            max={perk.maxLevel}
            value={targetLevel}
            onChange={(e) => setTarget((c) => ({ ...c, [perk.id]: clampInt(e.target.value, 0, perk.maxLevel) }))}
            className={inputClass}
          />
        </label>
      </div>

      {cost === 0 ? (
        <p className="text-sm text-slate-400">{t.hotmPlanner.nothingNeeded}</p>
      ) : (
        <div className="space-y-1.5">
          <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 text-sm">
            <span className="inline-flex items-center gap-2 text-slate-300">
              <span className={`w-2 h-2 rounded-full ${POWDER_DOT[perk.powder]}`} />
              {t.hotmPlanner.costLine(fmt(cost), powderName)}
            </span>
            <span className={`tabular-nums font-semibold ${missing > 0 ? 'text-slate-100' : 'text-emerald-300'}`}>
              {missing > 0 ? t.hotmPlanner.missing(fmt(missing)) : t.hotmPlanner.enough}
            </span>
          </div>
          <div
            className="h-1.5 rounded-full bg-sky-hover overflow-hidden"
            role="progressbar"
            aria-valuenow={Math.round(pct)}
            aria-valuemin={0}
            aria-valuemax={100}
            aria-label={t.hotmPlanner.barLabel(fmt(available), powderName)}
          >
            <div className={`h-full rounded-full ${missing > 0 ? 'bg-teal-400' : 'bg-emerald-400'}`} style={{ width: `${pct}%` }} />
          </div>
          <div className="text-xs text-slate-500 tabular-nums">{t.hotmPlanner.available(fmt(available), powderName)}</div>
        </div>
      )}

      <a
        href={HOTM_WIKI_URL}
        target="_blank"
        rel="noreferrer"
        className="inline-flex items-center gap-1 text-xs text-slate-500 hover:text-slate-300"
      >
        {t.hotmPlanner.source}
        <ExternalLink className="w-3 h-3" aria-hidden="true" />
      </a>
    </div>
  );
}
