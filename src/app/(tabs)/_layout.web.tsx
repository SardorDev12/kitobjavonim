import { Tabs } from 'expo-router';
import { Image } from 'expo-image';
import type { ReactNode } from 'react';
import { Pressable, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import appIconAsset from '@/assets/images/brand-mark.png';
import { AddBookDialog } from '@/components/AddBookDialog';
import { MobileTabBar, TAB_ICONS } from '@/components/MobileTabBar';
import { Text } from '@/components/ui';
import { openAddBook } from '@/features/add/addFlow';
import { useAuth } from '@/features/auth/AuthProvider';
import { useI18n } from '@/lib/i18n';
import { useLibrary } from '@/lib/queries/library';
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
 * sidebar" was written for exactly this). Both widths draw their own bar via
 * a custom `tabBar`: `Sidebar` on wide web, `PhoneBar` (the same component
 * the native app uses) on narrow web. A custom bar is needed on wide web
 * because the built-in sidebar's active-item background comes from React
 * Navigation's own default theme, not this app's, and on narrow web so the
 * raised round "+" in the middle matches the native app. `tabBar` (a real
 * expo-router/react-navigation prop, not custom plumbing) keeps every bit of
 * Tabs/Tabs.Screen's routing and active-state config intact and only
 * replaces how the bar itself is drawn.
 */
export default function TabsLayout() {
  const theme = useTheme();
  const { t } = useI18n();
  const { isWide } = useLayout();

  return (
    <>
    <Tabs
      // tabBar is a direct prop of the navigator itself (BottomTabNavigationConfig),
      // not a screenOptions entry (BottomTabNavigationOptions) — passing it inside
      // screenOptions below silently did nothing at all; the navigator only ever
      // reads it from here. Both widths draw their own bar now: the sidebar on
      // wide web, the phone bar (raised round "+" in the middle) on narrow web.
      tabBar={(props: TabBarProps) => (isWide ? <Sidebar {...props} /> : <PhoneBar {...props} />)}
      screenOptions={{
        headerShown: false,
        // The outer content/bar row-vs-column arrangement is driven by this
        // regardless of which component actually draws the bar — dropping
        // it once a custom `tabBar` above takes over drawing left the outer
        // layout still stacked as a column with the bar's slot pinned to
        // the bottom, squeezing Sidebar's own left-column content sideways
        // into a short bottom strip instead of a tall left rail.
        tabBarPosition: isWide ? 'left' : 'bottom',
        sceneStyle: { backgroundColor: theme.colors.background },
      }}
    >
      <Tabs.Screen name="index" options={{ title: t('reading.tabLabel') }} />
      <Tabs.Screen name="library" options={{ title: t('tabs.library') }} />
      {/* Not a tab any more: adding a book is a dialog (features/add/addFlow.ts). */}
      <Tabs.Screen name="discover" options={{ title: t('tabs.discover') }} />
      <Tabs.Screen name="profile" options={{ title: t('tabs.profile') }} />
      {/* A page of the Library section: no tab of its own, but the bar and sidebar stay. */}
      <Tabs.Screen name="wishlist" options={{ title: t('wishlist.title'), href: null }} />
    </Tabs>
    {/* The add-a-book dialog opened by the sidebar's button — see features/add/addFlow.ts. */}
    <AddBookDialog />
    </>
  );
}

const SIDEBAR_WIDTH = 248;
const BRAND_NAME = 'Shelfiee';

type RouteName = keyof typeof TAB_ICONS;

function titleOf(descriptors: TabBarProps['descriptors'], route: { key: string; name: string }): string {
  const title = descriptors[route.key]?.options.title;
  return typeof title === 'string' ? title : route.name;
}

/** The phone bar on narrow web — same component the native app uses. */
function PhoneBar({ state, descriptors, navigation, insets }: TabBarProps) {
  const safe = useSafeAreaInsets();

  // Every tab except Add, with the round "+" (which opens the add-a-book
  // dialog instead of switching tab) in the middle.
  const activeRouteName = state.routes[state.index]?.name;
  const items = state.routes
    .map((route, index) => ({ route, index }))
    .filter(({ route }) => route.name !== 'add' && route.name !== 'wishlist')
    .map(({ route, index }) => ({
      key: route.key,
      label: titleOf(descriptors, route),
      icon: TAB_ICONS[route.name as RouteName] ?? ('ellipse-outline' as const),
      // On the wishlist page the Library tab stays highlighted: it is part of that section.
      active: index === state.index || (route.name === 'library' && activeRouteName === 'wishlist'),
      primary: false,
      onPress: () => {
        const event = navigation.emit({ type: 'tabPress', target: route.key, canPreventDefault: true });
        if (index !== state.index && !event.defaultPrevented) navigation.navigate(route.name, route.params);
      },
    }));
  items.splice(2, 0, {
    key: 'add',
    label: titleOf(descriptors, state.routes.find((route) => route.name === 'add') ?? { key: 'add', name: 'add' }),
    icon: TAB_ICONS.add,
    active: false,
    primary: true,
    onPress: () => openAddBook(),
  });

  return (
    <MobileTabBar bottomInset={insets?.bottom ?? safe.bottom} items={items} />
  );
}

/**
 * The desktop navigation rail, standing in for the built-in bottom-tab bar on
 * wide web — see TabsLayout's own comment for why. `state`/`descriptors`/
 * `navigation` are exactly what the built-in bar itself receives (TabBarProps
 * is a hand-typed slice of the library's own BottomTabBarProps, above);
 * pressing a row does the same tabPress-event-then-navigate sequence as the
 * library's own BottomTabBar.
 *
 * Top to bottom: the brand, a big "Add a book" button, the main destinations
 * as text rows (the active one in a soft tint), and — pinned to the bottom —
 * a card for the signed-in account that opens the Profile tab.
 */
function Sidebar({ state, descriptors, navigation, insets }: TabBarProps) {
  const theme = useTheme();
  const { t } = useI18n();
  const { profile } = useAuth();
  const { data: library } = useLibrary();

  function go(routeName: string) {
    const index = state.routes.findIndex((route) => route.name === routeName);
    if (index < 0) return;
    const route = state.routes[index];
    const event = navigation.emit({ type: 'tabPress', target: route.key, canPreventDefault: true });
    if (index !== state.index && !event.defaultPrevented) navigation.navigate(route.name, route.params);
  }

  const activeName = state.routes[state.index]?.name;
  // Add is the button above and Profile is the card below, so the rows in
  // between are the other destinations, in tab order.
  const rows = state.routes.filter((route) => route.name !== 'add' && route.name !== 'profile' && route.name !== 'wishlist');
  const profileActive = activeName === 'profile';
  const bookCount = library?.length;

  return (
    <View
      style={{
        width: SIDEBAR_WIDTH,
        backgroundColor: theme.layer.bar,
        borderRightWidth: 1,
        borderColor: theme.colors.border,
        paddingTop: (insets?.top ?? 0) + theme.spacing.lg,
        paddingBottom: (insets?.bottom ?? 0) + theme.spacing.lg,
        paddingHorizontal: theme.spacing.lg,
      }}
    >
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
        <Image source={appIconAsset} style={{ width: 44, height: 44, borderRadius: 12 }} />
        <View style={{ flex: 1 }}>
          <Text variant="heading" numberOfLines={1} style={{ fontSize: 21, lineHeight: 26, fontWeight: '800', letterSpacing: -0.3 }}>
            {BRAND_NAME}
          </Text>
          <Text variant="micro" color="textMuted" numberOfLines={2} style={{ fontWeight: '500', lineHeight: 14 }}>
            {t('sidebar.tagline')}
          </Text>
        </View>
      </View>

      <Pressable
        onPress={() => openAddBook()}
        accessibilityRole="button"
        accessibilityLabel={t('add.title')}
        style={(pressState) => {
          const hovered = (pressState as { hovered?: boolean }).hovered === true;
          return {
            marginTop: theme.spacing.xl,
            height: 46,
            borderRadius: 14,
            alignItems: 'center',
            justifyContent: 'center',
            backgroundColor: pressState.pressed || hovered ? theme.colors.primaryHover : theme.colors.primary,
          };
        }}
      >
        <Text variant="bodyStrong" style={{ color: theme.colors.textInverted, fontSize: 15 }}>
          {`+  ${t('add.title')}`}
        </Text>
      </Pressable>

      <View style={{ marginTop: theme.spacing.xl, gap: 4 }}>
        {rows.map((route) => (
          <SidebarRow
            key={route.key}
            label={titleOf(descriptors, route)}
            focused={route.name === activeName}
            onPress={() => go(route.name)}
          />
        ))}
        {/* Not a tab — opens its own page. */}
        <SidebarRow label={t('wishlist.title')} focused={activeName === 'wishlist'} onPress={() => go('wishlist')} />
      </View>

      <View style={{ flex: 1 }} />

      <Pressable
        onPress={() => go('profile')}
        accessibilityRole="button"
        accessibilityLabel={t('tabs.profile')}
        accessibilityState={{ selected: profileActive }}
        style={(pressState) => {
          const hovered = (pressState as { hovered?: boolean }).hovered === true;
          return {
            borderRadius: 16,
            paddingVertical: 12,
            paddingHorizontal: 14,
            gap: 2,
            backgroundColor: profileActive ? theme.colors.primarySoft : hovered || pressState.pressed ? (theme.scheme === 'dark' ? theme.colors.borderStrong : theme.colors.border) : theme.scheme === 'dark' ? theme.colors.surfaceRaised2 : theme.colors.surfaceSunken,
          };
        }}
      >
        <Text variant="bodyStrong" numberOfLines={1} style={{ fontSize: 15, color: profileActive ? theme.colors.primaryOnSoft : theme.colors.text }}>
          {profile?.display_name ? `${t('tabs.profile')} • ${profile.display_name}` : t('tabs.profile')}
        </Text>
        {bookCount != null ? (
          <Text variant="caption" color="textMuted" numberOfLines={1}>
            {t('reading.statsBooksCount', { count: bookCount })}
          </Text>
        ) : null}
      </Pressable>
    </View>
  );
}

/** One text row in the rail — the active one is filled with the soft brand tint. */
function SidebarRow({ label, focused, onPress }: { label: string; focused: boolean; onPress: () => void }) {
  const theme = useTheme();

  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ selected: focused }}
      style={(pressState) => {
        // react-native-web passes `hovered` alongside `pressed`; the native
        // Pressable typing doesn't know about it.
        const hovered = (pressState as { hovered?: boolean }).hovered === true;
        return {
          height: 46,
          borderRadius: 14,
          justifyContent: 'center',
          paddingHorizontal: 14,
          backgroundColor: focused ? theme.colors.primarySoft : pressState.pressed || hovered ? (theme.scheme === 'dark' ? theme.colors.surfaceRaised2 : theme.colors.surfaceSunken) : 'transparent',
        };
      }}
    >
      <Text variant="label" numberOfLines={1} style={{ fontSize: 15, fontWeight: focused ? '700' : '600', color: focused ? theme.colors.primaryOnSoft : theme.colors.text }}>
        {label}
      </Text>
    </Pressable>
  );
}
