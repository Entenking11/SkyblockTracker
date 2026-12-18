import { Check } from 'lucide-react';
import type { ItemRarity } from '@skyblock-tracker/shared';
import { ItemIcon } from './ItemIcon';

interface MinimalItemRowProps {
  iconItemId: string;
  name: string;
  rarity: ItemRarity;
  progressPct: number;
  ownedLabel: string;
  requiredLabel: string;
  amountTitle?: string;
  accent?: 'teal' | 'amber';
  selected?: boolean;
  onClick: () => void;
}

/**
 * List row: icon (rarity on its frame), name, progress, owned / required.
 * Names stay neutral so the colors left on screen carry meaning (progress, done, selection).
 */
export function MinimalItemRow({
  iconItemId,
  name,
  rarity,
  progressPct,
  ownedLabel,
  requiredLabel,
  amountTitle,
  accent = 'teal',
  selected = false,
  onClick,
}: MinimalItemRowProps) {
  const pct = Math.min(100, Math.max(0, progressPct));
  const isDone = pct >= 99.99;
  const barColor = isDone ? 'bg-emerald-400' : accent === 'amber' ? 'bg-amber-400' : 'bg-teal-400';

  return (
    <button
      type="button"
      onClick={onClick}
      title={amountTitle}
      aria-pressed={selected}
      className={`w-full text-left px-3 py-2 min-h-[52px] rounded-md grid grid-cols-[minmax(0,1fr)_auto] md:grid-cols-[minmax(0,1fr)_minmax(80px,180px)_8rem] items-center gap-x-5 gap-y-1.5 transition-colors duration-150 ${
        selected ? 'bg-sky-selected' : 'hover:bg-sky-elevated'
      }`}
    >
      <span className="flex items-center gap-3 min-w-0">
        <ItemIcon itemId={iconItemId} name={name} rarity={rarity} size="lg" />
        <span className="text-[15px] font-medium leading-snug text-slate-100 break-words">{name}</span>
      </span>

      <span className="hidden md:block h-1.5 rounded-full bg-sky-hover overflow-hidden" aria-hidden="true">
        <span
          className={`block h-full rounded-full transition-[width] duration-300 ease-enter ${barColor}`}
          style={{ width: `${pct}%` }}
        />
      </span>

      <span className="text-right tabular-nums text-[15px] whitespace-nowrap">
        {isDone && <Check className="inline w-4 h-4 mr-1 -mt-0.5 text-emerald-300" aria-hidden="true" />}
        <span className={`font-semibold ${isDone ? 'text-emerald-300' : 'text-slate-100'}`}>{ownedLabel}</span>
        <span className="text-slate-500"> / {requiredLabel}</span>
      </span>
    </button>
  );
}
