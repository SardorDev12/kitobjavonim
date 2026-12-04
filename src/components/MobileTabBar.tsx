import { Ionicons } from '@expo/vector-icons';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { shadow, useTheme } from '@/theme';

export type TabBarItem = {
  key: string;
  label: string;
  icon: keyof typeof Ionicons.glyphMap;
  active: boolean;
  onPress: () => void;
  /** The one item drawn as the raised round button in the middle (Add). */
  primary?: boolean;
};

/** One icon per tab route, shared by the phone bar and the web layout. */
export const TAB_ICONS = {
  index: 'book-outline',
  library: 'library-outline',
  add: 'add',
  discover: 'swap-horizontal',
  profile: 'person-outline',
} as const satisfies Record<string, keyof typeof Ionicons.glyphMap>;

// How far the round button rises above the bar's top edge, and its size.
const LIFT = 22;
const FAB_SIZE = 58;

/**
 * The phone bottom bar: four labelled tabs with a raised round "+" in the
 * middle. Shared by the native pager layout (_layout.tsx) and narrow web
 * (_layout.web.tsx) so both look the same.
 *
 * The raised button is drawn inside a wrapper that is itself `LIFT` taller
 * than the bar (pulled up over the page with a negative margin) rather than
 * overflowing the bar: Android doesn't deliver touches to a child that sits
 * outside its parent's bounds, so the button has to live inside its parent's
 * box for the part above the bar to be tappable. The wrapper is `box-none`,
 * so the empty strip around the button still lets touches through to the
 * page underneath.
 */
export function MobileTabBar({ items, bottomInset = 0 }: { items: TabBarItem[]; bottomInset?: number }) {
  const theme = useTheme();
  const primary = items.find((item) => item.primary);

  return (
    <View pointerEvents="box-none" style={{ marginTop: -LIFT }}>
      <View pointerEvents="none" style={{ height: LIFT }} />

      <View
        style={[
          styles.bar,
          {
            backgroundColor: theme.colors.surface,
            borderTopColor: theme.colors.border,
            paddingBottom: bottomInset + 6,
          },
        ]}
      >
        {items.map((item) => {
          if (item.primary) return <View key={item.key} style={styles.slot} />;
          const color = item.active ? theme.colors.primary : theme.colors.textMuted;
          return (
            <Pressable
              key={item.key}
              onPress={item.onPress}
              accessibilityRole="button"
              accessibilityLabel={item.label}
              accessibilityState={{ selected: item.active }}
              style={styles.slot}
            >
              <Ionicons name={item.icon} size={24} color={color} />
              <Text numberOfLines={1} style={[styles.label, { color, fontWeight: item.active ? '700' : '500' }]}>
                {item.label}
              </Text>
            </Pressable>
          );
        })}
      </View>

      {primary ? (
        <View pointerEvents="box-none" style={styles.fabRow}>
          <Pressable
            onPress={primary.onPress}
            accessibilityRole="button"
            accessibilityLabel={primary.label}
            accessibilityState={{ selected: primary.active }}
            style={({ pressed }) => [
              styles.fab,
              {
                backgroundColor: pressed ? theme.colors.primaryHover : theme.colors.primary,
                // A ring in the bar's own color, so the button looks cut out of it.
                borderColor: theme.colors.surface,
              },
              shadow.raised,
            ]}
          >
            <Ionicons name={primary.icon} size={32} color={theme.colors.textInverted} />
          </Pressable>
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  bar: { flexDirection: 'row', borderTopWidth: StyleSheet.hairlineWidth, paddingTop: 8 },
  slot: { flex: 1, alignItems: 'center', gap: 3, paddingVertical: 2 },
  label: { fontSize: 11 },
  fabRow: { position: 'absolute', top: 0, left: 0, right: 0, alignItems: 'center' },
  fab: {
    width: FAB_SIZE,
    height: FAB_SIZE,
    borderRadius: FAB_SIZE / 2,
    borderWidth: 5,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
