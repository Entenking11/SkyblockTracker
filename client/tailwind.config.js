import defaultColors from 'tailwindcss/colors.js';

/**
 * Theme system
 * ------------
 * Every color family the UI uses is routed through CSS variables (`--c-<family>-<shade>` as "R G B"),
 * so the whole app switches between dark and light by toggling `html.light`.
 *
 * - `slate` is replaced by a neutral "deepslate" grey (no blue cast) with its own light ramp,
 *   tuned so 400/500 stay ≥ 4.5:1 against surfaces in both themes (WCAG AA).
 * - `teal` is the user-selectable accent (see ACCENTS); emerald/amber/rose are muted status colors.
 *   All colored families are mirrored in light mode (300 → 800, 400 → 700 …) so tinted text stays readable.
 * - `white` means "strongest foreground": white in dark mode, near-black in light mode.
 */

const SHADES = ['50', '100', '200', '300', '400', '500', '600', '700', '800', '900', '950'];

const NEUTRAL_DARK = {
  50: '#f7f8f9',
  100: '#eceef0',
  200: '#d9dce0',
  300: '#bfc3c9',
  400: '#a2a7ae',
  500: '#868c94',
  600: '#5f646b',
  700: '#42464c',
  800: '#2b2e33',
  900: '#1c1e22',
  950: '#121316',
};

const NEUTRAL_LIGHT = {
  50: '#0f1012',
  100: '#17191c',
  200: '#24272b',
  300: '#363a40',
  400: '#4a4f56',
  500: '#5c6168',
  600: '#868b92',
  700: '#c4c8cd',
  800: '#dde0e4',
  900: '#eceef0',
  950: '#f5f6f7',
};

/** Light-mode mirror for colored families: keeps tinted text dark enough on light backgrounds. */
const LIGHT_MIRROR = {
  50: '950',
  100: '900',
  200: '800',
  300: '800',
  400: '700',
  500: '600',
  600: '600',
  700: '500',
  800: '300',
  900: '200',
  950: '100',
};

/** Lightness per shade for generated (muted) palettes. Saturation stays low so nothing glows on dark. */
const SHADE_LIGHTNESS = { 50: 96, 100: 91, 200: 83, 300: 72, 400: 62, 500: 52, 600: 43, 700: 35, 800: 27, 900: 20, 950: 13 };

/**
 * Selectable accent colors (user setting). The accent is exposed as the `teal` family, so every
 * existing `teal-*` class follows the chosen accent. Names follow SkyBlock materials.
 */
const ACCENTS = {
  mithril: { hue: 174, sat: 46 },
  saphir: { hue: 213, sat: 58 },
  amethyst: { hue: 262, sat: 50 },
  jade: { hue: 146, sat: 42 },
};
const DEFAULT_ACCENT = 'amethyst';

/** Status colors, muted the same way: done, forge/time, error. */
const MUTED_FAMILIES = {
  emerald: { hue: 150, sat: 48 },
  amber: { hue: 38, sat: 74 },
  rose: { hue: 352, sat: 62 },
};

/** Rarity / gem colors stay Tailwind's own values (they mirror the game's colors). */
const COLORED_FAMILIES = ['sky', 'purple', 'fuchsia', 'cyan', 'yellow', 'pink', 'lime', 'green', 'zinc'];

/** Surfaces: elevation = lighter. Light mode is a soft cool grey, never pure white. */
const SURFACES = {
  dark: {
    bg: '#121316',
    surface: '#191b1f',
    elevated: '#202327',
    hover: '#272a2f',
    border: '#2a2d32',
    'border-strong': '#3a3e44',
  },
  light: {
    bg: '#e3e6ea',
    surface: '#eef0f3',
    elevated: '#f4f5f7',
    hover: '#e1e4e8',
    border: '#d3d7dc',
    'border-strong': '#bfc4ca',
  },
};

