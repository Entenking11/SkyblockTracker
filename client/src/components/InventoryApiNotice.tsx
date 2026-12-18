import { useState } from 'react';
import { ChevronRight, Lock, RefreshCw } from 'lucide-react';
import { useI18n } from '../i18n/I18nContext';
import { EmptyState } from './EmptyState';

interface InventoryApiNoticeProps {
  /** 'full' explains everything (Storage); 'line' is one quiet row above a list (Goals). */
  variant: 'full' | 'line';
  rechecking: boolean;
  onRecheck: () => void;
}

function Steps() {
  const { t } = useI18n();
  return (
    <ol className="flex flex-wrap items-center justify-center gap-x-1.5 gap-y-1 text-sm text-slate-200">
      {t.inventoryApi.steps.map((step, i) => (
        <li key={step} className="inline-flex items-center gap-1.5">
          {i > 0 && <ChevronRight className="w-3.5 h-3.5 text-slate-500" aria-hidden="true" />}
          <span className="px-2 py-0.5 rounded-md bg-sky-elevated font-medium">{step}</span>
        </li>
      ))}
    </ol>
  );
}

function RecheckButton({ rechecking, onRecheck, primary }: { rechecking: boolean; onRecheck: () => void; primary?: boolean }) {
  const { t } = useI18n();
  return (
    <button type="button" onClick={onRecheck} disabled={rechecking} className={primary ? 'btn-primary' : 'btn-subtle'}>
      <RefreshCw className={`w-4 h-4 ${rechecking ? 'animate-spin' : ''}`} aria-hidden="true" />
      {t.inventoryApi.recheck}
    </button>
  );
}

/** Shown while Hypixel's Inventory API is off: inventory, chests and wardrobe are missing, Forge and Sacks still work. */
export function InventoryApiNotice({ variant, rechecking, onRecheck }: InventoryApiNoticeProps) {
  const { t } = useI18n();
  const [open, setOpen] = useState(false);

  if (variant === 'full') {
    return (
      <EmptyState
        art="locked"
        title={t.inventoryApi.title}
        text={t.inventoryApi.missing}
        action={
          <div className="flex flex-col items-center gap-3">
            <Steps />
            <RecheckButton rechecking={rechecking} onRecheck={onRecheck} primary />
            <span className="text-xs text-slate-500">{t.inventoryApi.delayNote}</span>
          </div>
        }
      />
    );
  }

  return (
    <div className="rounded-xl bg-sky-surface px-4 py-2.5 text-sm">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
        <Lock className="w-4 h-4 text-slate-400 shrink-0" aria-hidden="true" />
        <span className="text-slate-300 flex-1 min-w-[12rem]">{t.inventoryApi.lineText}</span>
        <button
          type="button"
          onClick={() => setOpen((v) => !v)}
          aria-expanded={open}
          className="text-teal-300 hover:text-teal-200 font-medium"
        >
          {t.inventoryApi.howTo}
        </button>
        <RecheckButton rechecking={rechecking} onRecheck={onRecheck} />
      </div>
      {open && (
        <div className="pt-3 pb-1 flex flex-col items-center gap-2">
          <Steps />
          <span className="text-xs text-slate-500">{t.inventoryApi.delayNote}</span>
        </div>
      )}
    </div>
  );
}
