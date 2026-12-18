import Ionicons from '@/components/Ionicons';
import { useRouter } from 'expo-router';
import { useEffect, type ReactNode } from 'react';
import { Platform, Pressable, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useI18n } from '@/lib/i18n';
import { useLayout, useTheme, type ContentSize } from '@/theme';

import { Text } from './Text';

/**
 * Back-button header for a screen that opts out of the native Stack header
 * (`headerShown: false`) in favor of this one — rendered as its own sibling
 * above `<Screen>`, the same shape `book/[id].tsx` established. That's
 * needed because `Screen` deliberately doesn't take a header prop (see its
 * own comment on a flex:1-sibling header measuring 0 height on a real
 * Android device), so a screen that wants one hand-rolls it above `Screen`
 * instead. Rendered there, it doesn't get `Screen`'s own width cap and
 * centering for free — so it takes the same `size` and side padding as the
 * `Screen` below it, which lands the back button (and `right`, if given)
 * above the same edges as the content instead of at the true page edges on
 * wide web.
 *
 * On phones it is the plain chevron. On wide layouts it is a labelled pill —
 * "← Profil" — that says where it goes; pass `label` with the parent page's
 * name when it is always the same one, otherwise it just says "Back". On the
 * web, Esc does the same as pressing it (unless a text field is focused or a
 * dialog is open, where Esc already means something else).
 */
export function BackHeader({
  onBack,
  right,
  label,
  size = 'browse',
}: {
  onBack?: () => void;
  right?: ReactNode;
  /** Name of the page this goes back to, shown on wide layouts. Defaults to "Back". */
  label?: string;
  /** Must match the `size` of the Screen below it so the edges line up. */
  size?: ContentSize;
}) {
  const theme = useTheme();
  const { t } = useI18n();
  const router = useRouter();
  const { contentWidths, pagePadding, isWide } = useLayout();
  const insets = useSafeAreaInsets();

  function handleBack() {
    if (onBack) {
      onBack();
      return;
    }
    if (router.canGoBack()) router.back();
  }

  // Esc = back, on the web only.
  useEffect(() => {
    if (Platform.OS !== 'web' || !isWide) return;

    function onKeyDown(event: KeyboardEvent) {
      if (event.key !== 'Escape' || event.defaultPrevented) return;
      const target = event.target as HTMLElement | null;
      if (target && (target.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName))) return;
      // A dialog (Sheet, confirm) is open: Esc should close that, not leave the page.
      if (document.querySelector('[aria-modal="true"]')) return;
      handleBack();
    }

    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
    // handleBack only reads onBack and the router, which are stable enough per screen.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isWide, onBack]);

  const backLabel = label ?? t('common.back');

  return (
    <View
      style={[
        styles.outer,
        // On phones 10 extra points keep the button clear of the iOS status-bar blur.
        { paddingTop: insets.top + (isWide ? theme.spacing.lg : theme.spacing.sm + 10), paddingHorizontal: pagePadding, paddingBottom: theme.spacing.sm },
      ]}
    >
      <View style={[styles.inner, { width: '100%', maxWidth: contentWidths[size] }]}>
        {isWide ? (
          <Pressable
            onPress={handleBack}
            accessibilityRole="button"
            accessibilityLabel={backLabel}
            style={(state) => {
              const hovered = (state as { hovered?: boolean }).hovered === true;
              return [
                styles.pill,
                {
                  backgroundColor: state.pressed || hovered ? theme.colors.surfaceSunken : theme.layer.control,
                  borderColor: theme.colors.border,
                },
              ];
            }}
          >
            <Ionicons name="arrow-back" size={16} color={theme.colors.text} />
            <Text variant="label" numberOfLines={1} style={{ fontWeight: '600' }}>
              {backLabel}
            </Text>
          </Pressable>
        ) : (
          <HeaderIconButton icon="chevron-back" label={t('common.back')} onPress={handleBack} />
        )}

        {right}
      </View>
    </View>
  );
}

/** A round 40px header button: bordered and lightly raised so it reads as a button; `danger` tints it red. */
export function HeaderIconButton({
  icon,
  label,
  onPress,
  tone = 'default',
}: {
  icon: 'chevron-back' | 'pencil-outline' | 'trash-outline' | 'settings-outline';
  label: string;
  onPress: () => void;
  tone?: 'default' | 'danger';
}) {
  const theme = useTheme();
  const danger = tone === 'danger';
  return (
    <Pressable
      onPress={onPress}
      hitSlop={4}
      accessibilityRole="button"
      accessibilityLabel={label}
      style={({ pressed }) => [
        styles.round,
        {
          backgroundColor: danger ? theme.colors.dangerSoft : theme.colors.surfaceRaised,
          borderColor: danger ? 'transparent' : theme.colors.border,
        },
        !danger && theme.shadow.raised,
        pressed && { opacity: 0.6 },
      ]}
    >
      <Ionicons name={icon} size={icon === 'chevron-back' ? 24 : 20} color={danger ? theme.colors.danger : theme.colors.text} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  round: { width: 40, height: 40, borderRadius: 20, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  outer: { alignItems: 'center' },
  inner: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  pill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    height: 40,
    maxWidth: 260,
    paddingLeft: 12,
    paddingRight: 16,
    borderRadius: 20,
    borderWidth: 1,
  },
});