function hexToRgb(hex) {
  const h = hex.replace('#', '');
  const n = parseInt(h.length === 3 ? h.split('').map((c) => c + c).join('') : h, 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function hslToRgb(h, s, l) {
  s /= 100;
  l /= 100;
  const c = (1 - Math.abs(2 * l - 1)) * s;
  const x = c * (1 - Math.abs(((h / 60) % 2) - 1));
  const m = l - c / 2;
  const [r, g, b] =
    h < 60 ? [c, x, 0] : h < 120 ? [x, c, 0] : h < 180 ? [0, c, x] : h < 240 ? [0, x, c] : h < 300 ? [x, 0, c] : [c, 0, x];
  return [r, g, b].map((v) => Math.round((v + m) * 255));
}

const channels = (rgb) => rgb.join(' ');
const hexToChannels = (hex) => channels(hexToRgb(hex));
const mix = (a, b, t) => a.map((v, i) => Math.round(v * (1 - t) + b[i] * t));

function generatedScale({ hue, sat }) {
  return Object.fromEntries(SHADES.map((s) => [s, hslToRgb(hue, sat, SHADE_LIGHTNESS[s])]));
}

const v = (name) => `rgb(var(--c-${name}) / <alpha-value>)`;

function familyColors(family) {
  return Object.fromEntries(SHADES.map((s) => [s, v(`${family}-${s}`)]));
}

function scaleVars(family, scale) {
  const dark = {};
  const light = {};
  for (const s of SHADES) {
    dark[`--c-${family}-${s}`] = channels(scale[s]);
    light[`--c-${family}-${s}`] = channels(scale[LIGHT_MIRROR[s]]);
  }
  return { dark, light };
}

function accentVars(accent) {
  const scale = generatedScale(accent);
  const { dark, light } = scaleVars('teal', scale);
  const tint = hslToRgb(accent.hue, accent.sat + 10, 50);
  dark['--c-surface-selected'] = channels(mix(hexToRgb(SURFACES.dark.surface), tint, 0.14));
  light['--c-surface-selected'] = channels(mix(hexToRgb(SURFACES.light.elevated), tint, 0.14));
  dark['--c-accent-fill'] = channels(hslToRgb(accent.hue, accent.sat + 4, 35));
  dark['--c-accent-fill-hover'] = channels(hslToRgb(accent.hue, accent.sat + 4, 40));
  light['--c-accent-fill'] = channels(hslToRgb(accent.hue, accent.sat + 4, 33));
  light['--c-accent-fill-hover'] = channels(hslToRgb(accent.hue, accent.sat + 4, 28));
  return { dark, light };
}

function buildThemeVars() {
  const dark = {};
  const light = {};
  for (const s of SHADES) {
    dark[`--c-slate-${s}`] = hexToChannels(NEUTRAL_DARK[s]);
    light[`--c-slate-${s}`] = hexToChannels(NEUTRAL_LIGHT[s]);
  }
  for (const [family, spec] of Object.entries(MUTED_FAMILIES)) {
    const vars = scaleVars(family, generatedScale(spec));
    Object.assign(dark, vars.dark);
    Object.assign(light, vars.light);
  }
  for (const family of COLORED_FAMILIES) {
    const scale = Object.fromEntries(SHADES.map((s) => [s, hexToRgb(defaultColors[family][s])]));
    const vars = scaleVars(family, scale);
    Object.assign(dark, vars.dark);
    Object.assign(light, vars.light);
  }
  for (const [key, hex] of Object.entries(SURFACES.dark)) dark[`--c-surface-${key}`] = hexToChannels(hex);
  for (const [key, hex] of Object.entries(SURFACES.light)) light[`--c-surface-${key}`] = hexToChannels(hex);
  const defaults = accentVars(ACCENTS[DEFAULT_ACCENT]);
  Object.assign(dark, defaults.dark);
  Object.assign(light, defaults.light);
  dark['--c-white'] = '255 255 255';
  light['--c-white'] = '17 19 22';
  dark['--c-on-accent'] = '255 255 255';
  light['--c-on-accent'] = '255 255 255';

  const base = { ':root': { ...dark, colorScheme: 'dark' }, 'html.light': { ...light, colorScheme: 'light' } };
  for (const [name, spec] of Object.entries(ACCENTS)) {
    const vars = accentVars(spec);
    base[`html[data-accent='${name}']`] = vars.dark;
    base[`html.light[data-accent='${name}']`] = vars.light;
  }
  return base;
}

/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        white: v('white'),
        slate: familyColors('slate'),
        teal: familyColors('teal'),
        ...Object.fromEntries(Object.keys(MUTED_FAMILIES).map((f) => [f, familyColors(f)])),
        ...Object.fromEntries(COLORED_FAMILIES.map((f) => [f, familyColors(f)])),
        sky: {
          ...familyColors('sky'),
          bg: v('surface-bg'),
          surface: v('surface-surface'),
          elevated: v('surface-elevated'),
          hover: v('surface-hover'),
          selected: v('surface-selected'),
          border: v('surface-border'),
          'border-strong': v('surface-border-strong'),
        },
        accent: {
          DEFAULT: v('accent-fill'),
          hover: v('accent-fill-hover'),
          on: v('on-accent'),
        },
      },
      fontFamily: {
        sans: ['"Inter Variable"', 'Inter', 'system-ui', '-apple-system', '"Segoe UI"', 'sans-serif'],
        display: ['"Chakra Petch"', '"Inter Variable"', 'system-ui', 'sans-serif'],
      },
      transitionTimingFunction: {
        enter: 'cubic-bezier(.2,.8,.2,1)',
        exit: 'cubic-bezier(.4,0,1,1)',
      },
    },
  },
  plugins: [
    function themeVariables({ addBase }) {
      addBase(buildThemeVars());
    },
  ],
};
