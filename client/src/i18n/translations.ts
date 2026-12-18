import type { AppLanguage } from '@skyblock-tracker/shared';
import { DE_TRANSLATIONS } from './de';
import { EN_TRANSLATIONS } from './en';
import type { PoolSortOption, TranslationDict } from './types';

export type { PoolSortOption, TranslationDict };

export const TRANSLATIONS: Record<AppLanguage, TranslationDict> = {
  de: DE_TRANSLATIONS,
  en: EN_TRANSLATIONS,
};
