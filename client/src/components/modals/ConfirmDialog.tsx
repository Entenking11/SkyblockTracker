import { useEffect } from 'react';
import { AlertTriangle, X } from 'lucide-react';
import { useI18n } from '../../i18n/I18nContext';

interface ConfirmDialogProps {
  open: boolean;
  title: string;
  description: string;
  confirmLabel?: string;
  cancelLabel?: string;
  danger?: boolean;
  onConfirm: () => void | Promise<void>;
  onCancel: () => void;
}

export function ConfirmDialog({
  open,
  title,
  description,
  confirmLabel,
  cancelLabel,
  danger = true,
  onConfirm,
  onCancel,
}: ConfirmDialogProps) {
  const { t } = useI18n();

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        onCancel();
      }
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, [open, onCancel]);

  if (!open) return null;

  const isElectron = Boolean(window.skyblockDesktop?.isElectron);

  return (
    <div
      className={`fixed inset-x-0 bottom-0 ${isElectron ? 'top-[56px]' : 'top-0'} z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm p-3 sm:p-4 electron-no-drag`}
    >
      <div className="w-full max-w-md rounded-xl border border-sky-border-strong bg-sky-surface shadow-2xl overflow-hidden electron-no-drag">
        <div className="flex items-center justify-between px-5 py-4 border-b border-sky-border electron-no-drag">
          <div className="flex items-center gap-2.5">
            <AlertTriangle className={`w-5 h-5 ${danger ? 'text-rose-400' : 'text-amber-400'}`} />
            <h3 className="text-base font-semibold text-slate-100">{title}</h3>
          </div>
          <button
            type="button"
            onClick={onCancel}
            className="text-slate-400 hover:text-slate-200 p-2 -mr-1 rounded-lg hover:bg-white/5 transition-colors electron-no-drag"
            aria-label={t.confirm.closeAria}
          >
            <X className="w-4 h-4" />
          </button>
        </div>
        <div className="px-5 py-4 text-sm text-slate-300 leading-relaxed whitespace-pre-line">
          {description}
        </div>
        <div className="flex items-center justify-end gap-2.5 px-5 py-3.5 bg-sky-bg border-t border-sky-border">
          <button
            onClick={onCancel}
            className="px-4 py-2 rounded-lg text-sm font-medium text-slate-300 bg-sky-elevated hover:bg-sky-hover border border-sky-border transition-colors"
          >
            {cancelLabel ?? t.confirm.defaultCancel}
          </button>
          <button
            onClick={() => void onConfirm()}
            className={`px-4 py-2 rounded-lg text-sm font-semibold transition-colors ${
              danger
                ? 'bg-rose-600 hover:bg-rose-500 text-white'
                : 'bg-accent hover:bg-accent-hover text-accent-on'
            }`}
          >
            {confirmLabel ?? t.confirm.defaultConfirm}
          </button>
        </div>
      </div>
    </div>
  );
}
