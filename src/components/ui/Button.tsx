import { Ionicons } from '@expo/vector-icons';
import {
  ActivityIndicator,
  Pressable,
  StyleSheet,
  View,
  type PressableProps,
  type StyleProp,
  type ViewStyle,
} from 'react-native';

import { useLayout, useTheme } from '@/theme';

import { Text } from './Text';

type Variant = 'primary' | 'secondary' | 'tint' | 'ghost' | 'danger';
type Size = 'sm' | 'md' | 'lg';

export type ButtonProps = Omit<PressableProps, 'style' | 'children'> & {
  title: string;
  variant?: Variant;
  size?: Size;
  icon?: keyof typeof Ionicons.glyphMap;
  iconPosition?: 'leading' | 'trailing';
  loading?: boolean;
  /**
   * Stretches to fill the parent on phones. On wide layouts (tablet and up)
   * it is as wide as its label instead (minimum 120) and sits at the right,
   * where a form's main action belongs. Use `block` to stretch at every width.
   */
  fullWidth?: boolean;
  /** Stretches to fill the parent at every width — for narrow auth-style columns. */
  block?: boolean;
  style?: StyleProp<ViewStyle>;
};

const heights: Record<Size, number> = { sm: 36, md: 46, lg: 54 };
// A mouse is more precise than a finger, so wide layouts use slightly shorter buttons.
const wideHeights: Record<Size, number> = { sm: 32, md: 40, lg: 46 };
const WIDE_MIN_WIDTH = 120;

export function Button({
  title,
  variant = 'primary',
  size = 'md',
  icon,
  iconPosition = 'leading',
  loading = false,
  fullWidth = false,
  block = false,
  disabled,
  style,
  ...rest
}: ButtonProps) {
  const theme = useTheme();
  const { isWide } = useLayout();
  const isDisabled = disabled || loading;
  const stretch = block || (fullWidth && !isWide);

  const colors = {
    primary: {
      background: theme.colors.primary,
      pressed: theme.colors.primaryHover,
      hover: theme.colors.primaryHover,
      text: theme.colors.textInverted,
      border: 'transparent',
    },
    secondary: {
      background: theme.colors.surface,
      pressed: theme.colors.surfaceSunken,
      hover: theme.colors.surfaceSunken,
      text: theme.colors.text,
      border: theme.colors.borderStrong,
    },
    tint: {
      background: theme.colors.primarySoft,
      pressed: theme.colors.primaryOnSoft,
      text: theme.colors.primaryOnSoft,
      border: 'transparent',
    },
    ghost: {
      background: 'transparent',
      pressed: theme.colors.surfaceSunken,
      hover: theme.colors.surfaceSunken,
      text: theme.colors.primary,
      border: 'transparent',
    },
    danger: {
      background: theme.colors.dangerSoft,
      pressed: theme.colors.danger,
      text: theme.colors.danger,
      border: 'transparent',
    },
  }[variant] as { background: string; pressed: string; hover?: string; text: string; border: string };

  const iconNode = icon ? (
    <Ionicons name={icon} size={size === 'sm' ? 16 : 18} color={colors.text} />
  ) : null;

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled: isDisabled, busy: loading }}
      disabled={isDisabled}
      style={(state) => {
        // react-native-web passes `hovered` alongside `pressed`.
        const hovered = (state as { hovered?: boolean }).hovered === true;
        const { pressed } = state;
        return [
        styles.base,
        {
          height: (isWide ? wideHeights : heights)[size],
          paddingHorizontal: size === 'sm' ? theme.spacing.md : theme.spacing.lg,
          borderRadius: theme.radius.md,
          // tint/danger have no hover color of their own (their pressed color
          // would hide the label), so those just dim slightly on hover.
          backgroundColor: pressed ? colors.pressed : hovered && !isDisabled && colors.hover ? colors.hover : colors.background,
          borderColor: colors.border,
          borderWidth: colors.border === 'transparent' ? 0 : 1,
          opacity: isDisabled ? 0.5 : hovered && !colors.hover ? 0.85 : 1,
          alignSelf: stretch ? 'stretch' : fullWidth ? 'flex-end' : 'flex-start',
          minWidth: isWide && !stretch ? WIDE_MIN_WIDTH : undefined,
        },
        style,
      ];
      }}
      {...rest}
    >
      {loading ? (
        <ActivityIndicator size="small" color={colors.text} />
      ) : (
        <View style={styles.content}>
          {iconPosition === 'leading' ? iconNode : null}
          <Text
            variant={size === 'sm' ? 'label' : 'bodyStrong'}
            style={[{ color: colors.text }, styles.title]}
            numberOfLines={1}
          >
            {title}
          </Text>
          {iconPosition === 'trailing' ? iconNode : null}
        </View>
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  base: {
    alignItems: 'center',
    justifyContent: 'center',
    // Clips anything that doesn't fit — without it, a title too long for a
    // width-constrained button (two side by side via flex:1, e.g. the
    // library multiselect bar) doesn't get cut by numberOfLines so much as
    // spill out past the rounded border into whatever sits next to it,
    // since a plain View's default overflow is 'visible', not clipped.
    overflow: 'hidden',
  },
  content: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    // Lets the row shrink below its children's natural combined width —
    // View children default to flexShrink: 0, so without this a squeezed
    // Pressable (flex: 1 sharing a row with another button) never actually
    // constrains this row; it keeps its full intrinsic width and overflows.
    flexShrink: 1,
    minWidth: 0,
  },
  // Text defaults to flexShrink: 0 same as any other flex child — needed
  // here so numberOfLines={1} truncation can actually kick in once
  // `content` above is narrower than the title's natural width, instead of
  // the text just rendering past its box uncut.
  title: {
    flexShrink: 1,
  },
});
