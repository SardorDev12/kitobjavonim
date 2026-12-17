import Ionicons from '@/components/Ionicons';
import { useQueryClient } from '@tanstack/react-query';
import { useRef, useState, type ReactNode } from 'react';
import { ActivityIndicator, Animated, PanResponder, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { isScrolledToTop } from '@/features/refresh/appRefresh';
import { useTheme } from '@/theme';
import { USE_NATIVE_DRIVER } from '@/lib/nativeDriver';

// A deliberate pull: the finger has to travel about 160 dp from a tab that was
// already resting at its top before the refresh fires, and a sideways or slow
// scroll-up never counts.
const RESISTANCE = 0.5;
const TRIGGER = 80;
const MAX_PULL = 110;
const SHOW_AFTER = 24;
const MIN_SPINNER_MS = 700;
const BADGE_SIZE = 40;

/**
 * App-wide pull-to-refresh: pulling down from the top of any tab refetches all
 * of the app's data (library, reading, exchange listings, profile…), not just
 * the list being looked at. Native only — the web layout doesn't use it.
 */
export function AppRefresh({ scrollKey, children }: { scrollKey: string; children: ReactNode }) {
  const theme = useTheme();
  const insets = useSafeAreaInsets();
  const queryClient = useQueryClient();
  const pull = useRef(new Animated.Value(0)).current;
  const [refreshing, setRefreshing] = useState(false);
  const refreshingRef = useRef(false);
  const startedAtTop = useRef(false);
  const keyRef = useRef(scrollKey);
  keyRef.current = scrollKey;

  async function refresh() {
    refreshingRef.current = true;
    setRefreshing(true);
    Animated.timing(pull, { toValue: TRIGGER * 0.7, duration: 150, useNativeDriver: USE_NATIVE_DRIVER }).start();
    try {
      await Promise.all([queryClient.invalidateQueries(), new Promise((resolve) => setTimeout(resolve, MIN_SPINNER_MS))]);
    } catch {
      // A failed refetch shows up on the screen that asked for it.
    }
    Animated.timing(pull, { toValue: 0, duration: 200, useNativeDriver: USE_NATIVE_DRIVER }).start(() => {
      refreshingRef.current = false;
      setRefreshing(false);
    });
  }

  const responder = useRef(
    PanResponder.create({
      // Only a touch that began while the tab was already at its top may pull.
      onStartShouldSetPanResponderCapture: () => {
        startedAtTop.current = !refreshingRef.current && isScrolledToTop(keyRef.current);
        return false;
      },
      onMoveShouldSetPanResponderCapture: (_event, gesture) =>
        startedAtTop.current && gesture.dy > 16 && gesture.dy > Math.abs(gesture.dx) * 2.5,
      onPanResponderMove: (_event, gesture) => pull.setValue(Math.min(MAX_PULL, Math.max(0, gesture.dy * RESISTANCE))),
      onPanResponderRelease: (_event, gesture) => {
        if (gesture.dy * RESISTANCE >= TRIGGER) {
          void refresh();
        } else {
          Animated.spring(pull, { toValue: 0, useNativeDriver: USE_NATIVE_DRIVER, bounciness: 0 }).start();
        }
      },
      onPanResponderTerminate: () => Animated.spring(pull, { toValue: 0, useNativeDriver: USE_NATIVE_DRIVER, bounciness: 0 }).start(),
    })
  ).current;

  const translateY = pull.interpolate({ inputRange: [0, MAX_PULL], outputRange: [-BADGE_SIZE, MAX_PULL - BADGE_SIZE + 8] });
  const opacity = pull.interpolate({ inputRange: [0, SHOW_AFTER, SHOW_AFTER + 24], outputRange: [0, 0, 1], extrapolate: 'clamp' });
  const rotate = pull.interpolate({ inputRange: [0, TRIGGER], outputRange: ['0deg', '180deg'], extrapolate: 'clamp' });

  return (
    <View style={styles.fill} {...responder.panHandlers}>
      {children}
      <Animated.View
        pointerEvents="none"
        style={[
          styles.badge,
          {
            top: insets.top,
            backgroundColor: theme.colors.surfaceRaised,
            borderColor: theme.colors.border,
            opacity,
            transform: [{ translateY }],
          },
          theme.shadow.card,
        ]}
      >
        {refreshing ? (
          <ActivityIndicator size="small" color={theme.colors.primary} />
        ) : (
          <Animated.View style={{ transform: [{ rotate }] }}>
            <Ionicons name="chevron-down" size={20} color={theme.colors.primary} />
          </Animated.View>
        )}
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  badge: {
    position: 'absolute',
    alignSelf: 'center',
    width: BADGE_SIZE,
    height: BADGE_SIZE,
    borderRadius: BADGE_SIZE / 2,
    borderWidth: StyleSheet.hairlineWidth,
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 30,
    elevation: 12,
  },
});
