import { Ionicons } from '@expo/vector-icons';
import { useEffect, useMemo, useState } from 'react';
import { Modal, Pressable, StyleSheet, View } from 'react-native';

import ConfigureScreen from '@/app/add/configure';
import ManualEntryScreen from '@/app/add/manual';
import AddScreen from '@/app/(tabs)/add';
import { closeAddBook, AddFlowContext, useAddBookDialogOpen, type AddFlow, type AddStep } from '@/features/add/addFlow';
import { useI18n } from '@/lib/i18n';
import { useLayout, useTheme } from '@/theme';

import { Text } from './ui';

const DIALOG_WIDTH = 680;

/**
 * The "add a book" dialog for wide web windows — see features/add/addFlow.ts.
 * Mounted once, in the web tabs layout; opened by openAddBook() (the sidebar's
 * "Add a book" button, and the "not found — add it" buttons on Library and
 * Reading). Esc and a click on the dimmed backdrop close it.
 */
export function AddBookDialog() {
  const theme = useTheme();
  const { t } = useI18n();
  const { height } = useLayout();
  const visible = useAddBookDialogOpen();

  const [step, setStep] = useState<AddStep>('search');
  const [params, setParams] = useState<{ title?: string }>({});

  // Start from the search step every time it opens.
  useEffect(() => {
    if (!visible) {
      setStep('search');
      setParams({});
    }
  }, [visible]);

  const flow = useMemo<AddFlow>(
    () => ({
      go: (next, nextParams) => {
        setParams(nextParams ?? {});
        setStep(next);
      },
      close: closeAddBook,
      params,
    }),
    [params]
  );

  const title = step === 'manual' ? t('manual.title') : t('add.title');

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={closeAddBook}>
      <Pressable
        style={[styles.backdrop, { backgroundColor: theme.colors.overlay }]}
        onPress={closeAddBook}
        accessibilityLabel={t('common.close')}
      >
        <Pressable
          // Swallows the press so a click inside the dialog does not close it.
          onPress={(event) => event.stopPropagation()}
          style={[
            styles.panel,
            {
              width: DIALOG_WIDTH,
              height: Math.min(780, height * 0.9),
              backgroundColor: theme.colors.surface,
              borderRadius: theme.radius.xl,
              ...theme.shadow.raised,
            },
          ]}
        >
          <View style={[styles.header, { borderBottomColor: theme.colors.border }]}>
            {step !== 'search' ? (
              <Pressable
                onPress={() => flow.go('search')}
                hitSlop={8}
                accessibilityRole="button"
                accessibilityLabel={t('common.back')}
                style={styles.headerButton}
              >
                <Ionicons name="arrow-back" size={20} color={theme.colors.text} />
              </Pressable>
            ) : null}
            <Text variant="heading" style={{ flex: 1 }} numberOfLines={1}>
              {title}
            </Text>
            <Pressable
              onPress={closeAddBook}
              hitSlop={8}
              accessibilityRole="button"
              accessibilityLabel={t('common.close')}
              style={styles.headerButton}
            >
              <Ionicons name="close" size={22} color={theme.colors.text} />
            </Pressable>
          </View>

          <AddFlowContext value={flow}>
            <View style={styles.body}>
              {step === 'search' ? <AddScreen /> : step === 'manual' ? <ManualEntryScreen /> : <ConfigureScreen />}
            </View>
          </AddFlowContext>
        </Pressable>
      </Pressable>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24 },
  panel: { maxWidth: '100%', overflow: 'hidden' },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 20,
    paddingVertical: 14,
    borderBottomWidth: 1,
  },
  headerButton: { width: 32, height: 32, alignItems: 'center', justifyContent: 'center' },
  body: { flex: 1, minHeight: 0 },
});
