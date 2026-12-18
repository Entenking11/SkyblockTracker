import { Download, RotateCw, X } from 'lucide-react';
import { useI18n } from '../i18n/I18nContext';
import type { DesktopUpdateState } from '../global';

interface UpdateBannerProps {
  updateState: DesktopUpdateState | null;
  dismissed: boolean;
  onDismiss: () => void;
  onRestartNow: () => void;
}

export function UpdateBanner({
  updateState,
  dismissed,
  onDismiss,
  onRestartNow,
}: UpdateBannerProps) {
  const { t } = useI18n();

  if (!updateState || updateState.status !== 'downloaded' || dismissed) {
    return null;
  }

  const version = updateState.availableVersion || updateState.currentVersion;

  return (
    <div className="fixed bottom-4 left-4 z-50 rounded-xl border border-teal-500/45 bg-sky-elevated/95 text-slate-100 shadow-2xl backdrop-blur-md px-4 py-2.5 flex items-center gap-3">
      <Download className="w-4 h-4 text-teal-400 shrink-0" />
      <span className="text-sm font-medium">{t.updates.bannerReady(version)}</span>
      <button
        type="button"
        onClick={onRestartNow}
        className="inline-flex items-center gap-1.5 px-3 py-1 rounded-lg text-xs font-semibold bg-accent hover:bg-accent-hover text-accent-on transition shrink-0"
      >
        <RotateCw className="w-3.5 h-3.5" />
        {t.updates.restartNow}
      </button>
      <button
        type="button"
        onClick={onDismiss}
        aria-label={t.updates.laterAria}
        className="p-1 rounded-md text-slate-400 hover:text-white hover:bg-white/[0.06] transition"
      >
        <X className="w-3.5 h-3.5" />
      </button>
    </div>
  );
}
