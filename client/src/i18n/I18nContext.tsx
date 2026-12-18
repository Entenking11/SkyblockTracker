import { createContext, useContext, useMemo, type ReactNode } from 'react';
import {
  formatCountdownHMS,
  formatDuration,
  formatQuantity,
  getQuickForgePercentLabel,
  getTotalForgePercentLabel,
  type AppLanguage,
} from '@skyblock-tracker/shared';
import { TRANSLATIONS, type TranslationDict } from './translations';

interface I18nContextValue {
  lang: AppLanguage;
  t: TranslationDict;
  formatQty: (value: number, maxDecimals?: number) => string;
  formatDur: (totalSeconds: number) => string;
  formatCountdown: (totalSeconds: number) => string;
  formatQfPct: (level: number) => string;
  formatTotalQfPct: (level: number, moltenForgeActive?: boolean) => string;
}

const I18nContext = createContext<I18nContextValue | null>(null);

export function I18nProvider({ lang, children }: { lang: AppLanguage; children: ReactNode }) {
  const value = useMemo<I18nContextValue>(() => {
    const safeLang: AppLanguage = lang === 'en' ? 'en' : 'de';
    return {
      lang: safeLang,
      t: TRANSLATIONS[safeLang],
      formatQty: (val: number, maxDecimals = 2) => formatQuantity(val, safeLang, maxDecimals),
      formatDur: (sec: number) => formatDuration(sec, safeLang),
      formatCountdown: (sec: number) => formatCountdownHMS(sec, safeLang),
      formatQfPct: (level: number) => getQuickForgePercentLabel(level, safeLang),
      formatTotalQfPct: (level: number, molten = false) => getTotalForgePercentLabel(level, molten, safeLang),
    };
  }, [lang]);

  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
}

export function useI18n(): I18nContextValue {
  const ctx = useContext(I18nContext);
  if (!ctx) {
    return {
      lang: 'de',
      t: TRANSLATIONS.de,
      formatQty: (val: number, maxDecimals = 2) => formatQuantity(val, 'de', maxDecimals),
      formatDur: (sec: number) => formatDuration(sec, 'de'),
      formatCountdown: (sec: number) => formatCountdownHMS(sec, 'de'),
      formatQfPct: (level: number) => getQuickForgePercentLabel(level, 'de'),
      formatTotalQfPct: (level: number, molten = false) => getTotalForgePercentLabel(level, molten, 'de'),
    };
  }
  return ctx;
}
