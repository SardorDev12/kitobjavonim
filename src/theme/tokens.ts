/**
 * Design tokens.
 *
 * One brand palette, in a light and a dark version ("Forest & Gilt"): deep
 * forest green as the primary — the same green as the app icon and splash
 * screen — a gilt (gold) accent used sparingly for stars and highlights, warm
 * paper neutrals in light mode and a green-black base in dark mode. The only
 * choice a person makes is light / dark / follow-the-phone (Profile →
 * Appearance); there are no alternative color themes.
 *
 * `background` and `surface` are deliberately the same value in both modes:
 * cards and the tab bar use `surface`, and any gap between the two reads as two
 * different background colors split across the screen.
 *
 * Every text/background pair below was checked against the WCAG contrast
 * targets (4.5 : 1 for text, 3 : 1 for icons and large text) — see
 * palette.test.ts, which fails if an edit breaks one of them.
 *
 * success/danger/warning are status colors and keep their own hues, so a
 * green "finished" chip is told apart from the green brand by its tint and its
 * label, not by being a different green.
 */
export const palette = {
  light: {
    // Pure white page; fields, bars and tiles use neutral greys so nothing tints it warm.
    background: '#FFFFFF',
    surface: '#FFFFFF',
    surfaceSunken: '#F2F2F2',
    surfaceRaised: '#FFFFFF',
    // One step above surfaceRaised: icon tiles, selected segments, hover on cards.
    surfaceRaised2: '#F6F6F6',

    border: '#E7E7E7',
    borderStrong: '#D4D4D4',

    text: '#18221D',
    textMuted: '#55625B',
    textSubtle: '#76827B',
    textInverted: '#FCFAF5',

    primary: '#1F5C4A',
    primaryHover: '#174A3B',
    primarySoft: '#DFEDE6',
    primaryOnSoft: '#14412F',

    accent: '#A98427',
    accentSoft: '#FBF3DC',
    // Gold as text on accentSoft (the plain accent is for icons and is too light for small text).
    accentOnSoft: '#80621A',
    // Blue for the wishlist ("want to read").
    info: '#33607F',
    infoSoft: '#DDE8F0',

    // The one deep-green focal card (the book you are reading), with its own text and gold button colors.
    hero: '#143F32',
    onHero: '#F4F2E9',
    heroAccent: '#EBCB7F',
    onHeroAccent: '#2A2108',

    success: '#2A7048',
    successSoft: '#DDEEE3',
    danger: '#B03A2E',
    dangerSoft: '#F8E1DD',
    warning: '#8A5C10',
    warningSoft: '#F8ECD0',

    overlay: 'rgba(16, 28, 22, 0.45)',
    skeleton: '#EBEBEB',
  },
  dark: {
    // Neutral greys (Chrome's dark mode steps): the page is #202124, cards sit one
    // step above it (#292A2D), tiles and selected segments one more (#35363A), and
    // fields and bars use #303134. The only saturated color is the mint `primary`,
    // so it means "act here".
    background: '#202124',
    surface: '#202124',
    surfaceSunken: '#303134',
    surfaceRaised: '#292A2D',
    surfaceRaised2: '#35363A',

    border: '#3C4043',
    borderStrong: '#4D5156',

    text: '#E8EAED',
    textMuted: '#9AA0A6',
    textSubtle: '#8A8F94',
    textInverted: '#0B1F17',

    primary: '#78C8A4',
    primaryHover: '#8DD4B3',
    primarySoft: '#25382F',
    primaryOnSoft: '#A9DCC3',

    accent: '#E2C37C',
    accentSoft: '#342E1A',
    accentOnSoft: '#E2C37C',
    info: '#8DB6D9',
    infoSoft: '#25313C',

    hero: '#1F4A3C',
    onHero: '#EEF2EF',
    heroAccent: '#EBCB7F',
    onHeroAccent: '#2A2108',

    success: '#7CC298',
    successSoft: '#243628',
    danger: '#EE8A7B',
    dangerSoft: '#3E2724',
    warning: '#E0AE55',
    warningSoft: '#33270F',

    overlay: 'rgba(0, 0, 0, 0.6)',
    skeleton: '#303134',
  },
} as const;

export type ColorName = keyof typeof palette.light;
export type Colors = Record<ColorName, string>;

/** 4pt base grid. */
export const spacing = {
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 24,
  '2xl': 32,
  '3xl': 48,
  '4xl': 64,
} as const;

export const radius = {
  sm: 6,
  md: 10,
  lg: 14,
  xl: 20,
  pill: 999,
} as const;

export const typography = {
  display: { fontSize: 30, lineHeight: 36, fontWeight: '700' },
  title: { fontSize: 22, lineHeight: 28, fontWeight: '700' },
  heading: { fontSize: 18, lineHeight: 24, fontWeight: '600' },
  body: { fontSize: 16, lineHeight: 23, fontWeight: '400' },
  bodyStrong: { fontSize: 16, lineHeight: 23, fontWeight: '600' },
  label: { fontSize: 14, lineHeight: 20, fontWeight: '500' },
  caption: { fontSize: 13, lineHeight: 18, fontWeight: '400' },
  micro: { fontSize: 11, lineHeight: 15, fontWeight: '600' },
} as const;

export type TypographyVariant = keyof typeof typography;

/**
 * Width breakpoints. The same component tree serves phone, tablet and desktop,
 * so layout decisions key off these rather off platform.
 */
export const breakpoints = {
  /** phones */
  sm: 0,
  /** large phones landscape, small tablets */
  md: 600,
  /** tablets */
  lg: 900,
  /** desktop */
  xl: 1200,
} as const;

export type Breakpoint = keyof typeof breakpoints;

/**
 * How wide a page's content may grow on desktop, by what the page is for —
 * a form reads best narrow, a reading page medium, a two-column detail page a
 * little wider, and a browsing page (library grid/table) widest. Phones are
 * unaffected: they are always narrower than the smallest of these.
 */
export const contentWidths = { form: 600, page: 800, detail: 960, browse: 1200 } as const;
export type ContentSize = keyof typeof contentWidths;

/** Widest any page's content gets (the "browse" tier). */
export const maxContentWidth = contentWidths.browse;

export const shadow = {
  card: {
    shadowColor: '#0E1A14',
    shadowOpacity: 0.06,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 2 },
    elevation: 2,
  },
  raised: {
    shadowColor: '#0E1A14',
    shadowOpacity: 0.12,
    shadowRadius: 20,
    shadowOffset: { width: 0, height: 6 },
    elevation: 6,
  },
} as const;
