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
  50: '#fbfbfc',
  100: '#f3f4f6',
  200: '#e3e5e8',
  300: '#cdd1d6',
  400: '#aeb3ba',
  500: '#8f959d',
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

/** Lightness per shade for generated palettes. */
const SHADE_LIGHTNESS = { 50: 96, 100: 91, 200: 83, 300: 72, 400: 62, 500: 52, 600: 43, 700: 35, 800: 27, 900: 20, 950: 13 };
/** Accents are a little brighter in the mid shades so they read clearly on dark surfaces. */
const ACCENT_LIGHTNESS = { ...SHADE_LIGHTNESS, 200: 86, 300: 78, 400: 68, 500: 58 };

/**
 * Selectable accent colors (user setting). The accent is exposed as the `teal` family, so every
 * existing `teal-*` class follows the chosen accent. Names follow SkyBlock materials.
 */
const ACCENTS = {
  mithril: { hue: 174, sat: 60 },
  saphir: { hue: 213, sat: 78 },
  amethyst: { hue: 262, sat: 80 },
  jade: { hue: 146, sat: 56 },
  // Amber is too light for white text at a color that still reads as amber, so it gets dark text.
  amber: { hue: 36, sat: 90, darkText: true },
};
const DEFAULT_ACCENT = 'amethyst';

/** Status colors, muted the same way: done, forge/time, error. */
const MUTED_FAMILIES = {
  emerald: { hue: 150, sat: 60 },
  amber: { hue: 38, sat: 86 },
  rose: { hue: 352, sat: 74 },
};

/** Rarity / gem colors stay Tailwind's own values (they mirror the game's colors). */
const COLORED_FAMILIES = ['sky', 'purple', 'fuchsia', 'cyan', 'yellow', 'pink', 'lime', 'green', 'zinc'];

/**
 * Styles. `klar` is the default dark look; `tief` is near-black with more contrast;
 * `mitternacht` is a deep night blue; `light` is a soft cool grey (never pure white).
 * Each style sets the surfaces; mitternacht also tints the greys so text sits in the same hue.
 */
