import { Ionicons } from '@expo/vector-icons';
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

const ADD_BUTTON_SIZE = 46;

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
          backgroundColor: theme.colors.surface,
          borderTopColor: theme.colors.border,
          paddingBottom: bottomInset + 6,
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
                <Ionicons name={item.icon} size={30} color={theme.colors.textInverted} />
              </Pressable>
            </View>
          );
        }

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
  );
}

const styles = StyleSheet.create({
  // alignItems: 'center' puts the round button on the same line as the icons.
  bar: { flexDirection: 'row', alignItems: 'center', borderTopWidth: StyleSheet.hairlineWidth, paddingTop: 8 },
  slot: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 3, paddingVertical: 2 },
  label: { fontSize: 11 },
  addButton: {
    width: ADD_BUTTON_SIZE,
    height: ADD_BUTTON_SIZE,
    borderRadius: ADD_BUTTON_SIZE / 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
