import Ionicons from '@/components/Ionicons';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { useTheme } from '@/theme';

export type TabBarItem = {
  key: string;
  label: string;
  icon: keyof typeof Ionicons.glyphMap;
  active: boolean;
  onPress: () => void;
  /** The one item drawn as the round green button in the middle (Add). */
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

// The bar's row height. The round "+" button is exactly this tall, so it
// touches the bar's top line and the bottom of the row.
const ROW_HEIGHT = 60;

/**
 * The phone bottom bar: four labelled tabs with a round green "+" button in
 * the middle, all on the same row. Shared by the native pager layout
 * (_layout.tsx) and narrow web (_layout.web.tsx) so both look the same.
 */
export function MobileTabBar({ items, bottomInset = 0 }: { items: TabBarItem[]; bottomInset?: number }) {
  const theme = useTheme();

  return (
    <View
      style={[
        styles.bar,
        {
          backgroundColor: theme.layer.bar,
          borderTopColor: theme.colors.border,
          paddingBottom: bottomInset,
        },
      ]}
    >
      {items.map((item) => {
        if (item.primary) {
          return (
            <View key={item.key} style={styles.slot}>
              <Pressable
                onPress={item.onPress}
                accessibilityRole="button"
                accessibilityLabel={item.label}
                accessibilityState={{ selected: item.active }}
                style={({ pressed }) => [
                  styles.addButton,
                  { backgroundColor: pressed ? theme.colors.primaryHover : theme.colors.primary },
                ]}
              >
                <Ionicons name={item.icon} size={34} color={theme.colors.textInverted} />
              </Pressable>
            </View>
          );
        }

        // Dark mode: the active tab sits on a soft tonal pill behind its icon.
        const pill = item.active && theme.scheme === 'dark';
        const color = pill ? theme.colors.primaryOnSoft : item.active ? theme.colors.primary : theme.colors.textMuted;
        return (
          <Pressable
            key={item.key}
            onPress={item.onPress}
            accessibilityRole="button"
            accessibilityLabel={item.label}
            accessibilityState={{ selected: item.active }}
            style={styles.slot}
          >
            <View style={[styles.iconWrap, pill && { backgroundColor: theme.colors.primarySoft }]}>
              <Ionicons name={item.icon} size={24} color={color} />
            </View>
            <Text numberOfLines={1} style={[styles.label, { color, fontWeight: item.active ? '700' : '500' }]}>
              {item.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  bar: { flexDirection: 'row', alignItems: 'center', borderTopWidth: StyleSheet.hairlineWidth },
  slot: { flex: 1, height: ROW_HEIGHT, alignItems: 'center', justifyContent: 'center', gap: 3 },
  label: { fontSize: 11 },
  iconWrap: { width: 54, height: 30, borderRadius: 15, alignItems: 'center', justifyContent: 'center' },
  addButton: {
    width: ROW_HEIGHT,
    height: ROW_HEIGHT,
    borderRadius: ROW_HEIGHT / 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
