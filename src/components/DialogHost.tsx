import { Modal, Pressable, StyleSheet, View } from 'react-native';

import Ionicons from '@/components/Ionicons';
import { Button, Text } from '@/components/ui';
import { closeDialog, useDialog } from '@/features/dialog/dialog';
import { useLayout, useTheme } from '@/theme';

/**
 * Renders the app's own confirm / choice dialog (features/dialog/dialog.ts):
 * a centred card over a dimmed backdrop, the same look as the other popups.
 * Mounted once, in the root layout. A tap outside or the Android back button
 * dismisses it (counts as "cancel").
 */
export function DialogHost() {
  const theme = useTheme();
  const { width } = useLayout();
  const dialog = useDialog();

  if (!dialog) return null;

  const danger = dialog.tone === 'danger';
  const single = dialog.actions.length === 1;

  return (
    <Modal visible transparent animationType="fade" statusBarTranslucent onRequestClose={() => closeDialog(null)}>
      <Pressable
        style={[styles.backdrop, { backgroundColor: theme.colors.overlay }]}
        onPress={() => closeDialog(null)}
        accessibilityLabel={dialog.cancelLabel}
      >
        <Pressable
          // Swallows the press so tapping the card does not dismiss it.
          onPress={(event) => event.stopPropagation()}
          accessibilityViewIsModal
          style={[
            styles.card,
            {
              width: Math.min(360, width - 40),
              backgroundColor: theme.colors.surface,
              borderRadius: theme.radius.xl,
              padding: theme.spacing.xl,
              gap: theme.spacing.md,
              ...theme.shadow.raised,
            },
          ]}
        >
          {dialog.icon ? (
            <View
              style={[
                styles.badge,
                { backgroundColor: danger ? theme.colors.dangerSoft : theme.colors.primarySoft },
              ]}
            >
              <Ionicons name={dialog.icon} size={26} color={danger ? theme.colors.danger : theme.colors.primary} />
            </View>
          ) : null}

          {dialog.title ? (
            <Text variant="heading" style={{ textAlign: 'center' }}>
              {dialog.title}
            </Text>
          ) : null}
          {dialog.message ? (
            <Text variant="body" color="textMuted" style={{ textAlign: 'center' }}>
              {dialog.message}
            </Text>
          ) : null}

          <View style={[single ? styles.row : styles.column, { gap: theme.spacing.sm, marginTop: theme.spacing.sm }]}>
            {single ? <Button title={dialog.cancelLabel} variant="secondary" onPress={() => closeDialog(null)} style={styles.flex} /> : null}
            {dialog.actions.map((action) => (
              <Button
                key={action.key}
                title={action.label}
                icon={action.icon}
                variant={action.tone === 'danger' ? 'danger' : 'primary'}
                onPress={() => closeDialog(action.key)}
                style={single ? styles.flex : undefined}
                block={!single}
              />
            ))}
            {single ? null : <Button title={dialog.cancelLabel} variant="ghost" block onPress={() => closeDialog(null)} />}
          </View>
        </Pressable>
      </Pressable>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  card: { alignItems: 'stretch' },
  badge: { width: 56, height: 56, borderRadius: 28, alignItems: 'center', justifyContent: 'center', alignSelf: 'center' },
  row: { flexDirection: 'row' },
  column: { flexDirection: 'column' },
  flex: { flex: 1 },
});
