import { Check } from 'lucide-react';
import { useI18n } from '../i18n/I18nContext';
import {
  ACCENT_OPTIONS,
  ACCENT_SWATCH,
  BACKGROUND_OPTIONS,
  STYLE_OPTIONS,
  STYLE_SWATCH,
  type ThemeControls,
} from '../theme';

/** Style, accent and background in one place. Used in Settings and in the start menu. */
export function AppearancePicker({ theme, large = false }: { theme: ThemeControls; large?: boolean }) {
  const { t } = useI18n();
  const labelClass = large ? 'text-sm font-semibold text-slate-300' : 'text-sm text-slate-200';

  return (
    <div className={large ? 'space-y-6' : 'space-y-4'}>
      {/* Style */}
      <div className="space-y-2">
        <div className={labelClass}>{t.settings.styleLabel}</div>
        <div className="grid grid-cols-4 gap-2" role="radiogroup" aria-label={t.settings.styleLabel}>
          {STYLE_OPTIONS.map((opt) => {
            const sw = STYLE_SWATCH[opt];
            const active = theme.style === opt;
            return (
              <button
                key={opt}
                type="button"
                role="radio"
                aria-checked={active}
                onClick={() => theme.setStyle(opt)}
                className={`group text-left rounded-lg p-1.5 transition-colors duration-150 ${
                  active ? 'bg-sky-hover' : 'hover:bg-sky-hover/60'
                }`}
              >
                <span
                  className={`block rounded-md overflow-hidden ${large ? 'h-16' : 'h-12'} p-1.5 ring-1 ${
                    active ? 'ring-teal-400' : 'ring-black/10'
                  }`}
                  style={{ background: sw.bg }}
                >
                  <span className="block h-full rounded-[4px] p-1.5 space-y-1" style={{ background: sw.surface }}>
                    <span className="block h-1 w-2/3 rounded-full" style={{ background: sw.text, opacity: 0.8 }} />
                    <span className="block h-1 w-1/2 rounded-full" style={{ background: sw.text, opacity: 0.35 }} />
                    <span className="block h-1.5 w-1/3 rounded-full bg-teal-400" />
                  </span>
                </span>
                <span className={`mt-1.5 flex items-center gap-1 text-xs font-medium ${active ? 'text-white' : 'text-slate-400'}`}>
                  {active && <Check className="w-3 h-3 text-teal-300" aria-hidden="true" />}
                  {t.settings.styleOptions[opt]}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Accent */}
      <div className="space-y-2">
        <div className={labelClass}>{t.settings.accentLabel}</div>
        <div className="flex flex-wrap items-center gap-1" role="radiogroup" aria-label={t.settings.accentLabel}>
          {ACCENT_OPTIONS.map((opt) => {
            const active = theme.accent === opt;
            return (
              <button
                key={opt}
                type="button"
                role="radio"
                aria-checked={active}
                onClick={() => theme.setAccent(opt)}
                className={`h-9 pl-1.5 pr-3 inline-flex items-center gap-2 rounded-lg text-xs font-medium transition-colors duration-150 ${
                  active ? 'bg-sky-hover text-white' : 'text-slate-400 hover:bg-sky-hover/60 hover:text-slate-200'
                }`}
              >
                <span
                  className={`w-5 h-5 rounded-full ${active ? 'ring-2 ring-offset-2 ring-offset-sky-hover ring-slate-300' : ''}`}
                  style={{ background: ACCENT_SWATCH[opt] }}
                />
                {t.settings.accentOptions[opt]}
              </button>
            );
          })}
        </div>
      </div>

      {/* Background */}
      <div className="space-y-2">
        <div className={labelClass}>{t.settings.backgroundLabel}</div>
        <div className="grid grid-cols-4 sm:grid-cols-7 gap-2" role="radiogroup" aria-label={t.settings.backgroundLabel}>
          {BACKGROUND_OPTIONS.map((opt) => {
            const active = theme.background === opt;
            return (
              <button
                key={opt}
                type="button"
                role="radio"
                aria-checked={active}
                onClick={() => theme.setBackground(opt)}
                className={`text-left rounded-lg p-1 transition-colors duration-150 ${active ? 'bg-sky-hover' : 'hover:bg-sky-hover/60'}`}
              >
                <span
                  data-bg={opt}
                  className={`bg-swatch block ${large ? 'h-16' : 'h-12'} rounded-md bg-sky-bg ring-1 ${
                    active ? 'ring-teal-400' : 'ring-sky-border'
                  }`}
                >
                  <span className="app-backdrop-preview" />
                </span>
                <span className={`mt-1 block text-[11px] font-medium truncate ${active ? 'text-white' : 'text-slate-400'}`}>
                  {t.settings.backgroundOptions[opt]}
                </span>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}
