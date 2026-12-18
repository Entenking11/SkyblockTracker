import { useCallback, useEffect, useState } from 'react';

/** Must match the styles in tailwind.config.js (SURFACES). */
export const STYLE_OPTIONS = ['klar', 'mitternacht', 'tief', 'light'] as const;
export type StylePreference = (typeof STYLE_OPTIONS)[number];

/** Must match ACCENTS in tailwind.config.js. */
export const ACCENT_OPTIONS = ['mithril', 'saphir', 'amethyst', 'jade', 'amber'] as const;
export type AccentPreference = (typeof ACCENT_OPTIONS)[number];

/** Must match the `html[data-bg]` rules in index.css. */
export const BACKGROUND_OPTIONS = ['glow', 'dots', 'grain', 'crystal', 'contours', 'grid', 'none'] as const;
export type BackgroundPreference = (typeof BACKGROUND_OPTIONS)[number];

/** Swatches for the pickers. */
export const ACCENT_SWATCH: Record<AccentPreference, string> = {
  mithril: 'hsl(174 60% 52%)',
  saphir: 'hsl(213 78% 60%)',
  amethyst: 'hsl(262 80% 66%)',
  jade: 'hsl(146 56% 50%)',
  amber: 'hsl(36 90% 56%)',
};
export const STYLE_SWATCH: Record<StylePreference, { bg: string; surface: string; text: string }> = {
  klar: { bg: '#121316', surface: '#202327', text: '#e3e5e8' },
  mitternacht: { bg: 'hsl(226 32% 8.5%)', surface: 'hsl(226 24% 16%)', text: 'hsl(226 18% 89%)' },
  tief: { bg: '#08080a', surface: '#1f2023', text: '#f3f4f6' },
  light: { bg: '#e3e6ea', surface: '#f4f5f7', text: '#24272b' },
};

const STYLE_STORAGE_KEY = 'skyblock_style_v1';
const LEGACY_THEME_KEY = 'skyblock_theme_v1';
const ACCENT_STORAGE_KEY = 'skyblock_accent_v1';
const BACKGROUND_STORAGE_KEY = 'skyblock_bg_v1';

/** Title bar overlay (Electron window buttons) matches the top bar: `sky.surface` + `slate-300` of each style. */
const TITLE_BAR: Record<StylePreference, { color: string; symbolColor: string }> = {
  klar: { color: '#191b1f', symbolColor: '#cdd1d6' },
  tief: { color: '#16171a', symbolColor: '#cdd1d6' },
  mitternacht: { color: '#171d2a', symbolColor: '#c4c9d4' },
  light: { color: '#eef0f3', symbolColor: '#363a40' },
};

function readStorage(key: string): string | null {
  try {
    return window.localStorage.getItem(key);
  } catch {
    return null;
  }
}

function writeStorage(key: string, value: string): void {
  try {
    window.localStorage.setItem(key, value);
  } catch {
    // Storage unavailable: the choice lasts for this session only
  }
}

export function loadStylePreference(): StylePreference {
  const raw = readStorage(STYLE_STORAGE_KEY);
  if ((STYLE_OPTIONS as readonly string[]).includes(raw ?? '')) return raw as StylePreference;
  // Older versions stored dark / light / system.
  const legacy = readStorage(LEGACY_THEME_KEY);
  if (legacy === 'light') return 'light';
  if (legacy === 'system' && window.matchMedia?.('(prefers-color-scheme: light)').matches) return 'light';
  return 'klar';
}

export function loadAccentPreference(): AccentPreference {
  const raw = readStorage(ACCENT_STORAGE_KEY);
  return (ACCENT_OPTIONS as readonly string[]).includes(raw ?? '') ? (raw as AccentPreference) : 'amethyst';
}

export function loadBackgroundPreference(): BackgroundPreference {
  const raw = readStorage(BACKGROUND_STORAGE_KEY);
  return (BACKGROUND_OPTIONS as readonly string[]).includes(raw ?? '') ? (raw as BackgroundPreference) : 'glow';
}

export function applyStyle(style: StylePreference): void {
  const root = document.documentElement;
  root.classList.toggle('light', style === 'light');
  root.dataset.style = style;
  window.skyblockDesktop?.syncDesktopSettings?.({ titleBar: TITLE_BAR[style] });
}

/** Style, accent and background, persisted per device (localStorage) and applied to <html>. */
export function useTheme() {
  const [style, setStyleState] = useState<StylePreference>(loadStylePreference);
  const [accent, setAccentState] = useState<AccentPreference>(loadAccentPreference);
  const [background, setBackgroundState] = useState<BackgroundPreference>(loadBackgroundPreference);

  useEffect(() => applyStyle(style), [style]);
  useEffect(() => {
    document.documentElement.dataset.accent = accent;
  }, [accent]);
  useEffect(() => {
    document.documentElement.dataset.bg = background;
  }, [background]);

  const setStyle = useCallback((next: StylePreference) => {
    setStyleState(next);
    writeStorage(STYLE_STORAGE_KEY, next);
  }, []);
  const setAccent = useCallback((next: AccentPreference) => {
    setAccentState(next);
    writeStorage(ACCENT_STORAGE_KEY, next);
  }, []);
  const setBackground = useCallback((next: BackgroundPreference) => {
    setBackgroundState(next);
    writeStorage(BACKGROUND_STORAGE_KEY, next);
  }, []);

  return { style, setStyle, accent, setAccent, background, setBackground };
}

export type ThemeControls = ReturnType<typeof useTheme>;
