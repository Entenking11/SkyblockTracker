import { Keyboard, X } from 'lucide-react';
import { useI18n } from '../../i18n/I18nContext';

interface ShortcutsOverlayProps {
  open: boolean;
  onClose: () => void;
}

export function ShortcutsOverlay({ open, onClose }: ShortcutsOverlayProps) {
  const { t } = useI18n();
  if (!open) return null;

  const isElectron = Boolean(window.skyblockDesktop?.isElectron);
  const rows: Array<{ keys: string[]; label: string }> = [
    { keys: ['1', '2', '3', '4'], label: t.shortcuts.tabs },
    { keys: ['Ctrl+K'], label: t.shortcuts.commandMenu },
    { keys: ['/'], label: t.shortcuts.search },
    { keys: ['N'], label: t.shortcuts.newGoal },
    { keys: ['?'], label: t.shortcuts.help },
    { keys: ['Alt+← / →'], label: t.shortcuts.history },
    { keys: ['Esc'], label: t.shortcuts.escape },
    { keys: ['Strg+Scroll'], label: t.shortcuts.zoom },
    { keys: ['Strg+0'], label: t.shortcuts.zoomReset },
  ];

  return (
    <div
      className={`fixed inset-x-0 bottom-0 ${isElectron ? 'top-[56px]' : 'top-0'} z-50 flex items-center justify-center bg-black/65 backdrop-blur-sm p-4 electron-no-drag`}
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={t.shortcuts.title}
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-md rounded-xl bg-sky-surface border border-sky-border-strong shadow-2xl overflow-hidden"
      >
        <div className="flex items-center justify-between px-4 py-3 border-b border-sky-border">
          <div className="flex items-center gap-2">
            <Keyboard className="w-4 h-4 text-teal-400" />
            <h3 className="text-sm font-semibold text-slate-100">{t.shortcuts.title}</h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={t.confirm.closeAria}
            className="p-1.5 rounded-md text-slate-400 hover:text-slate-100 hover:bg-white/[0.06] transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-4 divide-y divide-sky-border/60">
          {rows.map((row) => (
            <div key={row.label} className="py-2.5 first:pt-0 last:pb-0 flex items-center justify-between gap-4">
              <span className="text-xs sm:text-sm text-slate-300">{row.label}</span>
              <div className="flex items-center gap-1 shrink-0">
                {row.keys.map((k) => (
                  <kbd
                    key={k}
                    className="px-2 py-0.5 rounded-md bg-sky-bg border border-sky-border text-[11px] font-semibold text-slate-200 tabular-nums"
                  >
                    {k}
                  </kbd>
                ))}
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
