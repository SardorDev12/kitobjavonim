import { useIsFetching } from '@tanstack/react-query';
import { useEffect, useRef, useState } from 'react';
import { Animated, Easing, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useTheme } from '@/theme';
import { USE_NATIVE_DRIVER } from '@/lib/nativeDriver';

// A request that finishes within this long never shows the bar at all, so a
// quick refresh doesn't make it flash.
const SHOW_AFTER_MS = 250;
const BAR_HEIGHT = 3;

/**
 * The thin line along the top of the screen that runs while the app is
 * loading something — the same cue YouTube gives. It follows React Query:
 * whenever any request is in flight for longer than a moment, a short segment
 * sweeps across; it disappears when everything has settled.
 */
export function TopProgressBar() {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const fetching = useIsFetching() > 0;
  const [visible, setVisible] = useState(false);
  const [width, setWidth] = useState(0);
  const sweep = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (fetching) {
      const timer = setTimeout(() => setVisible(true), SHOW_AFTER_MS);
      return () => clearTimeout(timer);
    }
    setVisible(false);
  }, [fetching]);

  useEffect(() => {
    if (!visible) return;
    sweep.setValue(0);
    const loop = Animated.loop(
      Animated.timing(sweep, { toValue: 1, duration: 1100, easing: Easing.inOut(Easing.cubic), useNativeDriver: USE_NATIVE_DRIVER })
    );
    loop.start();
    return () => loop.stop();
  }, [visible, sweep]);

  if (!visible) return null;

  const segment = width * 0.4;
  const translateX = sweep.interpolate({ inputRange: [0, 1], outputRange: [-segment, width] });

  return (
    <View
      pointerEvents="none"
      onLayout={(event) => setWidth(event.nativeEvent.layout.width)}
      style={[styles.track, { top: insets.top, backgroundColor: `${theme.colors.primary}26` }]}
    >
      <Animated.View
        style={{ width: segment, height: BAR_HEIGHT, backgroundColor: theme.colors.primary, transform: [{ translateX }] }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  track: { position: 'absolute', left: 0, right: 0, height: BAR_HEIGHT, overflow: 'hidden', zIndex: 1000 },
});
