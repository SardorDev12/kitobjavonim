import type { NativeScrollEvent, NativeSyntheticEvent } from 'react-native';

/**
 * Where each tab's list is currently scrolled, so the app-wide pull-to-refresh
 * (components/AppRefresh.tsx) only reacts when the visible tab is resting at
 * its very top. Tabs report with scrollTopReporter('<route>') on their list.
 */
const tops: Record<string, number> = {};

export function isScrolledToTop(key: string): boolean {
  return (tops[key] ?? 0) <= 2;
}

export function scrollTopReporter(key: string) {
  return (event: NativeSyntheticEvent<NativeScrollEvent>) => {
    tops[key] = event.nativeEvent.contentOffset.y;
  };
}
