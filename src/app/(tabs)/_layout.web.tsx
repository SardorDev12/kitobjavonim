import AsyncStorage from '@react-native-async-storage/async-storage';
import { Ionicons } from '@expo/vector-icons';
import { Tabs } from 'expo-router';
import { Image } from 'expo-image';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Animated, Easing, Pressable, View } from 'react-native';

import appIconAsset from '@/assets/images/icon.png';
import { Text } from '@/components/ui';
import { useI18n } from '@/lib/i18n';
import { useLayout, useTheme } from '@/theme';

// expo-router doesn't re-export the tab bar's own prop type publicly (it
// lives at an internal react-navigation/bottom-tabs path not meant to be
// imported directly) — this is just the slice of it Sidebar actually uses.
type TabBarProps = {
  state: { index: number; routes: { key: string; name: string; params?: object }[] };
  descriptors: Record<
    string,
    { options: { title?: string; tabBarIcon?: (props: { focused: boolean; color: string; size: number }) => ReactNode } }
  >;
  navigation: {
    emit: (event: { type: 'tabPress'; target: string; canPreventDefault: true }) => { defaultPrevented: boolean };
    navigate: (name: string, params?: object) => void;
  };
  insets: { top: number; bottom: number; left: number; right: number };
};

/**
 * Web keeps the classic per-route Tabs navigator — the sibling _layout.tsx's
 * swipeable PagerView is native-only and can't ship here at all: Metro
 * refuses to bundle react-native-pager-view for web (it statically imports
 * react-native's native-only codegenNativeCommands internals), which broke
 * every OTA export (`eas update` bundles ios/android/web together) the
 * moment that import existed anywhere reachable from a plain .tsx file. The
 * .web.tsx extension keeps this file out of that import graph entirely for
 * web builds — Metro/webpack pick this file over _layout.tsx when bundling
 * for the web platform.
 *
 * The bar switches from bottom to a left sidebar at the same `isWide`
 * breakpoint every other screen already uses to widen its own content (see
 * useLayout()'s own doc comment — "tablet and up, safe to show ... a
 * sidebar" was written for exactly this). Narrow web keeps the library's
 * own default bottom bar entirely (no `tabBar` override at all below) —
 * wide web renders `Sidebar`, a custom `tabBar` instead of the built-in
 * one. Two reasons that's necessary rather than just `tabBarPosition:
 * 'left'` on the built-in bar: (1) the built-in sidebar's active-item
 * background comes from React Navigation's own default theme, not this
 * app's — with no `tabBarActiveBackgroundColor` set, it renders a stock
 * blue pill that matches nothing else in the app; (2) a collapse/expand
 * toggle has no equivalent in the built-in bar's own options at all.
 * `tabBar` (a real expo-router/react-navigation prop, not custom plumbing)
 * keeps every bit of Tabs/Tabs.Screen's routing, active-state and icon
 * config intact and only replaces how the bar itself is drawn.
 */
export default function TabsLayout() {
  const theme = useTheme();
  const { t } = useI18n();
  const { isWide } = useLayout();

  return (
    <Tabs
      // tabBar is a direct prop of the navigator itself (BottomTabNavigationConfig),
      // not a screenOptions entry (BottomTabNavigationOptions) — passing it inside
      // screenOptions below silently did nothing at all; the navigator only ever
      // reads it from here.
      {...(isWide ? { tabBar: (props: TabBarProps) => <Sidebar {...props} /> } : null)}
      screenOptions={{
        headerShown: false,
        // The outer content/bar row-vs-column arrangement is driven by this
        // regardless of which component actually draws the bar — dropping
        // it once a custom `tabBar` above takes over drawing left the outer
        // layout still stacked as a column with the bar's slot pinned to
        // the bottom, squeezing Sidebar's own left-column content sideways
        // into a short bottom strip instead of a tall left rail.
        tabBarPosition: isWide ? 'left' : 'bottom',
        tabBarActiveTintColor: theme.colors.primary,
        tabBarInactiveTintColor: theme.colors.textSubtle,
        sceneStyle: { backgroundColor: theme.colors.background },
        ...(isWide
          ? null
          : {
              tabBarStyle: { backgroundColor: theme.colors.surface, borderColor: theme.colors.border },
              tabBarLabelStyle: { fontSize: 11, fontWeight: '600' },
            }),
      }}
    >
      <Tabs.Screen
        name="index"
        options={{
          title: t('reading.tabLabel'),
          tabBarIcon: ({ color, size, focused }) => <Ionicons name={focused ? 'book' : 'book-outline'} size={size} color={color} />,
        }}
      />
      <Tabs.Screen
        name="library"
        options={{
          title: t('tabs.library'),
          tabBarIcon: ({ color, size, focused }) => (
            <Ionicons name={focused ? 'library' : 'library-outline'} size={size} color={color} />
          ),
        }}
      />
      <Tabs.Screen
        name="discover"
        options={{
          title: t('tabs.discover'),
          tabBarIcon: ({ color, size }) => <Ionicons name="swap-horizontal" size={size} color={color} />,
        }}
      />
      <Tabs.Screen
        name="add"
        options={{
          title: t('tabs.add'),
          tabBarIcon: ({ color, size, focused }) => (
            <Ionicons name={focused ? 'add-circle' : 'add-circle-outline'} size={size + 2} color={color} />
          ),
        }}
      />
      <Tabs.Screen
        name="profile"
        options={{
          title: t('tabs.profile'),
          tabBarIcon: ({ color, size, focused }) => (
            <Ionicons name={focused ? 'person' : 'person-outline'} size={size} color={color} />
          ),
        }}
      />
    </Tabs>
  );
}

