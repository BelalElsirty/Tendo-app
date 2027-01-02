import { describe, expect, it } from 'vitest';
import { canBePureBlack, THEME_NAMES, themeFor, themes, type Palette } from '../tokens';

const channels = (hex: string) => [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16) / 255);

function luminance(hex: string) {
  const [r, g, b] = channels(hex).map(v => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function contrast(a: string, b: string) {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

function hue(hex: string) {
  const [r, g, b] = channels(hex);
  const max = Math.max(r, g, b);
  const d = max - Math.min(r, g, b);
  return 60 * (max === r ? ((g - b) / d + 6) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4);
}

/** WCAG AA for body text. */
const AA = 4.5;
const PAIRS: [keyof Palette, keyof Palette][] = [['text', 'bg'], ['soft', 'bg'], ['danger', 'bg'], ['text', 'fill'], ['onAccent', 'accent']];

describe.each(THEME_NAMES)('%s theme', name => {
  it.each([false, true])('keeps text readable on every surface (pure black: %s)', pureBlack => {
    const t = themeFor(name, pureBlack);
    for (const s of ['ground', 'panel', 'band'] as const) {
      for (const [fg, bg] of PAIRS) expect(contrast(t[s][fg], t[s][bg]), `${s}: ${fg} on ${bg}`).toBeGreaterThanOrEqual(AA);
      // Outlines that carry meaning need 3:1.
      expect(contrast(t[s].mark, t[s].bg), `${s}: mark`).toBeGreaterThanOrEqual(3);
    }
  });

  it('is split-complementary: both other hues sit about 150 degrees from the base', () => {
    const t = themes[name];
    const base = hue(t.ground.bg);
    for (const other of [t.panel.bg, t.band.bg]) {
      const gap = Math.abs(hue(other) - base);
      expect(Math.abs(Math.min(gap, 360 - gap) - 150)).toBeLessThanOrEqual(5);
    }
  });
});

describe('themeFor', () => {
  it('only blackens dark themes', () => {
    expect(themeFor('teal', true).ground.bg).toBe('#000000');
    expect(themeFor('indigo', true).ground.bg).toBe('#000000');
    expect(themeFor('daylight', true)).toBe(themes.daylight);
    expect(THEME_NAMES.filter(canBePureBlack)).toEqual(['teal', 'indigo']);
  });

  it('falls back to teal for a theme this build does not know', () => {
    expect(themeFor('neon' as never)).toBe(themes.teal);
    expect(themeFor(undefined)).toBe(themes.teal);
  });
});
