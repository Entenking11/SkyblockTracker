import { CheckCircle2, Info, RotateCcw, X, XCircle } from 'lucide-react';

export interface ToastItem {
  id: string;
  type: 'ok' | 'err' | 'info';
  text: string;
  undoLabel?: string;
  onUndo?: () => void;
  leaving?: boolean;
}

interface ToastContainerProps {
  toasts: ToastItem[];
  onDismiss: (id: string) => void;
}

export function ToastContainer({ toasts, onDismiss }: ToastContainerProps) {
  if (toasts.length === 0) return null;

  return (
    <div className="fixed bottom-4 right-4 z-50 flex flex-col gap-2 max-w-sm w-full pointer-events-none px-2 sm:px-0">
      {toasts.map((toast) => {
        const colors =
          toast.type === 'ok'
            ? 'border-emerald-500/45 bg-sky-elevated text-emerald-100'
            : toast.type === 'err'
              ? 'border-rose-500/45 bg-sky-elevated text-rose-100'
              : 'border-sky-500/45 bg-sky-elevated text-slate-100';

        const Icon =
          toast.type === 'ok' ? CheckCircle2 : toast.type === 'err' ? XCircle : Info;
        const iconColor =
          toast.type === 'ok'
            ? 'text-emerald-400'
            : toast.type === 'err'
              ? 'text-rose-400'
              : 'text-sky-400';

        return (
          <div
            key={toast.id}
            className={`pointer-events-auto rounded-xl border shadow-2xl px-3.5 py-2.5 flex items-center gap-2.5 backdrop-blur-md transition-all ${
              toast.leaving
                ? 'opacity-0 translate-y-2 duration-[180ms] ease-in'
                : 'opacity-100 translate-y-0 duration-[220ms] ease-out'
            } ${colors}`}
          >
            <Icon className={`w-4 h-4 shrink-0 ${iconColor}`} />
            <span className="text-xs font-medium flex-1 leading-snug">{toast.text}</span>
            {toast.onUndo && (
              <button
                type="button"
                onClick={() => {
                  toast.onUndo?.();
                  onDismiss(toast.id);
                }}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md text-[11px] font-semibold bg-white/10 hover:bg-white/20 text-white shrink-0 transition"
              >
                <RotateCcw className="w-3 h-3" />
                {toast.undoLabel ?? 'Rückgängig'}
              </button>
            )}
            <button
              type="button"
              onClick={() => onDismiss(toast.id)}
              className="p-1.5 -mr-1 rounded-md text-slate-400 hover:text-white hover:bg-white/10 shrink-0 transition-colors"
              aria-label="Schließen"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        );
      })}
    </div>
  );
}
