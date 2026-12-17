import Ionicons from '@/components/Ionicons';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Animated, Easing, Modal, PanResponder, Pressable, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import ConfigureScreen from '@/app/add/configure';
import ManualEntryScreen from '@/app/add/manual';
import { closeAddBook, AddFlowContext, takePendingAddExtra, useAddBookDialogOpen, type AddFlow, type AddParams, type AddStep } from '@/features/add/addFlow';
import { usePendingAddQuery } from '@/features/add/pendingAddQuery';
import { useI18n } from '@/lib/i18n';
import { useLayout, useTheme } from '@/theme';

import { Text } from './ui';
import { USE_NATIVE_DRIVER } from '@/lib/nativeDriver';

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

  const [step, setStep] = useState<AddStep>('manual');
  const [params, setParams] = useState<AddParams>({});

  // Phones: drag the title bar down to close the sheet.
  //
  // The slide in/out and the dimming behind the sheet are driven by this one
  // value (the Modal itself has no animation on phones). Letting the Modal slide
  // as well, on top of this, left its dimmed backdrop hanging on screen after
  // the sheet had been swiped away.
  const heightRef = useRef(height);
  heightRef.current = height;
  const isWideRef = useRef(isWide);
  isWideRef.current = isWide;
  const translateY = useRef(new Animated.Value(height)).current;

  // Closes the dialog: on phones the sheet slides down (taking the dimming with
  // it) and only then is the Modal hidden.
  function dismiss() {
    if (isWideRef.current) {
      closeAddBook();
      return;
    }
    Animated.timing(translateY, {
      toValue: heightRef.current,
      duration: 200,
      easing: Easing.in(Easing.cubic),
      useNativeDriver: USE_NATIVE_DRIVER,
    }).start(() => closeAddBook());
  }

  function makeDragResponder(allowed: () => boolean) {
    const settle = () => Animated.spring(translateY, { toValue: 0, useNativeDriver: USE_NATIVE_DRIVER, bounciness: 0 }).start();
    return PanResponder.create({
      onMoveShouldSetPanResponder: (_event, gesture) =>
        gesture.dy > 8 && gesture.dy > Math.abs(gesture.dx) * 1.5 && allowed(),
      onPanResponderMove: (_event, gesture) => translateY.setValue(Math.max(0, gesture.dy)),
      onPanResponderRelease: (_event, gesture) => {
        if (gesture.dy > 110 || gesture.vy > 0.9) {
          dismiss();
        } else {
          settle();
        }
      },
      onPanResponderTerminate: settle,
    });
  }

  const headerDrag = useRef(makeDragResponder(() => true)).current;

  // Start from the form every time it opens.
  useEffect(() => {
    if (!visible) {
      setStep('manual');
      setParams({});
      // Parked below the screen, ready for the next time it slides up.
      translateY.setValue(heightRef.current);
      return;
    }

    if (isWideRef.current) {
      translateY.setValue(0);
      return;
    }
    translateY.setValue(heightRef.current);
    Animated.timing(translateY, { toValue: 0, duration: 240, easing: Easing.out(Easing.cubic), useNativeDriver: USE_NATIVE_DRIVER }).start();
  }, [visible, translateY]);

  // A title carried in from "not found — add it" on Library/Reading. Declared
  // after the effect above so that effect's reset can't wipe it.
  usePendingAddQuery((query) => setParams({ title: query, ...takePendingAddExtra() }));

  const flow = useMemo<AddFlow>(
    () => ({
      go: (next, nextParams) => {
        if (nextParams) setParams(nextParams);
        setStep(next);
      },
      close: closeAddBook,
      params,
    }),
    [params]
  );


  // The dimming fades out as the sheet is dragged or slides away.
  const backdropOpacity = translateY.interpolate({
    inputRange: [0, Math.max(height, 1)],
    outputRange: [1, 0],
    extrapolate: 'clamp',
  });

  return (
    <Modal visible={visible} transparent animationType={isWide ? 'fade' : 'none'} onRequestClose={dismiss}>
      <Pressable
        style={[
          styles.backdrop,
          isWide ? styles.backdropCentered : styles.backdropBottom,
          { backgroundColor: isWide ? theme.colors.overlay : 'transparent' },
        ]}
        onPress={dismiss}
        accessibilityLabel={t('common.close')}
      >
        {isWide ? null : (
          <Animated.View
            pointerEvents="none"
            style={[StyleSheet.absoluteFill, { backgroundColor: theme.colors.overlay, opacity: backdropOpacity }]}
          />
        )}
        <Animated.View
          style={isWide ? undefined : { width: '100%', transform: [{ translateY }] }}
        >
        <Pressable
          // Swallows the press so a click inside the dialog does not close it.
          onPress={(event) => event.stopPropagation()}
          style={[
            styles.panel,
            { backgroundColor: theme.layer.floating },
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
            {step === 'configure' ? (
              <Pressable
                onPress={() => flow.go('manual')}
                hitSlop={8}
                accessibilityRole="button"
                accessibilityLabel={t('common.back')}
                style={styles.headerButton}
              >
                <Ionicons name="arrow-back" size={20} color={theme.colors.text} />
              </Pressable>
            ) : null}
            <Text variant="heading" style={{ flex: 1 }} numberOfLines={1}>
              {t('add.title')}
            </Text>
            <Pressable
              onPress={dismiss}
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
              {/* The form stays mounted (just hidden) while on the details step, so
                  going back finds what was typed. A new title from outside remounts it. */}
              <View style={[styles.body, step === 'configure' && { display: 'none' }]}>
                <ManualEntryScreen key={`${params.title ?? ''}|${params.authors ?? ''}`} />
              </View>
              {step === 'configure' ? <ConfigureScreen /> : null}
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