const SIDEBAR_COLLAPSED_KEY = 'settings.sidebarCollapsed';
const EXPANDED_WIDTH = 240;
// A slim icon-only rail rather than the earlier zero-width-plus-floating-
// button design — that couldn't animate cleanly (a `position: fixed`
// overlay doesn't participate in flex layout, so there was no single
// property to tween between it and a normal-flow sidebar without a jump).
// A persistent rail is just a width change, which the width/opacity
// Animated.Value below can drive smoothly. 60 = 8 (rail padding) + 12 (item
// padding) on each side of a 20px icon, so the icons sit dead-center.
const COLLAPSED_WIDTH = 60;
const TRANSITION_MS = 220;
const BRAND_NAME = 'Shelfie';

/**
 * A left nav rail standing in for the built-in bottom-tab bar on wide web —
 * see TabsLayout's own comment for why. `state`/`descriptors`/`navigation`
 * are exactly what the built-in bar itself receives (TabBarProps is a
 * hand-typed slice of the library's own BottomTabBarProps, above);
 * `onPress`'s tabPress-event-then-navigate sequence mirrors the library's
 * own BottomTabBar so anything listening for that event (there isn't
 * anything today, but the built-in bar always fires it) keeps working.
 *
 * Layout, top to bottom: the brand (icon + wordmark), the destinations —
 * each a rounded row whose active state is a soft tint, an accent bar on its
 * left edge and a filled icon — then, pinned to the bottom, the collapse
 * toggle. Rows also react to the mouse pointer (`hovered`).
 *
 * Collapse state persists across sessions the same way the library
 * filter order/theme mode/locale already do (AsyncStorage, which is
 * backed by localStorage on web).
 */
