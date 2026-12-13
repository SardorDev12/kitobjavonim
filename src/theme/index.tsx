import AsyncStorage from '@react-native-async-storage/async-storage';
import { createContext, use, useCallback, useEffect, useMemo, useState, type ReactNode } from 'react';
import { useColorScheme, useWindowDimensions } from 'react-native';

import {
  breakpoints,
  contentWidths,
  maxContentWidth,
  palette,
  radius,
  shadow,
  spacing,
  typography,
  type Breakpoint,
  type Colors,
} from './tokens';

export * from './tokens';

export type ThemeMode = 'light' | 'dark' | 'system';

export const THEME_MODES: readonly ThemeMode[] = ['light', 'dark', 'system'] as const;

const MODE_STORAGE_KEY = 'settings.themeMode';
// The old color-theme picker saved its choice here; it is cleared once so the
// leftover value doesn't sit on the device forever.
const LEGACY_COLOR_THEME_STORAGE_KEY = 'settings.colorTheme';

type Theme = {
  colors: Colors;
  scheme: 'light' | 'dark';
  /** The user's stored preference — distinct from `scheme`, which is the resolved value 'system' maps to. */
  mode: ThemeMode;
  setMode: (mode: ThemeMode) => void;
  /**
   * False until the stored preference (or its absence) has been read from
   * AsyncStorage — root _layout.tsx keeps the native splash screen up
   * until this flips true, so a device with a stored 'dark'/'system'
   * preference never briefly paints the `mode: 'light'` default first and
   * flashes light-then-dark right after the splash screen disappears.
   */
  modeLoaded: boolean;
  /**
   * Which surface a kind of element sits on. In light mode they are all the
   * page color (separated by borders); in dark mode each is a step on the
   * surface ladder: bars (sidebar, tab bar), cards and round controls sit one
   * step above the page on `surfaceRaised`; fields and floating sheets/dialogs one
   * more step up on `surfaceRaised2`.
   */
  layer: { card: string; floating: string; control: string; field: string; bar: string };
  spacing: typeof spacing;
  radius: typeof radius;
  typography: typeof typography;
  shadow: typeof shadow;
};

const ThemeContext = createContext<Theme | null>(null);

function layerFor(scheme: 'light' | 'dark') {
  const c = palette[scheme];
  return scheme === 'dark'
    ? { card: c.surfaceRaised, floating: c.surfaceRaised2, control: c.surfaceRaised, field: c.surfaceRaised2, bar: c.surfaceRaised }
    : { card: c.surface, floating: c.surface, control: c.surface, field: c.surface, bar: c.surface };
}

export function ThemeProvider({ children }: { children: ReactNode }) {
  const systemScheme = useColorScheme() === 'dark' ? 'dark' : 'light';

  // Defaults to light rather than following the system, so a visitor whose OS
  // happens to be in dark mode is not surprised by an unrequested dark site —
  // 'system' is available, but it is a choice, not the starting point.
  const [mode, setModeState] = useState<ThemeMode>('light');
  const [modeLoaded, setModeLoaded] = useState(false);

  useEffect(() => {
    let cancelled = false;
    AsyncStorage.getItem(MODE_STORAGE_KEY)
      .then((stored) => {
        if (!cancelled && stored && THEME_MODES.includes(stored as ThemeMode)) {
          setModeState(stored as ThemeMode);
        }
      })
      .catch(() => {})
      .finally(() => {
        if (!cancelled) setModeLoaded(true);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  // One-off cleanup of the retired color-theme setting.
  useEffect(() => {
    AsyncStorage.removeItem(LEGACY_COLOR_THEME_STORAGE_KEY).catch(() => {});
  }, []);

  const setMode = useCallback((next: ThemeMode) => {
    setModeState(next);
    AsyncStorage.setItem(MODE_STORAGE_KEY, next).catch(() => {});
  }, []);

  const scheme = mode === 'system' ? systemScheme : mode;

  const value = useMemo<Theme>(
    () => ({
      colors: palette[scheme],
      scheme,
      mode,
      setMode,
      modeLoaded,
      layer: layerFor(scheme),
      spacing,
      radius,
      typography,
      shadow,
    }),
    [scheme, mode, setMode, modeLoaded]
  );

  return <ThemeContext value={value}>{children}</ThemeContext>;
}

export function useTheme(): Theme {
  const theme = use(ThemeContext);
  if (!theme) throw new Error('useTheme must be used inside <ThemeProvider>');
  return theme;
}

/**
 * Layout information derived from window width.
 *
 * One component tree serves phone, tablet and desktop, so screens branch on
 * `breakpoint` / `isWide` rather than on Platform.OS. A phone in landscape and a
 * small tablet should lay out the same way, and this is what makes that true.
 */
export function useLayout() {
  const { width, height } = useWindowDimensions();

  return useMemo(() => {
    const breakpoint: Breakpoint =
      width >= breakpoints.xl ? 'xl' : width >= breakpoints.lg ? 'lg' : width >= breakpoints.md ? 'md' : 'sm';

    return {
      width,
      height,
      breakpoint,
      /** Tablet and up — safe to show two panes or a sidebar. */
      isWide: width >= breakpoints.lg,
      /** Anything past a phone — grids can gain columns here. */
      isCompact: width < breakpoints.md,
      maxContentWidth,
      contentWidths,
      /** Side padding of a page: 16 on phones, 32 on desktop, 40 on large monitors. */
      pagePadding: width >= breakpoints.xl ? 40 : width >= breakpoints.lg ? 32 : spacing.lg,
    };
  }, [width, height]);
}
