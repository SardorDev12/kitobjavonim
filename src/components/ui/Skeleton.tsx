import { createContext, use, useEffect, useRef, type ReactNode } from 'react';
import { Animated, Easing, View, type DimensionValue, type StyleProp, type ViewStyle } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useTheme } from '@/theme';
import { USE_NATIVE_DRIVER } from '@/lib/nativeDriver';

/**
 * Grey placeholder shapes that stand in for content while it loads — the
 * pattern YouTube and most feeds use instead of a spinner: the screen shows
 * its real layout at once and the shapes gently pulse until the data lands.
 *
 * One pulse drives every shape inside a <SkeletonGroup>, rather than each
 * block running its own loop.
 */
const PulseContext = createContext<Animated.Value | null>(null);

export function SkeletonGroup({ children }: { children: ReactNode }) {
  const pulse = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(pulse, { toValue: 1, duration: 800, easing: Easing.inOut(Easing.quad), useNativeDriver: USE_NATIVE_DRIVER }),
        Animated.timing(pulse, { toValue: 0, duration: 800, easing: Easing.inOut(Easing.quad), useNativeDriver: USE_NATIVE_DRIVER }),
      ])
    );
    loop.start();
    return () => loop.stop();
  }, [pulse]);

  return <PulseContext value={pulse}>{children}</PulseContext>;
}

export function Skeleton({
  width = '100%',
  height = 14,
  radius = 6,
  style,
}: {
  width?: DimensionValue;
  height?: number;
  radius?: number;
  style?: StyleProp<ViewStyle>;
}) {
  const theme = useTheme();
  const pulse = use(PulseContext);

  const opacity = pulse ? pulse.interpolate({ inputRange: [0, 1], outputRange: [0.55, 1] }) : 1;

  return (
    <Animated.View
      style={[{ width, height, borderRadius: radius, backgroundColor: theme.colors.skeleton, opacity }, style]}
    />
  );
}

/** A book row's worth of placeholder: cover, title, author, status. */
export function BookRowSkeleton() {
  const theme = useTheme();

  return (
    <View style={{ flexDirection: 'row', gap: theme.spacing.md, paddingVertical: theme.spacing.md }}>
      <Skeleton width={56} height={84} radius={theme.radius.sm} />
      <View style={{ flex: 1, gap: 10, paddingTop: 4 }}>
        <Skeleton width="70%" height={16} />
        <Skeleton width="45%" height={12} />
        <Skeleton width={90} height={22} radius={11} style={{ marginTop: 4 }} />
      </View>
    </View>
  );
}

/**
 * A whole first-load screen: a title, a search box and a few book rows, laid
 * out where the real ones will appear, so nothing jumps when the data arrives.
 */
export function ScreenSkeleton({ rows = 6 }: { rows?: number }) {
  const theme = useTheme();
  const insets = useSafeAreaInsets();

  return (
    <SkeletonGroup>
      <View
        style={{
          flex: 1,
          backgroundColor: theme.colors.background,
          paddingTop: insets.top + theme.spacing.md,
          paddingHorizontal: theme.spacing.lg,
          gap: theme.spacing.md,
        }}
      >
        <Skeleton width={170} height={30} radius={8} />
        <Skeleton width={110} height={12} />
        <Skeleton height={48} radius={theme.radius.lg} style={{ marginTop: theme.spacing.xs }} />
        <View style={{ marginTop: theme.spacing.sm }}>
          {Array.from({ length: rows }, (_, index) => (
            <BookRowSkeleton key={index} />
          ))}
        </View>
      </View>
    </SkeletonGroup>
  );
}
