import { describe, expect, it } from 'vitest';

import { palette, type ColorName } from './tokens';

/** WCAG relative luminance and contrast ratio for two #rrggbb colors. */
function luminance(hex: string): number {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);
  const channel = (c: number) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
  return 0.2126 * channel(r) + 0.7152 * channel(g) + 0.0722 * channel(b);
}

function contrast(a: string, b: string): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

/** [foreground, background, minimum ratio, what it is] */
const PAIRS: [ColorName, ColorName, number, string][] = [
  ['text', 'background', 4.5, 'body text on the page'],
  ['text', 'surfaceRaised', 4.5, 'body text on a card'],
  ['textMuted', 'surfaceRaised', 4.5, 'muted text on a card'],
  ['textMuted', 'surfaceRaised2', 4.5, 'muted text on tiles and selected segments'],
  ['textMuted', 'background', 4.5, 'muted text on the page'],
  ['textSubtle', 'background', 3, 'hints and placeholders'],
  ['textInverted', 'primary', 4.5, 'button label on the primary color'],
  ['primary', 'background', 4.5, 'links, the primary color as text'],
  ['primaryOnSoft', 'primarySoft', 4.5, 'labels on the soft tint (chips, active tab)'],
  ['success', 'successSoft', 4.5, 'success text on its tint'],
  ['accentOnSoft', 'accentSoft', 4.5, 'finished status label'],
  ['info', 'infoSoft', 4.5, 'wishlist status label'],
  ['danger', 'dangerSoft', 4.5, 'danger text on its tint'],
  ['warning', 'warningSoft', 4.5, 'warning text on its tint'],
  ['accent', 'background', 3, 'gilt icons on the page'],
  ['onHero', 'hero', 4.5, 'text on the focal hero card'],
  ['heroAccent', 'hero', 3, 'progress bar and gold on the hero card'],
  ['onHeroAccent', 'heroAccent', 4.5, 'label on the gold hero button'],
];

describe.each(['light', 'dark'] as const)('%s palette', (mode) => {
  const colors = palette[mode];

  it.each(PAIRS)('%s on %s is readable (%s : 1) — %s', (foreground, background, minimum) => {
    expect(contrast(colors[foreground], colors[background])).toBeGreaterThanOrEqual(minimum);
  });

  it('keeps background and surface identical, so cards and the tab bar never split the screen', () => {
    expect(colors.surface).toBe(colors.background);
  });
});

describe('palette shape', () => {
  it('defines exactly the same colors in light and dark', () => {
    expect(Object.keys(palette.dark).sort()).toEqual(Object.keys(palette.light).sort());
  });
});