function Sidebar({ state, descriptors, navigation, insets }: TabBarProps) {
  const theme = useTheme();
  const { t } = useI18n();
  const [collapsed, setCollapsed] = useState(false);

  // One driver for the whole transition — width, and (via interpolation)
  // the fade of everything that only makes sense at full width (the
  // wordmark, the nav labels). Starts at EXPANDED_WIDTH, matching the
  // default `collapsed` state above; the effect below snaps it instantly
  // to whatever was actually persisted, without animating that first
  // read-from-storage jump.
  const widthAnim = useRef(new Animated.Value(EXPANDED_WIDTH)).current;

  useEffect(() => {
    AsyncStorage.getItem(SIDEBAR_COLLAPSED_KEY)
      .then((value) => {
        const isCollapsed = value === '1';
        setCollapsed(isCollapsed);
        widthAnim.setValue(isCollapsed ? COLLAPSED_WIDTH : EXPANDED_WIDTH);
      })
      .catch(() => {});
    // widthAnim is a ref-backed Animated.Value, stable for the component's
    // lifetime — omitting it isn't a stale-closure risk the way a plain
    // value would be.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function toggle() {
    setCollapsed((prev) => {
      const next = !prev;
      AsyncStorage.setItem(SIDEBAR_COLLAPSED_KEY, next ? '1' : '0').catch(() => {});
      Animated.timing(widthAnim, {
        toValue: next ? COLLAPSED_WIDTH : EXPANDED_WIDTH,
        duration: TRANSITION_MS,
        easing: Easing.out(Easing.cubic),
        // Width isn't an animatable "transform/opacity" property, so the
        // native driver (available on web too, via react-native-web) can't
        // run this one — it's still smooth at this scale (a single tween,
        // not something scroll-linked).
        useNativeDriver: false,
      }).start();
      return next;
    });
  }

  // Shared fade for anything that only exists at full width — reaches 0
  // well before the rail finishes shrinking (60% of the way there) so
  // labels don't visibly clip mid-collapse; expanding is the same curve in
  // reverse, so content fades back in over the second half of that tween.
  const fadeWidth = COLLAPSED_WIDTH + (EXPANDED_WIDTH - COLLAPSED_WIDTH) * 0.4;
  const contentOpacity = widthAnim.interpolate({
    inputRange: [COLLAPSED_WIDTH, fadeWidth, EXPANDED_WIDTH],
    outputRange: [0, 0, 1],
    extrapolate: 'clamp',
  });

  const toggleLabel = collapsed ? t('sidebar.expand') : t('sidebar.collapse');

  return (
    <Animated.View
      style={{
        width: widthAnim,
        overflow: 'hidden',
        backgroundColor: theme.colors.surface,
        borderRightWidth: 1,
        borderColor: theme.colors.border,
        paddingTop: (insets?.top ?? 0) + theme.spacing.lg,
        paddingBottom: (insets?.bottom ?? 0) + theme.spacing.md,
        paddingHorizontal: theme.spacing.sm,
      }}
    >
      {/* Brand: the icon stays put while collapsed (it sits centered over the
          nav icons below) and the wordmark fades in beside it. */}
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 6, marginBottom: theme.spacing.xl }}>
        <Image source={appIconAsset} style={{ width: 32, height: 32, borderRadius: 9 }} />
        <Animated.View style={{ opacity: contentOpacity }}>
          <Text variant="heading" numberOfLines={1} style={{ fontSize: 19, fontWeight: '800', letterSpacing: -0.3 }}>
            {BRAND_NAME}
          </Text>
        </Animated.View>
      </View>

      <View style={{ gap: 4 }}>
        {state.routes.map((route, index) => {
          const { options } = descriptors[route.key];
          const focused = index === state.index;
          const title = typeof options.title === 'string' ? options.title : route.name;

          function onPress() {
            const event = navigation.emit({ type: 'tabPress', target: route.key, canPreventDefault: true });
            if (!focused && !event.defaultPrevented) navigation.navigate(route.name, route.params);
          }

          return (
            <NavRow
              key={route.key}
              label={title}
              focused={focused}
              onPress={onPress}
              labelOpacity={contentOpacity}
              icon={(color) => options.tabBarIcon?.({ focused, color, size: 20 })}
            />
          );
        })}
      </View>

      <View style={{ flex: 1 }} />

      <View style={{ height: 1, backgroundColor: theme.colors.border, marginBottom: theme.spacing.sm, marginHorizontal: 4 }} />
      <NavRow
        label={toggleLabel}
        focused={false}
        muted
        onPress={toggle}
        labelOpacity={contentOpacity}
        icon={(color) => <Ionicons name={collapsed ? 'chevron-forward' : 'chevron-back'} size={20} color={color} />}
      />
    </Animated.View>
  );
}

/** One rounded row in the rail: icon, then a label that fades with the rail's width. */
function NavRow({
  label,
  focused,
  muted = false,
  onPress,
  labelOpacity,
  icon,
}: {
  label: string;
  focused: boolean;
  muted?: boolean;
  onPress: () => void;
  labelOpacity: Animated.AnimatedInterpolation<number>;
  icon: (color: string) => ReactNode;
}) {
  const theme = useTheme();
  const color = focused ? theme.colors.primaryOnSoft : muted ? theme.colors.textSubtle : theme.colors.textMuted;

  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ selected: focused }}
      style={(state) => {
        // react-native-web passes `hovered` alongside `pressed`; the native
        // Pressable typing doesn't know about it.
        const hovered = (state as { hovered?: boolean }).hovered === true;
        return {
          flexDirection: 'row',
          alignItems: 'center',
          gap: 12,
          height: 44,
          paddingHorizontal: 12,
          borderRadius: theme.radius.lg,
          overflow: 'hidden',
          backgroundColor: focused
            ? theme.colors.primarySoft
            : state.pressed || hovered
              ? theme.colors.surfaceSunken
              : 'transparent',
        };
      }}
    >
      {focused ? (
        <View
          style={{
            position: 'absolute',
            left: 0,
            top: 11,
            bottom: 11,
            width: 3,
            borderTopRightRadius: 2,
            borderBottomRightRadius: 2,
            backgroundColor: theme.colors.primary,
          }}
        />
      ) : null}
      <View style={{ width: 20, alignItems: 'center' }}>{icon(color)}</View>
      <Animated.View style={{ opacity: labelOpacity, flex: 1 }}>
        <Text variant="label" numberOfLines={1} style={{ color, fontSize: 15, fontWeight: focused ? '700' : '600' }}>
          {label}
        </Text>
      </Animated.View>
    </Pressable>
  );
}
