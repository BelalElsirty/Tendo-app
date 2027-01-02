// Colour, type and spacing tokens. Each theme is split-complementary: a base hue, plus the two hues
// either side of its complement, used in 60-30-10 proportions.
//
//   ground  60%  the screen
//   panel   30%  the ledger: lists, sheets and whatever is currently chosen
//   band    10%  what needs you now: today's priority (and, as `accent`, the main button)
//
// Components never pick a surface's colours by hand. They ask for "text" or "soft" and get the right
// one for the surface they sit on (see useTheme.ts).

export const THEME_NAMES = ['teal', 'indigo', 'daylight'] as const;
export type ThemeName = (typeof THEME_NAMES)[number];

export interface Palette {
  /** Whether native controls on this surface should draw themselves for a light or dark background. */
  scheme: 'light' | 'dark';
  bg: string;
  /** Main text. Also the solid fill that means "kept" or "chosen", with `bg` on top of it. */
  text: string;
  /** Secondary text and control outlines. */
  soft: string;
  /** Hairlines. */
  line: string;
  /** Tracks, pressed rows and the hold-to-complete sweep. */
  fill: string;
  accent: string;
  onAccent: string;
  /** Outline or underline that points something out. The accent where it is visible, else `text`. */
  mark: string;
  danger: string;
}

export type SurfaceName = 'ground' | 'panel' | 'band';

export interface Theme extends Record<SurfaceName, Palette> {
  label: string;
  note: string;
  /** What to call the accent in copy, for example "Pink days fell below your line". */
  accentName: string;
  scrim: string;
}

const teal: Theme = {
  label: 'Teal', note: 'Deep teal with sand and pink.', accentName: 'Pink', scrim: 'rgba(3,14,16,0.72)',
  ground: {
    scheme: 'dark', bg: '#0C2F33', text: '#EEDCC3', soft: '#A9C0C0', line: '#2C5256', fill: '#1A4145',
    accent: '#E8669A', onAccent: '#0C2F33', mark: '#E8669A', danger: '#FFA793',
  },
  panel: {
    scheme: 'light', bg: '#EEDCC3', text: '#0C2F33', soft: '#48595A', line: '#CDB899', fill: '#DCC6A6',
    accent: '#E8669A', onAccent: '#0C2F33', mark: '#0C2F33', danger: '#96231A',
  },
  band: {
    scheme: 'light', bg: '#E8669A', text: '#0C2F33', soft: '#0C2F33', line: '#C2517F', fill: '#F29BBD',
    accent: '#0C2F33', onAccent: '#EEDCC3', mark: '#0C2F33', danger: '#0C2F33',
  },
};

const indigo: Theme = {
  label: 'Indigo', note: 'Indigo with pale lime and orange.', accentName: 'Orange', scrim: 'rgba(8,8,26,0.72)',
  ground: {
    scheme: 'dark', bg: '#20204F', text: '#DCEBC9', soft: '#B3B4D6', line: '#41427A', fill: '#2F3066',
    accent: '#F28F2E', onAccent: '#20204F', mark: '#F28F2E', danger: '#FFA793',
  },
  panel: {
    scheme: 'light', bg: '#DCEBC9', text: '#20204F', soft: '#4F5470', line: '#B7CAA0', fill: '#C6DBAE',
    accent: '#F28F2E', onAccent: '#20204F', mark: '#20204F', danger: '#96231A',
  },
  band: {
    scheme: 'light', bg: '#F28F2E', text: '#20204F', soft: '#20204F', line: '#CC7217', fill: '#F8B673',
    accent: '#20204F', onAccent: '#DCEBC9', mark: '#20204F', danger: '#20204F',
  },
};

const daylight: Theme = {
  label: 'Daylight', note: 'Pale blue with burgundy and yellow.', accentName: 'Yellow', scrim: 'rgba(40,10,17,0.6)',
  ground: {
    scheme: 'light', bg: '#D9E6EB', text: '#4A1420', soft: '#6B4A52', line: '#AFC3CB', fill: '#C3D5DC',
    accent: '#F2CB2E', onAccent: '#4A1420', mark: '#4A1420', danger: '#A3231A',
  },
  panel: {
    scheme: 'dark', bg: '#4A1420', text: '#F3E7EA', soft: '#D3B3BA', line: '#713542', fill: '#652936',
    accent: '#F2CB2E', onAccent: '#4A1420', mark: '#F2CB2E', danger: '#FFB0A0',
  },
  band: {
    scheme: 'light', bg: '#F2CB2E', text: '#4A1420', soft: '#4A1420', line: '#CFA90F', fill: '#F8E07F',
    accent: '#4A1420', onAccent: '#F3E7EA', mark: '#4A1420', danger: '#4A1420',
  },
};

export const themes: Record<ThemeName, Theme> = { teal, indigo, daylight };

/** Pure black only makes sense behind a theme whose ground is dark. */
export const canBePureBlack = (name: ThemeName) => (themes[name] ?? teal).ground.scheme === 'dark';

const blackGround = (t: Theme): Theme => ({
  ...t, scrim: 'rgba(0,0,0,0.75)', ground: { ...t.ground, bg: '#000000', fill: '#1C1C1C', line: '#333333', onAccent: '#000000' },
});
const black: Record<ThemeName, Theme> = { teal: blackGround(teal), indigo: blackGround(indigo), daylight };

/** The theme for a pair of settings. An unknown name (data from a newer build) falls back to teal. */
export function themeFor(name: ThemeName | undefined, pureBlack = false): Theme {
  const key = name && name in themes ? name : 'teal';
  return pureBlack ? black[key] : themes[key];
}

export const fonts = {
  500: 'Archivo_500Medium',
  600: 'Archivo_600SemiBold',
  700: 'Archivo_700Bold',
} as const;

/** Archivo Narrow, for numbers only. */
export const numberFont = 'ArchivoNarrow_700Bold';

export type FontWeight = keyof typeof fonts;

/** Side margin of every screen and sheet. Full-width bands undo it with a negative margin. */
export const GUTTER = 22;
