import Ionicons from '@/components/Ionicons';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';

import { useTheme } from '@/theme';

import { Text } from './Text';
import type { PressableState } from '@/lib/hover';

export type ChipProps = {
  label: string;
  selected?: boolean;
  onPress?: () => void;
  icon?: keyof typeof Ionicons.glyphMap;
  /** Static badge rather than a control — renders without press feedback. */
  readOnly?: boolean;
  tone?: 'neutral' | 'primary' | 'success' | 'warning' | 'danger' | 'gold' | 'info';
  /** A small colored dot before the label (status filters). */
  dotColor?: string;
  /** A count shown after the label. */
  count?: number;
};

export function Chip({ label, selected = false, onPress, icon, readOnly = false, tone = 'neutral', dotColor, count }: ChipProps) {
  const theme = useTheme();

  const toneColors = {
    neutral: { bg: theme.colors.surfaceSunken, fg: theme.colors.textMuted },
    primary: { bg: theme.colors.primarySoft, fg: theme.colors.primaryOnSoft },
    success: { bg: theme.colors.successSoft, fg: theme.colors.success },
    warning: { bg: theme.colors.warningSoft, fg: theme.colors.warning },
    danger: { bg: theme.colors.dangerSoft, fg: theme.colors.danger },
    gold: { bg: theme.colors.accentSoft, fg: theme.colors.accentOnSoft },
    info: { bg: theme.colors.infoSoft, fg: theme.colors.info },
  }[tone];

  // Dark mode: a selected chip is a tonal fill (not a second solid mint block next to the main
  // button) and a plain control chip is an outlined raised pill.
  const dark = theme.scheme === 'dark';
  const outlined = dark && !readOnly && tone === 'neutral' && !selected;
  const background = selected ? (dark ? theme.colors.primarySoft : theme.colors.primary) : outlined ? theme.layer.control : toneColors.bg;
  const foreground = selected ? (dark ? theme.colors.primaryOnSoft : theme.colors.textInverted) : toneColors.fg;

  const content = (
    <View
      style={[
        styles.chip,
        {
          backgroundColor: background,
          borderWidth: outlined ? 1 : 0,
          borderColor: theme.colors.border,
          borderRadius: theme.radius.pill,
          paddingVertical: readOnly ? 4 : 8,
          paddingHorizontal: readOnly ? 8 : 14,
        },
      ]}
    >
      {dotColor ? <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: dotColor }} /> : null}
      {icon ? <Ionicons name={icon} size={readOnly ? 12 : 14} color={foreground} /> : null}
      <Text variant={readOnly ? 'micro' : 'label'} style={{ color: foreground }} numberOfLines={1}>
        {label}
      </Text>
      {count != null ? (
        <Text variant={readOnly ? 'micro' : 'label'} style={{ color: foreground, opacity: 0.7 }} numberOfLines={1}>
          {count}
        </Text>
      ) : null}
    </View>
  );

  if (readOnly || !onPress) return content;

  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityState={{ selected }}
      style={({ pressed, hovered }: PressableState) => (pressed ? styles.pressed : hovered ? styles.hover : undefined)}
    >
      {content}
    </Pressable>
  );
}

/** Horizontally scrolling row of chips — filters, statuses, categories. */
export function ChipRow({ children }: { children: React.ReactNode }) {
  const theme = useTheme();
  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      contentContainerStyle={{ gap: theme.spacing.sm, paddingHorizontal: theme.spacing.lg }}
      style={styles.row}
    >
      {children}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  chip: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  pressed: { opacity: 0.7 },
  hover: { opacity: 0.85 },
  row: { flexGrow: 0 },
});

/** The chip tone and dot color that stand for each reading status, so a status looks the same everywhere. */
export const STATUS_TONE = { want_to_read: 'info', reading: 'primary', finished: 'gold' } as const;
export function useStatusDot() {
  const theme = useTheme();
  return { want_to_read: theme.colors.info, reading: theme.colors.primary, finished: theme.colors.accent } as const;
}
