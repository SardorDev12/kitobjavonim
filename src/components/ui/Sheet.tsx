import Ionicons from '@/components/Ionicons';
import { useRef, type ReactNode, type RefObject } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, View } from 'react-native';

import { ScrollRefContext } from '@/lib/scrollRefContext';
import { useKeyboardHeight } from '@/lib/useKeyboardHeight';
import { useLayout, useTheme } from '@/theme';

import { Text } from './Text';

export type SheetProps = {
  visible: boolean;
  onClose: () => void;
  title?: string;
  children: ReactNode;
  /** Caps the sheet height as a fraction of the window. */
  maxHeightRatio?: number;
  /**
   * Overrides the ScrollView ref this Sheet would otherwise create for
   * itself and hand to every TextField inside it via ScrollRefContext (see
   * that file) — same mechanism as Screen's identical prop. A sheet's form
   * fields are especially at risk of a field near the bottom staying hidden
   * behind the keyboard, since the sheet itself is already height-capped
   * (`maxHeightRatio`).
   */
  scrollRef?: RefObject<ScrollView | null>;
};

/**
 * Modal dialog used for pickers and short forms: a centred card over a dimmed
 * backdrop on every screen size (it used to rise from the bottom edge on
 * phones). Lifts above the keyboard when one is open.
 */
export function Sheet({ visible, onClose, title, children, maxHeightRatio = 0.85, scrollRef }: SheetProps) {
  const theme = useTheme();
  const { width, height } = useLayout();
  // Under edge-to-edge the OS no longer shrinks the window for the keyboard,
  // so the dialog is centred in the space above it instead.
  const keyboardHeight = useKeyboardHeight();
  const ownScrollRef = useRef<ScrollView>(null);
  const resolvedScrollRef = scrollRef ?? ownScrollRef;

  return (
    <Modal visible={visible} transparent animationType="fade" statusBarTranslucent onRequestClose={onClose}>
      <Pressable
        style={[styles.backdrop, { backgroundColor: theme.colors.overlay, paddingBottom: 16 + keyboardHeight }]}
        onPress={onClose}
        accessibilityLabel="Close"
      >
        <Pressable
          // Swallows the press so tapping inside the panel does not dismiss it.
          onPress={(e) => e.stopPropagation()}
          style={{
            backgroundColor: theme.colors.surface,
            width: Math.min(460, width - 32),
            maxHeight: (height - keyboardHeight - 32) * maxHeightRatio,
            paddingTop: title ? 0 : theme.spacing.lg,
            borderRadius: theme.radius.xl,
            ...theme.shadow.raised,
          }}
        >
          {title ? (
            <View
              style={[
                styles.header,
                { paddingHorizontal: theme.spacing.lg, paddingVertical: theme.spacing.md },
              ]}
            >
              <Text variant="heading" style={styles.headerTitle}>
                {title}
              </Text>
              <Pressable onPress={onClose} hitSlop={12} accessibilityRole="button">
                <Ionicons name="close" size={22} color={theme.colors.textMuted} />
              </Pressable>
            </View>
          ) : null}

          <ScrollRefContext.Provider value={resolvedScrollRef}>
          <ScrollView
            ref={resolvedScrollRef}
            contentContainerStyle={{
              paddingHorizontal: theme.spacing.lg,
              paddingBottom: theme.spacing.lg,
            }}
            keyboardShouldPersistTaps="handled"
          >
            {children}
          </ScrollView>
          </ScrollRefContext.Provider>
        </Pressable>
      </Pressable>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, justifyContent: 'center', alignItems: 'center', paddingHorizontal: 16, paddingTop: 16 },
  header: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  headerTitle: { flex: 1 },
});