const SURFACES = {
  klar: {
    bg: '#121316',
    surface: '#191b1f',
    elevated: '#202327',
    hover: '#272a2f',
    border: '#2a2d32',
    'border-strong': '#3a3e44',
  },
  tief: {
    bg: '#08080a',
    surface: '#16171a',
    elevated: '#1f2023',
    hover: '#28292d',
    border: '#26272b',
    'border-strong': '#3a3b40',
  },
  mitternacht: {
    bg: 'hsl(226 32% 8.5%)',
    surface: 'hsl(226 27% 12.5%)',
    elevated: 'hsl(226 24% 16%)',
    hover: 'hsl(226 22% 20%)',
    border: 'hsl(226 22% 21.5%)',
    'border-strong': 'hsl(226 18% 29%)',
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

/** Night-blue greys for mitternacht (text and lines carry the same hue as the surfaces). */
const NEUTRAL_MITTERNACHT = {
  50: 'hsl(226 30% 98%)',
  100: 'hsl(226 24% 95%)',
  200: 'hsl(226 18% 89%)',
  300: 'hsl(226 14% 80%)',
  400: 'hsl(226 11% 69%)',
  500: 'hsl(226 9% 59%)',
  600: 'hsl(226 9% 41%)',
  700: 'hsl(226 10% 29%)',
  800: 'hsl(226 14% 19%)',
  900: 'hsl(226 18% 13%)',
  950: 'hsl(226 22% 9%)',
};

function hexToRgb(hex) {
  const hslMatch = /^hsl\(([\d.]+) ([\d.]+)% ([\d.]+)%\)$/.exec(hex);
  if (hslMatch) return hslToRgb(Number(hslMatch[1]), Number(hslMatch[2]), Number(hslMatch[3]));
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

function generatedScale({ hue, sat }, lightness = SHADE_LIGHTNESS) {
  return Object.fromEntries(SHADES.map((s) => [s, hslToRgb(hue, sat, lightness[s])]));
}

/** WCAG contrast of white text on an sRGB color. */
function contrastWithWhite(rgb) {
  const lin = rgb.map((c) => {
    const v = c / 255;
    return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
  });
  const lum = 0.2126 * lin[0] + 0.7152 * lin[1] + 0.0722 * lin[2];
  return 1.05 / (lum + 0.05);
}

/** Brightest fill of this hue that still keeps white button text at 4.5:1 or better. */
function accentFill(hue, sat) {
  for (let l = 58; l > 20; l -= 1) {
    const rgb = hslToRgb(hue, sat, l);
    if (contrastWithWhite(rgb) >= 4.5) return { l, rgb };
  }
  return { l: 20, rgb: hslToRgb(hue, sat, 20) };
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

const DARK_STYLES = ['klar', 'tief', 'mitternacht'];

function selectedTint(accent, surfaceHex) {
  return channels(mix(hexToRgb(surfaceHex), hslToRgb(accent.hue, Math.min(100, accent.sat), 50), 0.16));
}

function accentVars(accent) {
  const scale = generatedScale(accent, ACCENT_LIGHTNESS);
  const { dark, light } = scaleVars('teal', scale);
  const sat = accent.sat - 8;
  if (accent.darkText) {
    dark['--c-surface-selected'] = selectedTint(accent, SURFACES.klar.surface);
    light['--c-surface-selected'] = selectedTint(accent, SURFACES.light.elevated);
    dark['--c-accent-fill'] = channels(hslToRgb(accent.hue, sat, 56));
    dark['--c-accent-fill-hover'] = channels(hslToRgb(accent.hue, sat, 62));
    light['--c-accent-fill'] = channels(hslToRgb(accent.hue, sat, 50));
    light['--c-accent-fill-hover'] = channels(hslToRgb(accent.hue, sat, 45));
    dark['--c-on-accent'] = '28 18 6';
    light['--c-on-accent'] = '28 18 6';
    return { dark, light };
  }
  const fill = accentFill(accent.hue, sat);
  dark['--c-surface-selected'] = selectedTint(accent, SURFACES.klar.surface);
  light['--c-surface-selected'] = selectedTint(accent, SURFACES.light.elevated);
  dark['--c-accent-fill'] = channels(fill.rgb);
  dark['--c-accent-fill-hover'] = channels(hslToRgb(accent.hue, sat, Math.max(20, fill.l - 5)));
  const lightFill = accentFill(accent.hue, sat);
  light['--c-accent-fill'] = channels(hslToRgb(accent.hue, sat, Math.min(lightFill.l, 46)));
  light['--c-accent-fill-hover'] = channels(hslToRgb(accent.hue, sat, Math.min(lightFill.l, 46) - 6));
  dark['--c-on-accent'] = '255 255 255';
  light['--c-on-accent'] = '255 255 255';
  return { dark, light };
}

function surfaceVars(style) {
  return Object.fromEntries(Object.entries(SURFACES[style]).map(([key, value]) => [`--c-surface-${key}`, channels(hexToRgb(value))]));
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
  Object.assign(dark, surfaceVars('klar'));
  Object.assign(light, surfaceVars('light'));
  const defaults = accentVars(ACCENTS[DEFAULT_ACCENT]);
  Object.assign(dark, defaults.dark);
  Object.assign(light, defaults.light);
  dark['--c-white'] = '255 255 255';
  light['--c-white'] = '17 19 22';
  dark['--c-on-accent'] = '255 255 255';
  light['--c-on-accent'] = '255 255 255';

  const base = { ':root': { ...dark, colorScheme: 'dark' }, 'html.light': { ...light, colorScheme: 'light' } };
  base["html[data-style='tief']"] = surfaceVars('tief');
  base["html[data-style='mitternacht']"] = {
    ...surfaceVars('mitternacht'),
    ...Object.fromEntries(SHADES.map((s) => [`--c-slate-${s}`, channels(hexToRgb(NEUTRAL_MITTERNACHT[s]))])),
  };
  for (const [name, spec] of Object.entries(ACCENTS)) {
    const vars = accentVars(spec);
    base[`html[data-accent='${name}']`] = vars.dark;
    base[`html.light[data-accent='${name}']`] = vars.light;
    for (const style of DARK_STYLES.filter((st) => st !== 'klar')) {
      base[`html[data-style='${style}'][data-accent='${name}']`] = {
        '--c-surface-selected': selectedTint(spec, SURFACES[style].surface),
      };
    }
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
