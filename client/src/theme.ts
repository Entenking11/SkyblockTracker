import { useCallback, useEffect, useState } from 'react';

export type ThemePreference = 'system' | 'dark' | 'light';
export type ResolvedTheme = 'dark' | 'light';
/** Must match ACCENTS in tailwind.config.js. */
export const ACCENT_OPTIONS = ['mithril', 'saphir', 'amethyst', 'jade'] as const;
export type AccentPreference = (typeof ACCENT_OPTIONS)[number];
/** Swatch colors for the picker (accent-fill of each palette in dark mode). */
export const ACCENT_SWATCH: Record<AccentPreference, string> = {
  mithril: 'hsl(174 36% 45%)',
  saphir: 'hsl(213 48% 50%)',
  amethyst: 'hsl(262 38% 55%)',
  jade: 'hsl(146 32% 42%)',
};

const THEME_STORAGE_KEY = 'skyblock_theme_v1';
const ACCENT_STORAGE_KEY = 'skyblock_accent_v1';

/** Title bar overlay colors must match `sky.surface` + `slate-300` of tailwind.config.js. */
const TITLE_BAR: Record<ResolvedTheme, { color: string; symbolColor: string }> = {
  dark: { color: '#191b1f', symbolColor: '#bfc3c9' },
  light: { color: '#eef0f3', symbolColor: '#363a40' },
};

export function loadThemePreference(): ThemePreference {
  try {
    const raw = window.localStorage.getItem(THEME_STORAGE_KEY);
    return raw === 'dark' || raw === 'light' || raw === 'system' ? raw : 'system';
  } catch {
    return 'system';
  }
}

export function loadAccentPreference(): AccentPreference {
  try {
    const raw = window.localStorage.getItem(ACCENT_STORAGE_KEY);
    return (ACCENT_OPTIONS as readonly string[]).includes(raw ?? '') ? (raw as AccentPreference) : 'mithril';
  } catch {
    return 'mithril';
  }
}

function systemTheme(): ResolvedTheme {
  return window.matchMedia?.('(prefers-color-scheme: light)').matches ? 'light' : 'dark';
}

export function resolveTheme(pref: ThemePreference): ResolvedTheme {
  return pref === 'system' ? systemTheme() : pref;
}

export function applyTheme(theme: ResolvedTheme): void {
  document.documentElement.classList.toggle('light', theme === 'light');
  window.skyblockDesktop?.syncDesktopSettings?.({ titleBar: TITLE_BAR[theme] });
}

/** Theme + accent preference persisted per device (localStorage) and applied to <html>. */
export function useTheme() {
  const [preference, setPreferenceState] = useState<ThemePreference>(loadThemePreference);
  const [accent, setAccentState] = useState<AccentPreference>(loadAccentPreference);

  useEffect(() => {
    document.documentElement.dataset.accent = accent;
  }, [accent]);

  const setAccent = useCallback((next: AccentPreference) => {
    setAccentState(next);
    try {
      window.localStorage.setItem(ACCENT_STORAGE_KEY, next);
    } catch {
      // Storage unavailable: accent lasts for this session only
    }
  }, []);

  useEffect(() => {
    applyTheme(resolveTheme(preference));
    if (preference !== 'system' || !window.matchMedia) return;
    const mq = window.matchMedia('(prefers-color-scheme: light)');
    const onChange = () => applyTheme(resolveTheme('system'));
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, [preference]);

  const setPreference = useCallback((next: ThemePreference) => {
    setPreferenceState(next);
    try {
      window.localStorage.setItem(THEME_STORAGE_KEY, next);
    } catch {
      // Storage unavailable: preference lasts for this session only
    }
  }, []);

  return { preference, setPreference, accent, setAccent };
}
