import { useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Platform, Pressable, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import Ionicons from '@/components/Ionicons';
import { buildSlides } from '@/components/yearReview/Slides';
import { buildShareCard } from '@/components/yearReview/card';
import { ShareCard } from '@/components/yearReview/ShareCard';
import { shareYearImage } from '@/components/yearReview/shareImage';
import { Button, LoadingState, Text } from '@/components/ui';
import { useAuth } from '@/features/auth/AuthProvider';
import { useMinutesLog } from '@/features/reading/readingMinutes';
import { markYearSeen } from '@/features/yearReview/seen';
import { useStoryMusic } from '@/features/yearReview/useStoryMusic';
import { useI18n } from '@/lib/i18n';
import { useLibrary } from '@/lib/queries/library';
import { useLibraryCategoryCounts } from '@/lib/queries/categories';
import { useReadingActivity, useReadingPagesLog } from '@/lib/queries/readingActivity';
import { useCategoryOptions } from '@/lib/queries/reference';
import { PERSONA_EMOJI } from '@/components/yearReview/card';
import { computeYearReview, defaultReviewYear } from '@/lib/yearInReview';
import { useLayout, useTheme } from '@/theme';

/**
 * "Your year in Shelfiee": a tappable story of the reader's year — books,
 * pages, time, busiest month, streaks, genres, author, records, best read and
 * a reader type — ending on a summary that can be shared. Tap the right side
 * for next, the left for back, hold to pause. It is all worked out on the phone
 * from data the app already has.
 */
export default function YearReviewScreen() {
  const theme = useTheme();
  const router = useRouter();
  const { t, locale } = useI18n();
  const insets = useSafeAreaInsets();
  const { width, height, isWide } = useLayout();
  const { profile, user } = useAuth();
  const params = useLocalSearchParams<{ year?: string }>();
  const year = Number(params.year) || defaultReviewYear();

  const { data: library, isPending } = useLibrary();
  const { data: activityDates } = useReadingActivity();
  const { data: pagesLog } = useReadingPagesLog();
  const minutesLog = useMinutesLog();
  const categoryOptions = useCategoryOptions();

  const finishedIds = useMemo(
    () =>
      (library ?? [])
        .filter((entry) => entry.reading_status === 'finished' && entry.date_finished?.startsWith(`${year}-`))
        .map((entry) => entry.id),
    [library, year]
  );
  const { data: categoryCounts } = useLibraryCategoryCounts(finishedIds);

  const review = useMemo(
    () =>
      computeYearReview({
        library: library ?? [],
        year,
        pagesLog: pagesLog ?? [],
        activityDates: activityDates ?? [],
        minutesLog,
        categoryCounts: categoryCounts ?? {},
      }),
    [library, year, pagesLog, activityDates, minutesLog, categoryCounts]
  );
  const slides = useMemo(() => buildSlides(review), [review]);

  const [index, setIndex] = useState(0);
  const [elapsed, setElapsed] = useState(0);
  const [paused, setPaused] = useState(false);
  // Recording a video of the story: steps through "how to" → countdown → the story playing by itself → done.
  const [recording, setRecording] = useState<'off' | 'ready' | 'count' | 'play' | 'done'>('off');
  const [count, setCount] = useState(3);
  const cardRef = useRef<View>(null);
  const pausedRef = useRef(false);
  pausedRef.current = recording === 'off' ? paused : recording !== 'play';
  const storyPlaying = !pausedRef.current;

  const hasStory = !isPending && review.booksFinished > 0;
  const music = useStoryMusic({ enabled: hasStory, playing: storyPlaying });

  const close = useCallback(() => {
    if (router.canGoBack()) router.back();
    else router.replace('/reading/stats');
  }, [router]);

  // One clock for the whole story: seconds since the current slide appeared.
  useEffect(() => {
    let last = Date.now();
    const timer = setInterval(() => {
      const now = Date.now();
      const dt = (now - last) / 1000;
      last = now;
      if (!pausedRef.current) setElapsed((value) => value + dt);
    }, 33);
    return () => clearInterval(timer);
  }, []);

  const slide = slides[Math.min(index, slides.length - 1)];

  // Reaching the summary counts as watched: the Reading tab stops showing the card.
  const atSummary = index >= slides.length - 1 && review.booksFinished > 0;
  useEffect(() => {
    if (atSummary) markYearSeen(year);
  }, [atSummary, year]);

  const goNext = useCallback(() => {
    setIndex((current) => Math.min(slides.length - 1, current + 1));
    setElapsed(0);
  }, [slides.length]);

  const goBack = useCallback(() => {
    if (elapsed > 1.2) setElapsed(0);
    else {
      setIndex((current) => Math.max(0, current - 1));
      setElapsed(0);
    }
  }, [elapsed]);

  // Moves on by itself when the slide's time is up (the summary stays).
  useEffect(() => {
    if (slide.duration != null && elapsed >= slide.duration && index < slides.length - 1) goNext();
    // While recording, the summary is held for a few seconds and then the recording ends.
    if (recording === 'play' && index === slides.length - 1 && elapsed >= 4.5) setRecording('done');
  }, [elapsed, slide, index, slides.length, goNext, recording]);

  // The 3-2-1 before the story plays by itself, so the screen recorder's own controls can slide away.
  useEffect(() => {
    if (recording !== 'count') return;
    setCount(3);
    const timers = [setTimeout(() => setCount(2), 1000), setTimeout(() => setCount(1), 2000), setTimeout(() => { setIndex(0); setElapsed(0); setRecording('play'); }, 3000)];
    return () => timers.forEach(clearTimeout);
  }, [recording]);

  // Desktop: arrow keys and Esc.
  useEffect(() => {
    if (Platform.OS !== 'web') return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'ArrowRight') goNext();
      else if (event.key === 'ArrowLeft') goBack();
      else if (event.key === 'Escape') close();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [goNext, goBack, close]);

  function replay() {
    setIndex(0);
    setElapsed(0);
  }

  function shareMessage(): string {
    return [
      t('yir.share.header', { year: review.year }),
      t('reading.shareBooks', { count: review.booksFinished }),
      review.pagesRead > 0 ? t('reading.sharePages', { count: review.pagesRead }) : null,
      review.minutes >= 60 ? `${Math.round(review.minutes / 60)} ${t('yir.summary.hours')}` : null,
      review.longestStreak > 1 ? t('yir.days.streak', { count: review.longestStreak }) : null,
      t('yir.share.persona', { name: t(`yir.persona.${review.persona}`), emoji: PERSONA_EMOJI[review.persona] }),
      'https://shelfiee.uz',
    ]
      .filter((line): line is string => Boolean(line))
      .join('\n');
  }

  // The last slide as a picture, together with the text.
  function share() {
    void shareYearImage({ cardRef, card, message: shareMessage(), dialogTitle: t('yir.summary.title', { year: review.year }) });
  }

  function startRecording() {
    setIndex(0);
    setElapsed(0);
    setRecording('ready');
  }

  const storyWidth = Math.min(width, 440);
  const storyHeight = isWide ? Math.min(height - 32, 860) : height;
  const s = storyWidth / 390;
  const name = profile?.display_name?.trim() || user?.email?.split('@')[0] || 'Kitobxon';

  if (isPending) {
    return (
      <View style={[styles.fill, { backgroundColor: theme.colors.background }]}>
        <LoadingState />
      </View>
    );
  }

  if (review.booksFinished === 0) {
    return (
      <View style={[styles.fill, styles.center, { backgroundColor: theme.colors.background, padding: 32, gap: 20 }]}>
        <Text variant="body" color="textMuted" style={{ textAlign: 'center' }}>
          {t('yir.empty')}
        </Text>
        <Button title={t('yir.close')} onPress={close} />
      </View>
    );
  }

  const categoryLabel = (id: string) => categoryOptions.find((option) => option.value === id)?.label ?? id;
  const isLast = index === slides.length - 1;
  const card = buildShareCard({ review, name, tr: t, locale, categoryLabel });
  const recordingUi = recording !== 'off';

  return (
    <View style={[styles.fill, styles.center, { backgroundColor: '#000' }]}>
      <View style={{ width: storyWidth, height: storyHeight, borderRadius: isWide ? 28 : 0, overflow: 'hidden', backgroundColor: '#000' }}>
        {slide.render({
          review,
          t: elapsed,
          s,
          width: storyWidth,
          name,
          avatarUrl: profile?.avatar_url ?? null,
          locale,
          tr: t,
          categoryLabel,
          onShare: share,
          onRecord: startRecording,
          onReplay: replay,
          onClose: close,
        })}

        {/* Tap zones: the right side goes forward, the left side back; holding pauses.
            On the last slide they stop above the buttons. Off while recording a video. */}
        {recordingUi ? null : <View style={[StyleSheet.absoluteFill, { bottom: isLast ? 330 * s : 0, top: insets.top + 50 }]} pointerEvents="box-none">
          <View style={styles.zones}>
            <Pressable
              style={{ flex: 1 }}
              onPressIn={() => setPaused(true)}
              onPressOut={() => setPaused(false)}
              onLongPress={() => {}}
              delayLongPress={250}
              onPress={goBack}
              accessibilityLabel="‹"
            />
            <Pressable
              style={{ flex: 2.2 }}
              onPressIn={() => setPaused(true)}
              onPressOut={() => setPaused(false)}
              onLongPress={() => {}}
              delayLongPress={250}
              onPress={isLast ? undefined : goNext}
              accessibilityLabel="›"
            />
          </View>
        </View>}

        {/* Progress segments and the close button. */}
        {recordingUi ? null : <View style={[styles.top, { paddingTop: insets.top + 10, paddingHorizontal: 14 * s }]} pointerEvents="box-none">
          <View style={styles.bars} pointerEvents="none">
            {slides.map((item, i) => {
              const fill = i < index ? 1 : i === index ? (item.duration ? Math.min(1, elapsed / item.duration) : 1) : 0;
              return (
                <View key={item.key} style={styles.bar}>
                  <View style={{ height: '100%', width: `${fill * 100}%`, backgroundColor: '#fff', borderRadius: 2 }} />
                </View>
              );
            })}
          </View>
          <View style={styles.closeRow}>
            {music.available ? (
              <Pressable onPress={music.toggleMuted} hitSlop={14} accessibilityRole="button" accessibilityLabel={t('yir.music')} accessibilityState={{ selected: !music.muted }} style={[styles.close, { marginRight: 10 }]}>
                <Ionicons name={music.muted ? 'volume-mute' : 'volume-high'} size={20} color="#fff" />
              </Pressable>
            ) : null}
            <Pressable onPress={close} hitSlop={14} accessibilityRole="button" accessibilityLabel={t('yir.close')} style={styles.close}>
              <Ionicons name="close" size={22} color="#fff" />
            </Pressable>
          </View>
        </View>}

        {recording === 'ready' ? (
          <View style={styles.overlay}>
            <Text style={{ color: '#fff', fontSize: 28 * s, fontWeight: '800', textAlign: 'center' }}>{t('yir.record.title')}</Text>
            <View style={{ gap: 12 * s, marginVertical: 22 * s }}>
              {(['yir.record.step1', 'yir.record.step2', 'yir.record.step3'] as const).map((key, i) => (
                <View key={key} style={{ flexDirection: 'row', gap: 12 * s, alignItems: 'flex-start' }}>
                  <View style={{ width: 28 * s, height: 28 * s, borderRadius: 14 * s, backgroundColor: '#E2C37C', alignItems: 'center', justifyContent: 'center' }}>
                    <Text style={{ color: '#1B1A17', fontWeight: '800', fontSize: 15 * s }}>{i + 1}</Text>
                  </View>
                  <Text style={{ flex: 1, color: '#fff', fontSize: 16 * s, lineHeight: 22 * s }}>{t(key)}</Text>
                </View>
              ))}
            </View>
            <Button title={t('yir.record.start')} block onPress={() => setRecording('count')} />
            <Pressable onPress={() => setRecording('off')} accessibilityRole="button" style={{ alignItems: 'center', paddingVertical: 14 * s }}>
              <Text style={{ color: '#fff', opacity: 0.8, fontSize: 16 * s }}>{t('yir.record.cancel')}</Text>
            </Pressable>
          </View>
        ) : null}

        {recording === 'count' ? (
          <View style={[styles.overlay, { alignItems: 'center' }]}>
            <Text style={{ color: '#fff', fontSize: 160 * s, lineHeight: 180 * s, fontWeight: '900' }}>{count}</Text>
          </View>
        ) : null}

        {recording === 'done' ? (
          <View style={[styles.doneBar, { paddingBottom: insets.bottom + 18 * s }]}>
            <Text style={{ color: '#fff', fontSize: 17 * s, fontWeight: '800', textAlign: 'center' }}>{t('yir.record.done')}</Text>
            <View style={{ flexDirection: 'row', gap: 10 * s, marginTop: 12 * s }}>
              <Pressable onPress={() => { setIndex(0); setElapsed(0); setRecording('ready'); }} accessibilityRole="button" style={styles.doneButton}>
                <Text style={{ color: '#fff', fontWeight: '800', fontSize: 15 * s }}>{t('yir.record.again')}</Text>
              </Pressable>
              <Pressable onPress={() => setRecording('off')} accessibilityRole="button" style={[styles.doneButton, { backgroundColor: '#E2C37C' }]}>
                <Text style={{ color: '#1B1A17', fontWeight: '800', fontSize: 15 * s }}>{t('yir.close')}</Text>
              </Pressable>
            </View>
          </View>
        ) : null}
      </View>
      {Platform.OS === 'web' ? null : <ShareCard ref={cardRef} card={card} />}
    </View>
  );
}

const styles = StyleSheet.create({
  overlay: { position: 'absolute', left: 0, right: 0, top: 0, bottom: 0, backgroundColor: 'rgba(8,16,12,0.92)', padding: 28, justifyContent: 'center' },
  doneBar: { position: 'absolute', left: 0, right: 0, bottom: 0, backgroundColor: 'rgba(8,16,12,0.9)', paddingHorizontal: 24, paddingTop: 18 },
  doneButton: { flex: 1, height: 46, borderRadius: 23, backgroundColor: 'rgba(255,255,255,0.18)', alignItems: 'center', justifyContent: 'center' },
  fill: { flex: 1 },
  center: { alignItems: 'center', justifyContent: 'center' },
  zones: { flex: 1, flexDirection: 'row' },
  top: { position: 'absolute', left: 0, right: 0, top: 0 },
  bars: { flexDirection: 'row', gap: 4 },
  bar: { flex: 1, height: 4, borderRadius: 2, backgroundColor: 'rgba(255,255,255,0.35)', overflow: 'hidden' },
  closeRow: { flexDirection: 'row', justifyContent: 'flex-end', marginTop: 10 },
  close: { width: 36, height: 36, borderRadius: 18, backgroundColor: 'rgba(0,0,0,0.28)', alignItems: 'center', justifyContent: 'center' },
});
