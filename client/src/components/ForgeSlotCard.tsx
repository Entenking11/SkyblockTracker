import { Check, X } from 'lucide-react';
import {
  formatForgeFinishTime,
  getForgeSlotRemainingSec,
  type ActiveForgeSlot,
  type ItemDefinition,
} from '@skyblock-tracker/shared';
import { useNow } from '../hooks/useNow';
import { useI18n } from '../i18n/I18nContext';
import { ItemIcon } from './ItemIcon';

interface ForgeSlotCardProps {
  slot: ActiveForgeSlot;
  item?: ItemDefinition;
  readOnly?: boolean;
  compact?: boolean;
  selected?: boolean;
  onSelect?: (slot: ActiveForgeSlot) => void;
  onClaim?: (slot: ActiveForgeSlot) => void;
  onEarlyClaim?: (slot: ActiveForgeSlot) => void;
  onCancel?: (slot: ActiveForgeSlot) => void;
}

/**
 * Shared live-ticking Forge slot card used by ForgeView (interactive) and CoopView (read-only).
 */
export function ForgeSlotCard({
  slot,
  item,
  readOnly = false,
  compact = false,
  selected = false,
  onSelect,
  onClaim,
  onEarlyClaim,
  onCancel,
}: ForgeSlotCardProps) {
  const { lang, t, formatCountdown } = useI18n();
  const nowMs = useNow(1000);

  const name = item?.name ?? slot.itemId;
  const rarity = item?.rarity ?? 'common';
  const remainingSec = getForgeSlotRemainingSec(slot, nowMs);
  const isDone = remainingSec <= 0;
  const totalMs = Math.max(1, slot.endsAt - slot.startedAt);
  const elapsedPct = isDone ? 100 : Math.min(100, Math.max(0, ((nowMs - slot.startedAt) / totalMs) * 100));
  const finishClockLabel = !isDone ? formatForgeFinishTime(slot.endsAt, nowMs, lang) : null;

  const isClickable = Boolean(onSelect);
  const stateClasses = selected
    ? 'bg-sky-selected ring-1 ring-teal-500/40'
    : isDone
      ? `bg-emerald-500/10 ${isClickable ? 'hover:bg-emerald-500/15' : ''}`
      : `bg-sky-surface ${isClickable ? 'hover:bg-sky-elevated' : ''}`;

  const selectAriaLabel = `${t.forge.slotLabel(slot.slotNumber)}: ${
    slot.quantity > 1 ? `${slot.quantity}× ` : ''
  }${name}`;

  return (
    <article
      className={`relative rounded-xl flex flex-col justify-between text-left transition-colors duration-150 ${
        compact ? 'p-4 min-h-[120px]' : 'p-4 min-h-[132px]'
      } ${stateClasses}`}
    >
      {isClickable && (
        <button
          type="button"
          onClick={() => onSelect!(slot)}
          aria-label={selectAriaLabel}
          className="absolute inset-0 z-0 rounded-xl cursor-pointer"
        />
      )}

      <div className="relative z-10 pointer-events-none flex items-start justify-between gap-2">
        <div className="flex items-center gap-3 min-w-0">
          <ItemIcon itemId={slot.itemId} name={name} rarity={rarity} size="md" />
          <div className="min-w-0">
            <div
              className={`${compact ? 'text-sm' : 'text-[15px]'} font-semibold leading-snug break-words text-slate-100`}
            >
              {slot.quantity > 1 ? `${slot.quantity}× ` : ''}
              {name}
            </div>
            <div className={`${compact ? 'text-xs' : 'text-sm'} text-slate-400`}>
              {t.forge.slotLabel(slot.slotNumber)}
            </div>
          </div>
        </div>

        {!readOnly && onCancel && (
          <button
            type="button"
            onClick={() => onCancel(slot)}
            title={t.forge.cancelJobTitle}
            aria-label={t.forge.cancelJobTitle}
            className="pointer-events-auto btn-icon -mr-2 -mt-2 hover:text-rose-400 shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        )}
      </div>

      <div className={`relative z-10 pointer-events-none ${compact ? 'mt-3 space-y-1.5' : 'mt-4 space-y-2'}`}>
        <div className="flex items-baseline justify-between gap-2 tabular-nums">
          <div className="min-w-0 flex items-baseline gap-2 flex-wrap">
            <span
              className={`font-display ${compact ? 'text-lg' : 'text-xl'} font-semibold ${
                isDone ? 'text-emerald-300' : 'text-amber-300'
              }`}
            >
              {isDone ? (compact ? t.coop.readyLabel : t.forge.doneExcl) : formatCountdown(remainingSec)}
            </span>
            {finishClockLabel && (
              <span
                title={t.forge.finishAtTitle(finishClockLabel)}
                className="text-[11px] font-medium text-slate-400 whitespace-nowrap"
              >
                {finishClockLabel}
              </span>
            )}
          </div>
          <span className={`${compact ? 'text-xs' : 'text-sm'} text-slate-400 shrink-0`}>
            {lang === 'en' ? `${Math.round(elapsedPct)}%` : `${Math.round(elapsedPct)} %`}
          </span>
        </div>

        <div className="h-1.5 rounded-full bg-sky-hover overflow-hidden">
          <div
            className={`h-full rounded-full transition-[width] duration-500 ${isDone ? 'bg-emerald-400' : 'bg-amber-400'}`}
            style={{ width: `${elapsedPct}%` }}
          />
        </div>
      </div>

      {!readOnly && (
        isDone ? (
          onClaim && (
            <button
              type="button"
              onClick={() => onClaim(slot)}
              className="relative z-10 pointer-events-auto mt-3 w-full btn-primary"
            >
              <Check className="w-4 h-4" />
              {t.forge.claimButton}
            </button>
          )
        ) : (
          onEarlyClaim && (
            <div className="relative z-10 pointer-events-none mt-2.5 flex justify-end">
              <button
                type="button"
                onClick={() => onEarlyClaim(slot)}
                className="pointer-events-auto btn-ghost text-xs min-h-[32px] -mr-2 -mb-2"
              >
                {t.forge.earlyClaimButton}
              </button>
            </div>
          )
        )
      )}
    </article>
  );
}
