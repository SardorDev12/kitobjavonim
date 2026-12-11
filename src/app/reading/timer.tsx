import * as Haptics from 'expo-haptics';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useMemo, useRef, useState } from 'react';
import { BackHandler, Platform, Pressable, ScrollView, StyleSheet, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import Ionicons from '@/components/Ionicons';
import { BookCover } from '@/components/BookCover';
import { CoMembersRow } from '@/components/CoMembersRow';
import { ProgressRing } from '@/components/ProgressRing';
import { Button, Text } from '@/components/ui';
import { confirmDialog } from '@/features/dialog/dialog';
import { useDailyGoal } from '@/features/reading/readingGoal';
import { recordReadingMinutes, useMinutesLog } from '@/features/reading/readingMinutes';
import { minutesStreak, minutesToday } from '@/features/reading/readingMinutesCalc';
import {
  clearSession,
  elapsedSeconds,
  finishEarly,
  markLogged,
  pauseSession,
  remainingSeconds,
  resumeSession,
  SESSION_SECONDS,
  startSession,
  useNow,
  useReadingSession,
} from '@/features/reading/readingTimer';
import { describeError } from '@/lib/errors';
import { useI18n } from '@/lib/i18n';
import { useLibrary, useUpdateReadingProgress } from '@/lib/queries/library';
import { useLayout, useTheme } from '@/theme';

function clock(totalSeconds: number): string {
  const m = Math.floor(totalSeconds / 60);
  const s = totalSeconds % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

async function keepScreenOn(on: boolean) {
  try {
    const KeepAwake = await import('expo-keep-awake');
    if (on) await KeepAwake.activateKeepAwakeAsync('reading-timer');
    else await KeepAwake.deactivateKeepAwake('reading-timer');
  } catch {
    // Not available in this build: the phone's own screen timeout applies.
  }
}

/**
 * A timed reading session: a countdown ring while reading, then — when the time
 * is up or "Tugatish" is pressed — a question for the page reached.
 * The clock is wall-clock (see features/reading/readingTimer.ts), so locking the
 * phone or switching apps never stops it.
 */
export default function ReadingTimerScreen() {
  const { colors: C } = useTheme();
  const router = useRouter();
  const { t } = useI18n();
  const insets = useSafeAreaInsets();
  const { width } = useLayout();
  const session = useReadingSession();
  const now = useNow(250);
  const { data: library } = useLibrary();

  // Opened from a book (entryId) the screen first waits for the reader to press start.
  const { entryId } = useLocalSearchParams<{ entryId?: string }>();
  const shownEntryId = session?.entryId ?? entryId;
  const entry = useMemo(() => library?.find((book) => book.id === shownEntryId) ?? null, [library, shownEntryId]);

  const remaining = session ? remainingSeconds(session, now) : 0;
  const elapsed = session ? elapsedSeconds(session, now) : 0;
  const done = Boolean(session) && remaining === 0;

  const hadSession = useRef(false);

  // The session ended (saved, quit) or there never was one: leave.
  useEffect(() => {
    if (session) {
      hadSession.current = true;
      return;
    }
    if (hadSession.current || !entryId) {
      if (router.canGoBack()) router.back();
      else router.replace('/');
    }
  }, [session, router, entryId]);

  // The screen stays on while reading.
  useEffect(() => {
    if (!session || done) return;
    void keepScreenOn(true);
    return () => void keepScreenOn(false);
  }, [session, done]);

  // Time is up: log the minutes once and let the person feel it.
  const logged = useRef(false);
  useEffect(() => {
    if (!session || !done || session.logged || logged.current) return;
    logged.current = true;
    recordReadingMinutes(Math.max(1, Math.round(session.durationSec / 60)), session.entryId);
    markLogged();
    try {
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    } catch {
      // No haptics on this device.
    }
  }, [session, done]);

  function confirmQuit() {
    void confirmDialog({
      icon: 'timer-outline',
      tone: 'danger',
      message: t('reading.timer.quitConfirm'),
      confirmLabel: t('reading.timer.quitYes'),
      cancelLabel: t('reading.timer.keepReading'),
    }).then((ok) => {
      if (ok) clearSession();
    });
  }

  // Desktop: Esc closes (asks first, like the Yopish button).
  useEffect(() => {
    if (Platform.OS !== 'web' || !session || done) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') confirmQuit();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
    // confirmQuit only reads t and clearSession.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [session, done]);

  // Android back: asks before throwing the session away; once done it just closes after saving the minutes.
  useEffect(() => {
    const subscription = BackHandler.addEventListener('hardwareBackPress', () => {
      if (!session) return false;
      if (done) {
        clearSession();
        return true;
      }
      confirmQuit();
      return true;
    });
    return () => subscription.remove();
    // confirmQuit only reads t and clearSession.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [session, done]);

  if (!session) {
    if (!entryId) return <View style={[styles.fill, { backgroundColor: C.background }]} />;
    return (
      <ReadyView
        entry={entry}
        onStart={() => startSession(entryId)}
        onClose={() => (router.canGoBack() ? router.back() : router.replace('/'))}
      />
    );
  }

  if (done) {
    return <DoneView entryTitle={entry?.title} minutes={Math.max(1, Math.round(session.durationSec / 60))} entry={entry} />;
  }

  const ringSize = Math.min(width - 72, 320);
  const paused = session.pausedAt !== null;

  return (
    <View style={[styles.fill, { backgroundColor: C.background, paddingTop: insets.top + 12, paddingBottom: insets.bottom + 24 }]}>
      <View style={styles.top}>
        <View style={[styles.pill, { backgroundColor: C.surfaceRaised, borderColor: C.border }]}>
          {entry ? <BookCover uri={entry.cover_url} title={entry.title} authors={entry.authors} width={20} radius={3} /> : null}
          <Text variant="label" numberOfLines={1} style={{ color: C.text, maxWidth: width - 160 }}>
            {entry?.title ?? ''}
          </Text>
        </View>
      </View>

      <View style={styles.middle}>
        <ProgressRing size={ringSize} progress={elapsed / session.durationSec} color={C.primary} trackColor={C.borderStrong} thickness={14} segments={120}>
          <Text style={{ fontSize: Math.round(ringSize * 0.23), lineHeight: Math.round(ringSize * 0.27), fontWeight: '800', letterSpacing: -1, color: C.text, fontVariant: ['tabular-nums'] }}>
            {clock(remaining)}
          </Text>
          <Text variant="body" style={{ color: C.textMuted }}>
            {paused ? t('reading.timer.paused') : t('reading.timer.remaining')}
          </Text>
        </ProgressRing>

        <Text variant="body" style={{ color: C.textMuted, textAlign: 'center', marginTop: 28, paddingHorizontal: 32 }}>
          {t('reading.timer.hint')}
        </Text>
        {session.coSessionId ? <CoMembersRow sessionId={session.coSessionId} /> : null}
      </View>

      <View style={styles.actions}>
        <RoundButton icon={paused ? 'play' : 'pause'} label={paused ? t('reading.timer.resume') : t('reading.timer.pause')} onPress={paused ? () => resumeSession() : () => pauseSession()} />
        <RoundButton icon="checkmark" label={t('reading.timer.finish')} accent onPress={() => finishEarly()} />
        <RoundButton icon="close" label={t('reading.timer.close')} onPress={confirmQuit} />
      </View>
    </View>
  );
}

/** Opened from a book: the full 30:00 and a start button — nothing runs until the reader presses it. */
function ReadyView({ entry, onStart, onClose }: { entry: import('@/types/database').LibraryEntry | null; onStart: () => void; onClose: () => void }) {
  const { colors: C } = useTheme();
  const { t } = useI18n();
  const insets = useSafeAreaInsets();
  const { width } = useLayout();
  const ringSize = Math.min(width - 72, 320);

  return (
    <View style={[styles.fill, { backgroundColor: C.background, paddingTop: insets.top + 12, paddingBottom: insets.bottom + 24 }]}>
      <View style={styles.top}>
        <View style={[styles.pill, { backgroundColor: C.surfaceRaised, borderColor: C.border }]}>
          {entry ? <BookCover uri={entry.cover_url} title={entry.title} authors={entry.authors} width={20} radius={3} /> : null}
          <Text variant="label" numberOfLines={1} style={{ color: C.text, maxWidth: width - 160 }}>
            {entry?.title ?? ''}
          </Text>
        </View>
      </View>
      <View style={styles.middle}>
        <ProgressRing size={ringSize} progress={0} color={C.primary} trackColor={C.borderStrong} thickness={14} segments={120}>
          <Text style={{ fontSize: Math.round(ringSize * 0.23), lineHeight: Math.round(ringSize * 0.27), fontWeight: '800', letterSpacing: -1, color: C.text, fontVariant: ['tabular-nums'] }}>
            {clock(SESSION_SECONDS)}
          </Text>
        </ProgressRing>
        <Text variant="body" style={{ color: C.textMuted, textAlign: 'center', marginTop: 28, paddingHorizontal: 32 }}>
          {t('reading.timer.hint')}
        </Text>
      </View>
      <View style={styles.actions}>
        <RoundButton icon="play" label={t('reading.timer.begin')} accent onPress={onStart} />
        <RoundButton icon="close" label={t('reading.timer.close')} onPress={onClose} />
      </View>
    </View>
  );
}

function RoundButton({ icon, label, onPress, accent = false }: { icon: 'play' | 'pause' | 'checkmark' | 'close'; label: string; onPress: () => void; accent?: boolean }) {
  const { colors: C } = useTheme();
  return (
    <View style={{ alignItems: 'center', gap: 8 }}>
      <Pressable
        onPress={onPress}
        accessibilityRole="button"
        accessibilityLabel={label}
        style={({ pressed }) => [styles.round, { backgroundColor: C.surfaceRaised, borderColor: C.border }, pressed && { opacity: 0.7 }]}
      >
        <Ionicons name={icon} size={28} color={accent ? C.primary : C.text} />
      </Pressable>
      <Text variant="caption" style={{ color: C.textMuted }}>
        {label}
      </Text>
    </View>
  );
}

/** Time is up: ask for the page reached and show what today added up to. */
function DoneView({ entry, entryTitle, minutes }: { entry: import('@/types/database').LibraryEntry | null; entryTitle?: string; minutes: number }) {
  const { t } = useI18n();
  const { colors: C } = useTheme();
  const insets = useSafeAreaInsets();
  const log = useMinutesLog();
  const updateProgress = useUpdateReadingProgress();

  const total = entry?.page_count ?? null;
  const startPage = entry?.current_page ?? 0;
  const [pageText, setPageText] = useState(String(startPage || ''));
  const [error, setError] = useState<string | null>(null);

  const page = Math.max(0, Math.floor(Number(pageText) || 0));
  const clamped = total ? Math.min(page, total) : page;
  const pagesRead = Math.max(0, clamped - startPage);

  function bump(by: number) {
    const next = Math.max(0, (Number(pageText) || startPage) + by);
    setPageText(String(total ? Math.min(next, total) : next));
  }

  async function save() {
    setError(null);
    try {
      if (entry && clamped !== startPage) {
        await updateProgress.mutateAsync({
          userBookId: entry.id,
          patch: { current_page: clamped > 0 ? clamped : null, progress_percent: null },
        });
      }
      clearSession();
    } catch (cause) {
      setError(describeError(cause, t));
    }
  }

  const streak = minutesStreak(log);
  const goal = useDailyGoal();
  const today = minutesToday(log);
  const percent = total ? Math.min(100, Math.round((clamped / total) * 100)) : null;

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: C.background }}
      contentContainerStyle={{ flexGrow: 1, alignItems: 'center', paddingTop: insets.top + 32, paddingBottom: insets.bottom + 20, paddingHorizontal: 16 }}
      keyboardShouldPersistTaps="handled"
    >
      <View style={styles.doneColumn}>
        <View style={{ alignItems: 'center', gap: 6 }}>
          <ProgressRing size={132} progress={goal > 0 ? today / goal : 0} color={C.primary} trackColor={C.borderStrong} thickness={11} segments={90}>
            <Text style={{ fontSize: 30, lineHeight: 34, fontWeight: '800', color: C.text, fontVariant: ['tabular-nums'] }}>
              {today}
              <Text style={{ fontSize: 15, fontWeight: '600', color: C.textMuted }}> / {goal}</Text>
            </Text>
            <Text variant="caption" style={{ color: C.textMuted }}>
              {t('reading.timer.ringToday')}
            </Text>
          </ProgressRing>
          <Text variant="title" style={{ color: C.text, textAlign: 'center', marginTop: 12 }}>
            {t('reading.timer.doneTitle', { minutes })}
          </Text>
          <Text variant="body" style={{ color: C.textMuted, textAlign: 'center' }}>
            {t('reading.timer.doneSub')}
          </Text>
          {entry ? (
            <View style={[styles.bookChip, { backgroundColor: C.surfaceRaised, borderColor: C.border }]}>
              <BookCover uri={entry.cover_url} title={entry.title} authors={entry.authors} width={18} radius={3} />
              <Text variant="label" numberOfLines={1} style={{ color: C.text, maxWidth: 220 }}>
                {entryTitle ?? entry.title}
              </Text>
            </View>
          ) : null}
        </View>

        <View style={styles.statRow}>
          <StatTile label={t('reading.timer.statSession')} value={t('reading.timer.minShort', { count: minutes })} />
          <StatTile label={t('reading.timer.statToday')} value={t('reading.timer.minShort', { count: today })} />
          <StatTile label={t('reading.timer.statStreak')} value={streak > 0 ? `🔥 ${t('reading.timer.streakDays', { count: streak })}` : '–'} hot={streak > 0} />
        </View>

        <View style={[styles.pagePanel, { backgroundColor: C.surfaceRaised, borderColor: C.border }]}>
          <Text variant="caption" style={{ color: C.textMuted, fontWeight: '600', letterSpacing: 0.8, textTransform: 'uppercase' }}>
            {t('reading.timer.pageLabel')}
          </Text>
          <View style={styles.stepper}>
            <StepButton label="−" onPress={() => bump(-1)} />
            <View style={{ alignItems: 'center', flex: 1 }}>
              <TextInput
                value={pageText}
                onChangeText={(value) => setPageText(value.replace(/[^0-9]/g, ''))}
                keyboardType="number-pad"
                inputMode="numeric"
                maxLength={total ? String(total).length : 5}
                returnKeyType="done"
                selectTextOnFocus
                accessibilityLabel={t('reading.timer.pageLabel')}
                style={[styles.pageInput, { color: C.text }]}
              />
              <Text variant="caption" style={{ color: C.textMuted }}>
                {total ? `${t('book.currentPageHint', { total })}${percent !== null ? ` · ${percent}%` : ''}` : ' '}
              </Text>
            </View>
            <StepButton label="+" onPress={() => bump(1)} />
          </View>
          {percent !== null ? (
            <View style={[styles.track, { backgroundColor: C.borderStrong }]}>
              <View style={{ height: '100%', width: `${percent}%`, backgroundColor: C.primary, borderRadius: 99 }} />
            </View>
          ) : null}
          <View style={styles.chips}>
            {[10, 20, 30].map((n) => (
              <Pressable
                key={n}
                onPress={() => bump(n)}
                accessibilityRole="button"
                style={({ pressed }) => [styles.chip, { backgroundColor: C.primarySoft }, pressed && { opacity: 0.7 }]}
              >
                <Text variant="label" style={{ color: C.primaryOnSoft, fontWeight: '700' }}>
                  +{n}
                </Text>
              </Pressable>
            ))}
          </View>
          <Text variant="caption" style={{ color: C.primary, fontWeight: '700', textAlign: 'center' }}>
            {t('reading.timer.pagesThis', { pages: pagesRead })}
          </Text>
        </View>

        {error ? (
          <Text variant="caption" style={{ color: C.danger }}>
            {error}
          </Text>
        ) : null}

        <View style={{ gap: 4 }}>
          <Button title={t('common.save')} block loading={updateProgress.isPending} onPress={() => void save()} />
          <Pressable onPress={() => clearSession()} accessibilityRole="button" style={{ alignItems: 'center', paddingVertical: 12 }}>
            <Text variant="body" style={{ color: C.textMuted }}>
              {t('reading.timer.later')}
            </Text>
          </Pressable>
        </View>
      </View>
    </ScrollView>
  );
}

function StatTile({ label, value, hot = false }: { label: string; value: string; hot?: boolean }) {
  const { colors: C } = useTheme();
  return (
    <View style={[styles.statTile, hot ? { backgroundColor: C.accentSoft, borderColor: 'transparent' } : { backgroundColor: C.surfaceRaised, borderColor: C.border }]}>
      <Text variant="caption" style={{ color: hot ? C.accent : C.textMuted }}>
        {label}
      </Text>
      <Text variant="bodyStrong" numberOfLines={1} style={{ color: hot ? C.accent : C.text, fontSize: 17, fontVariant: ['tabular-nums'] }}>
        {value}
      </Text>
    </View>
  );
}

function StepButton({ label, onPress }: { label: string; onPress: () => void }) {
  const { colors: C } = useTheme();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={label}
      style={({ pressed }) => [styles.stepButton, { backgroundColor: C.background, borderColor: C.border }, pressed && { opacity: 0.6 }]}
    >
      <Text style={{ fontSize: 24, lineHeight: 28, color: C.text }}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  top: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', paddingHorizontal: 20 },
  pill: { flexDirection: 'row', alignItems: 'center', gap: 8, borderWidth: 1, borderRadius: 99, paddingVertical: 6, paddingLeft: 8, paddingRight: 14 },
  middle: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  actions: { flexDirection: 'row', justifyContent: 'center', gap: 26 },
  round: { width: 68, height: 68, borderRadius: 34, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  doneColumn: { width: '100%', maxWidth: 460, gap: 20 },
  bookChip: { flexDirection: 'row', alignItems: 'center', gap: 8, borderWidth: 1, borderRadius: 99, paddingVertical: 5, paddingLeft: 6, paddingRight: 12, marginTop: 6 },
  statRow: { flexDirection: 'row', gap: 10 },
  statTile: { flex: 1, borderWidth: 1, borderRadius: 16, padding: 12, gap: 2 },
  pagePanel: { borderWidth: 1, borderRadius: 20, padding: 18, gap: 14 },
  stepper: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  stepButton: { width: 48, height: 48, borderRadius: 24, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  pageInput: { fontSize: 44, lineHeight: 50, fontWeight: '800', letterSpacing: -1, textAlign: 'center', minWidth: 120, padding: 0, fontVariant: ['tabular-nums'] },
  track: { height: 8, borderRadius: 99, overflow: 'hidden' },
  chips: { flexDirection: 'row', gap: 8 },
  chip: { flex: 1, alignItems: 'center', paddingVertical: 10, borderRadius: 99 },
});
