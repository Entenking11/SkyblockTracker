import { useEffect, useState } from 'react';
import { CheckCircle2, AlertCircle, X } from 'lucide-react';
import type { CompletionPreview } from '@skyblock-tracker/shared';
import { api } from '../../api/client';
import { useI18n } from '../../i18n/I18nContext';
import { ItemIcon } from '../ItemIcon';

interface CompleteGoalModalProps {
  goalId: string | null;
  onClose: () => void;
  onCompleted: () => Promise<void>;
}

export function CompleteGoalModal({ goalId, onClose, onCompleted }: CompleteGoalModalProps) {
  const { t, formatQty } = useI18n();
  const [preview, setPreview] = useState<CompletionPreview | null>(null);
  const [loading, setLoading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!goalId) {
      setPreview(null);
      return;
    }
    setLoading(true);
    setError(null);
    api
      .getCompletionPreview(goalId)
      .then((res) => setPreview(res))
      .catch((err) => setError(err instanceof Error ? err.message : t.completeGoal.previewFailed))
      .finally(() => setLoading(false));
  }, [goalId, t.completeGoal.previewFailed]);

  useEffect(() => {
    if (!goalId) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !e.defaultPrevented) {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [goalId, onClose]);

  if (!goalId) return null;

  const handleConfirm = async () => {
    setSubmitting(true);
    setError(null);
    try {
      await api.completeGoal(goalId);
      await onCompleted();
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : t.completeGoal.completeFailed);
    } finally {
      setSubmitting(false);
    }
  };

  const isElectron = Boolean(window.skyblockDesktop?.isElectron);

  return (
    <div
      className={`fixed inset-x-0 bottom-0 ${isElectron ? 'top-[56px]' : 'top-0'} z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm p-3 sm:p-4 electron-no-drag`}
    >
      <div className="w-full max-w-lg max-h-full flex flex-col rounded-xl border border-sky-border bg-sky-surface shadow-2xl overflow-hidden electron-no-drag">
        <div className="flex items-center justify-between px-5 py-4 border-b border-sky-border shrink-0 electron-no-drag">
          <div className="flex items-center gap-2.5">
            <CheckCircle2 className="w-5 h-5 text-emerald-400" />
            <h3 className="text-base font-semibold text-slate-100">{t.completeGoal.title}</h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={t.confirm.closeAria}
            className="text-slate-400 hover:text-slate-200 p-1.5 rounded-md hover:bg-white/5 electron-no-drag"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="px-5 py-4 space-y-4 flex-1 min-h-0 overflow-y-auto">
          {loading && <div className="text-sm text-slate-400">{t.completeGoal.calculating}</div>}
          {error && <div className="text-sm text-rose-400 bg-rose-500/10 border border-rose-500/30 rounded-lg p-3">{error}</div>}

          {preview && (
            <>
              <div className="flex items-center gap-3 p-3 rounded-lg bg-sky-bg border border-sky-border">
                <ItemIcon itemId={preview.itemId} name={preview.itemName} size="lg" />
                <div>
                  <div className="text-sm font-semibold text-slate-100">
                    {preview.quantity}× {preview.itemName}
                  </div>
                  <div className="text-xs text-slate-400">
                    {preview.upgradeOnly ? t.completeGoal.upgradeMaterials : t.completeGoal.fullRecipe}
                    {t.completeGoal.markedDoneSuffix}
                  </div>
                </div>
              </div>

              {!preview.canFullyCover && (
                <div className="flex items-start gap-2 text-xs text-amber-300 bg-amber-500/10 border border-amber-500/30 rounded-lg p-3">
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{t.completeGoal.notFullyCoveredWarning}</span>
                </div>
              )}

              <div>
                <div className="text-xs font-medium text-slate-400 uppercase tracking-wider mb-2">
                  {t.completeGoal.deductionHeading}
                </div>
                <div className="divide-y divide-sky-border rounded-lg border border-sky-border bg-sky-bg">
                  {preview.deductions.length === 0 ? (
                    <div className="p-3 text-xs text-slate-400">{t.completeGoal.noDeductionsNeeded}</div>
                  ) : (
                    preview.deductions.map((d) => (
                      <div key={d.itemId} className="flex items-center justify-between px-3 py-2 text-xs">
                        <div className="flex items-center gap-2">
                          <ItemIcon itemId={d.itemId} name={d.name} size="sm" />
                          <span className="text-slate-200">{d.name}</span>
                          {d.kind === 'forged_part' && (
                            <span className="px-1.5 py-0.5 rounded bg-sky-500/15 text-sky-300 text-[10px]">
                              {t.completeGoal.forgedPartBadge}
                            </span>
                          )}
                        </div>
                        <div className="text-right tabular-nums">
                          <span className="text-rose-300 font-medium">−{formatQty(d.amount)}</span>
                          <span className="text-slate-500 ml-2">
                            {t.completeGoal.inPoolLabel(formatQty(d.available))}
                          </span>
                        </div>
                      </div>
                    ))
                  )}
                </div>
              </div>
            </>
          )}
        </div>

        <div className="flex items-center justify-end gap-2.5 px-5 py-3.5 bg-sky-bg border-t border-sky-border">
          <button
            onClick={onClose}
            className="px-3.5 py-1.5 rounded-lg text-sm font-medium text-slate-300 bg-sky-elevated hover:bg-sky-hover border border-sky-border-strong"
          >
            {t.completeGoal.cancel}
          </button>
          <button
            disabled={loading || submitting || !preview}
            onClick={() => void handleConfirm()}
            className="px-4 py-1.5 rounded-lg text-sm font-semibold text-accent-on bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50"
          >
            {submitting ? t.completeGoal.submitting : t.completeGoal.confirmBtn}
          </button>
        </div>
      </div>
    </div>
  );
}
