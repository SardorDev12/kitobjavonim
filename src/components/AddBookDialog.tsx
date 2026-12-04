import { Ionicons } from '@expo/vector-icons';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Animated, Modal, PanResponder, Pressable, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import ConfigureScreen from '@/app/add/configure';
import ManualEntryScreen from '@/app/add/manual';
import AddScreen from '@/app/(tabs)/add';
import { closeAddBook, AddFlowContext, useAddBookDialogOpen, type AddFlow, type AddStep } from '@/features/add/addFlow';
import { useI18n } from '@/lib/i18n';
import { useLayout, useTheme } from '@/theme';

import { Text } from './ui';

const DIALOG_WIDTH = 680;

/**
 * The "add a book" dialog — see features/add/addFlow.ts. A centred dialog on
 * wide windows and a bottom sheet on phones. Mounted once in each tabs layout;
 * opened by openAddBook() (the round "+" on the phone bar, the sidebar's "Add a
 * book" button, and the "not found — add it" buttons on Library and Reading).
 * Esc / the Android back button / a tap on the dimmed backdrop close it.
 */
export function AddBookDialog() {
  const theme = useTheme();
  const { t } = useI18n();
  const { height, isWide } = useLayout();
  const insets = useSafeAreaInsets();
  const visible = useAddBookDialogOpen();

  const [step, setStep] = useState<AddStep>('search');
  const [params, setParams] = useState<{ title?: string }>({});

  // Phones: drag the sheet down to close it. The title bar always drags; the
  // body drags too, but only on the search step and only while its list is
  // scrolled to the top (otherwise the same gesture is scrolling the list).
  const translateY = useRef(new Animated.Value(0)).current;
  const listAtTop = useRef(true);
  const stepRef = useRef<AddStep>('search');
  stepRef.current = step;

  function makeDragResponder(allowed: () => boolean) {
    const settle = () => Animated.spring(translateY, { toValue: 0, useNativeDriver: true, bounciness: 0 }).start();
    return PanResponder.create({
      onMoveShouldSetPanResponder: (_event, gesture) =>
        gesture.dy > 8 && gesture.dy > Math.abs(gesture.dx) * 1.5 && allowed(),
      onPanResponderMove: (_event, gesture) => translateY.setValue(Math.max(0, gesture.dy)),
      onPanResponderRelease: (_event, gesture) => {
        if (gesture.dy > 110 || gesture.vy > 0.9) {
          Animated.timing(translateY, { toValue: height, duration: 180, useNativeDriver: true }).start(() => {
            closeAddBook();
          });
        } else {
          settle();
        }
      },
      onPanResponderTerminate: settle,
    });
  }

  const headerDrag = useRef(makeDragResponder(() => true)).current;
  const bodyDrag = useRef(makeDragResponder(() => stepRef.current === 'search' && listAtTop.current)).current;

  // Start from the search step every time it opens.
  useEffect(() => {
    if (!visible) {
      setStep('search');
      setParams({});
    }
    translateY.setValue(0);
    listAtTop.current = true;
  }, [visible, translateY]);

  const flow = useMemo<AddFlow>(
    () => ({
      go: (next, nextParams) => {
        setParams(nextParams ?? {});
        setStep(next);
        listAtTop.current = true;
      },
      close: closeAddBook,
      params,
      listAtTop,
    }),
    [params]
  );

  const title = step === 'manual' ? t('manual.title') : t('add.title');

  return (
    <Modal visible={visible} transparent animationType={isWide ? 'fade' : 'slide'} onRequestClose={closeAddBook}>
      <Pressable
        style={[styles.backdrop, isWide ? styles.backdropCentered : styles.backdropBottom, { backgroundColor: theme.colors.overlay }]}
        onPress={closeAddBook}
        accessibilityLabel={t('common.close')}
      >
        <Animated.View
          style={isWide ? undefined : { width: '100%', transform: [{ translateY }] }}
          {...(isWide ? null : bodyDrag.panHandlers)}
        >
        <Pressable
          // Swallows the press so a click inside the dialog does not close it.
          onPress={(event) => event.stopPropagation()}
          style={[
            styles.panel,
            { backgroundColor: theme.colors.surface },
            isWide
              ? {
                  width: DIALOG_WIDTH,
                  height: Math.min(780, height * 0.9),
                  borderRadius: theme.radius.xl,
                  ...theme.shadow.raised,
                }
              : {
                  // A sheet that rises from the bottom, leaving a strip of the page
                  // visible above it.
                  width: '100%',
                  height: Math.max(0, height - insets.top - 24),
                  borderTopLeftRadius: theme.radius.xl,
                  borderTopRightRadius: theme.radius.xl,
                },
          ]}
        >
          <View {...(isWide ? null : headerDrag.panHandlers)}>
          {isWide ? null : (
            <View style={styles.grabberWrap}>
              <View style={[styles.grabber, { backgroundColor: theme.colors.borderStrong }]} />
            </View>
          )}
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
          </View>

          <AddFlowContext value={flow}>
            <View style={styles.body}>
              {step === 'search' ? <AddScreen /> : step === 'manual' ? <ManualEntryScreen /> : <ConfigureScreen />}
            </View>
          </AddFlowContext>
        </Pressable>
        </Animated.View>
      </Pressable>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, alignItems: 'center' },
  backdropCentered: { justifyContent: 'center', padding: 24 },
  backdropBottom: { justifyContent: 'flex-end' },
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
  grabberWrap: { alignItems: 'center', paddingTop: 8 },
  grabber: { width: 36, height: 4, borderRadius: 2 },
  body: { flex: 1, minHeight: 0 },
});
