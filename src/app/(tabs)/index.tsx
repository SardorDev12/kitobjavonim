import Ionicons from '@/components/Ionicons';
import { useRouter } from 'expo-router';
import { useEffect, useMemo, useRef, useState } from 'react';
import { FlatList, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { BookCover } from '@/components/BookCover';
import { YearBanner } from '@/components/YearBanner';
import { useYearSeen } from '@/features/yearReview/seen';
import { reviewYearToOffer } from '@/lib/yearInReview';
import { PillButton, ReaderRow } from '@/components/ReaderRow';
import { Avatar } from '@/components/ui';
import { useCoReading } from '@/features/partners/useCoReading';
import { readerIsReading, useCoInvites, useFriendRequests, useFriends, useReadersNow } from '@/lib/queries/partners';
import { ProgressRing } from '@/components/ProgressRing';
import { Button, ScreenSkeleton, Sheet, Text, TextField } from '@/components/ui';
import { goToTab } from '@/features/tabs/activeTab';
import { scrollTopReporter } from '@/features/refresh/appRefresh';
import { useMinutesLog } from '@/features/reading/readingMinutes';
import { useDailyGoal, setDailyGoal } from '@/features/reading/readingGoal';
import { minutesStreak, minutesToday } from '@/features/reading/readingMinutesCalc';
import { remainingSeconds, useNow, useReadingSession } from '@/features/reading/readingTimer';
import { formatAuthors } from '@/lib/format';
import { useI18n } from '@/lib/i18n';
import { useLibrary } from '@/lib/queries/library';
import { computeReadingStats } from '@/lib/readingStats';
import { useYearlyGoal } from '@/features/reading/yearlyGoal';
import { YearGoalSheet } from '@/components/YearGoalSheet';
import { ProgressSheet } from '@/components/ProgressSheet';
import { useLayout, useTheme } from '@/theme';
import type { LibraryEntry } from '@/types/database';

const COLUMN_MAX_WIDTH = 520;

/**
 * Books currently being read: the newest one is a large "spotlight" (cover,
 * one big percentage, one bar, one primary button), any others are compact
 * rows beneath it.
 *
 * No new query — reuses useLibrary() (already loads the whole library into
 * cache) filtered client-side, the same "small enough to hold in cache"
 * reasoning useLibrary() itself is built on.
 */
export default function ReadingTrackerScreen() {
  const theme = useTheme();
  const { maxContentWidth, pagePadding } = useLayout();
  const { t } = useI18n();
  const router = useRouter();
  const insets = useSafeAreaInsets();

  const { data: library, isPending } = useLibrary();
  const [activeEntry, setActiveEntry] = useState<LibraryEntry | null>(null);

  // date_started rather than updated_at: it's always set the moment a copy
  // enters 'reading' and moves whenever a reader picks a book back up — so the
  // freshest date_started is a reliable "what am I reading right now" signal.
  const inProgress = useMemo(
    () =>
      (library ?? [])
        .filter((entry) => entry.reading_status === 'reading')
        .sort((a, b) => (b.date_started ?? '').localeCompare(a.date_started ?? '')),
    [library]
  );
  const finished = useMemo(
    () =>
      (library ?? [])
        .filter((entry) => entry.reading_status === 'finished')
        .sort((a, b) => (b.date_finished ?? '').localeCompare(a.date_finished ?? '')),
    [library]
  );
  const finishedThisYear = useMemo(() => computeReadingStats(library ?? []).finished.year, [library]);
  const reportScrollTop = useMemo(() => scrollTopReporter('index'), []);
  // The year-in-review card sits on top of this tab until it has been watched; after that it lives only on the stats page.
  const offerYear = useMemo(() => reviewYearToOffer(library ?? []), [library]);
  const yearSeen = useYearSeen(offerYear);
  const showYear = offerYear != null && !yearSeen;

  if (isPending) return <ScreenSkeleton />;

  return (
    <View style={[styles.fill, styles.center, { backgroundColor: theme.colors.background, paddingTop: insets.top }]}>
      <View style={[styles.fill, { width: '100%', maxWidth: maxContentWidth }]}>
        <View style={{ paddingHorizontal: pagePadding, paddingTop: theme.spacing.md, alignItems: 'flex-start' }}>
          <ReadersNowPill />
        </View>
        <View style={[styles.header, { paddingHorizontal: pagePadding, paddingTop: theme.spacing.sm }]}>
          <Text variant="display" style={{ flex: 1 }}>
            {t('reading.title')}
          </Text>
          <PeopleButton />
          <Pressable
            onPress={() => router.push('/reading/stats')}
            hitSlop={8}
            accessibilityRole="button"
            accessibilityLabel={t('reading.statsTitle')}
            style={({ pressed }) => [
              styles.iconButton,
              { backgroundColor: theme.colors.surfaceRaised, borderColor: theme.colors.border },
              pressed && { opacity: 0.6 },
            ]}
          >
            <Ionicons name="stats-chart-outline" size={20} color={theme.colors.text} />
          </Pressable>
        </View>

        {inProgress.length > 0 ? (
          <FlatList
            data={[]}
            renderItem={() => null}
            onScroll={reportScrollTop}
            scrollEventThrottle={16}
            contentContainerStyle={{ paddingHorizontal: pagePadding, paddingTop: theme.spacing.sm, paddingBottom: theme.spacing['2xl'] }}
            ListHeaderComponent={
              <View style={[styles.column, { gap: theme.spacing.lg }]}>
                {showYear ? <YearBanner year={offerYear} /> : null}
                <CoInviteCards />
                <ReadingTabRow count={inProgress.length} />
                <ReadingCarousel entries={inProgress} onUpdate={setActiveEntry} />
                <DailyGoalCard />
                <YearGoalCard done={finishedThisYear} />
                <FinishedShelf entries={finished} />
                <FriendsNow />
              </View>
            }
          />
        ) : (
          <EmptyReading onPick={() => goToTab('library')} />
        )}
      </View>

      <ProgressSheet visible={activeEntry !== null} onClose={() => setActiveEntry(null)} entry={activeEntry} />
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1, flexGrow: 1 },
  center: { alignItems: 'center' },
  column: { width: '100%', maxWidth: COLUMN_MAX_WIDTH, alignSelf: 'center' },
  header: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  goal: { flexDirection: 'row', alignItems: 'center', borderWidth: 1, marginTop: 4 },
  streak: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 9, paddingVertical: 3 },
  iconButton: { width: 40, height: 40, borderRadius: 20, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
});

const GOAL_PRESETS = [15, 30, 45];

/** Pick a daily goal from a few presets or type any number of minutes. */
function GoalSheet({ visible, onClose, goal }: { visible: boolean; onClose: () => void; goal: number }) {
  const theme = useTheme();
  const { t } = useI18n();
  const [text, setText] = useState(String(goal));

  useEffect(() => {
    if (visible) setText(String(goal));
  }, [visible, goal]);

  const value = Number(text);
  const valid = Number.isFinite(value) && value >= 1;

  function save() {
    if (!valid) return;
    setDailyGoal(value);
    onClose();
  }

  return (
    <Sheet visible={visible} onClose={onClose} title={t('reading.goal.title')}>
      <Text variant="body" color="textMuted">
        {t('reading.goal.hint')}
      </Text>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: theme.spacing.sm, marginTop: theme.spacing.md }}>
        {GOAL_PRESETS.map((minutes) => {
          const selected = Number(text) === minutes;
          return (
            <Pressable
              key={minutes}
              onPress={() => setText(String(minutes))}
              accessibilityRole="button"
              style={({ pressed }) => [
                {
                  paddingHorizontal: 18,
                  paddingVertical: 10,
                  borderRadius: theme.radius.pill,
                  backgroundColor: selected ? theme.colors.primary : theme.colors.primarySoft,
                },
                pressed && { opacity: 0.7 },
              ]}
            >
              <Text variant="label" style={{ color: selected ? theme.colors.textInverted : theme.colors.primaryOnSoft, fontWeight: '700' }}>
                {minutes}
              </Text>
            </Pressable>
          );
        })}
      </View>
      <TextField
        containerStyle={{ marginTop: theme.spacing.md }}
        label={t('reading.goal.custom')}
        value={text}
        onChangeText={(next) => setText(next.replace(/[^0-9]/g, ''))}
        keyboardType="number-pad"
        inputMode="numeric"
        maxLength={3}
        returnKeyType="done"
        onSubmitEditing={save}
      />
      <Button title={t('common.save')} block disabled={!valid} onPress={save} style={{ marginTop: theme.spacing.md }} />
    </Sheet>
  );
}

/** "● 128 kishi o‘qiyapti": the anonymous number of people with a running timer; opens Kitobxonlar. */
function ReadersNowPill() {
  const theme = useTheme();
  const { t } = useI18n();
  const router = useRouter();
  const { data } = useReadersNow();
  if (!data) return null;
  return (
    <Pressable
      onPress={() => router.push('/readers')}
      accessibilityRole="button"
      style={({ pressed }) => [
        { flexDirection: 'row', alignItems: 'center', gap: 7, backgroundColor: theme.colors.primarySoft, borderRadius: theme.radius.pill, paddingVertical: 5, paddingLeft: 10, paddingRight: 12 },
        pressed && { opacity: 0.7 },
      ]}
    >
      <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: theme.colors.success }} />
      <Text variant="caption" style={{ color: theme.colors.primaryOnSoft, fontWeight: '700' }}>
        {t('readers.livePill', { count: data })}
      </Text>
    </Pressable>
  );
}

/** The round button to Kitobxonlar, with a dot when a friend request or invitation is waiting. */
function PeopleButton() {
  const theme = useTheme();
  const { t } = useI18n();
  const router = useRouter();
  const { data: requests } = useFriendRequests();
  const { data: invites } = useCoInvites();
  const waiting = (requests ?? []).some((request) => request.direction === 'incoming') || (invites ?? []).length > 0;
  return (
    <Pressable
      onPress={() => router.push('/readers')}
      hitSlop={8}
      accessibilityRole="button"
      accessibilityLabel={t('readers.title')}
      style={({ pressed }) => [
        styles.iconButton,
        { backgroundColor: theme.colors.surfaceRaised, borderColor: theme.colors.border, marginRight: 8 },
        pressed && { opacity: 0.6 },
      ]}
    >
      <Ionicons name="people-outline" size={20} color={theme.colors.text} />
      {waiting ? <View style={{ position: 'absolute', right: 6, top: 6, width: 9, height: 9, borderRadius: 5, backgroundColor: theme.colors.danger }} /> : null}
    </Pressable>
  );
}

/** Invitations to read together. No book is shown: everyone reads their own. */
function CoInviteCards() {
  const theme = useTheme();
  const { t } = useI18n();
  const { data } = useCoInvites();
  const coReading = useCoReading();
  const [hidden, setHidden] = useState<string[]>([]);
  const invites = (data ?? []).filter((invite) => !hidden.includes(invite.session_id)).slice(0, 2);
  if (invites.length === 0) return null;

  return (
    <View style={{ gap: theme.spacing.sm, marginBottom: theme.spacing.sm }}>
      {invites.map((invite) => (
        <View
          key={invite.session_id}
          style={{ backgroundColor: theme.colors.surfaceRaised, borderColor: theme.colors.border, borderWidth: 1, borderRadius: theme.radius.lg, padding: theme.spacing.md, gap: theme.spacing.md }}
        >
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: theme.spacing.md }}>
            <Avatar uri={invite.host_avatar} name={invite.host_name} size={42} />
            <View style={{ flex: 1, minWidth: 0 }}>
              <Text variant="bodyStrong">{t('readers.inviteCard.title', { name: invite.host_name })}</Text>
              <Text variant="caption" color="textMuted">
                {t('readers.inviteCard.sub', { minutes: Math.round(invite.duration_sec / 60) })}
              </Text>
            </View>
          </View>
          <View style={{ flexDirection: 'row', gap: theme.spacing.sm }}>
            <View style={{ flex: 1.3 }}>
              <Button title={t('readers.join')} size="md" block loading={coReading.busy} onPress={() => void coReading.acceptInvite(invite.session_id)} />
            </View>
            <View style={{ flex: 1 }}>
              <Button title={t('readers.inviteCard.later')} variant="secondary" size="md" block onPress={() => setHidden((current) => [...current, invite.session_id])} />
            </View>
          </View>
        </View>
      ))}
    </View>
  );
}

/** Friends reading or online right now (up to three); "Hammasi" opens Kitobxonlar. */
function FriendsNow() {
  const theme = useTheme();
  const { t } = useI18n();
  const router = useRouter();
  const { data } = useFriends();
  const coReading = useCoReading();
  const now = useNow(1000);
  const list = (data ?? [])
    .filter((reader) => reader.is_online)
    .sort((a, b) => Number(readerIsReading(b, now)) - Number(readerIsReading(a, now)))
    .slice(0, 3);
  if (list.length === 0) return null;

  return (
    <View style={{ marginTop: theme.spacing.xl }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 2 }}>
        <Text variant="micro" color="textSubtle" style={{ letterSpacing: 0.8 }}>
          {t('readers.friendsNow').toUpperCase()}
        </Text>
        <Pressable onPress={() => router.push('/readers')} hitSlop={8} accessibilityRole="button">
          <Text variant="label" color="primary">
            {t('readers.seeAll')}
          </Text>
        </Pressable>
      </View>
      {list.map((reader) => (
        <ReaderRow
          key={reader.user_id}
          reader={reader}
          now={now}
          action={
            readerIsReading(reader, now) ? (
              <PillButton label={t('readers.join')} tone="soft" disabled={coReading.busy} onPress={() => void coReading.joinFriend(reader.user_id)} />
            ) : undefined
          }
          onPress={() => router.push('/readers')}
        />
      ))}
    </View>
  );
}

/** Nothing being read: a small stack of covers and one clear way to pick a book. */
function EmptyReading({ onPick }: { onPick: () => void }) {
  const theme = useTheme();
  const { t } = useI18n();
  const { pagePadding } = useLayout();
  const card = { width: 76, height: 114, position: 'absolute' as const, borderRadius: theme.radius.sm };

  return (
    <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: pagePadding + 8, paddingBottom: 60, gap: theme.spacing.sm }}>
      <View style={{ width: 150, height: 140, marginBottom: theme.spacing.md }}>
        <View style={[card, { left: 4, top: 18, backgroundColor: '#4A4F57', transform: [{ rotate: '-9deg' }] }]} />
        <View style={[card, { right: 4, top: 18, backgroundColor: '#7A2635', transform: [{ rotate: '9deg' }] }]} />
        <View style={[card, { left: 37, top: 0, backgroundColor: '#1F5C4A' }]} />
      </View>
      <Text variant="heading" style={{ textAlign: 'center' }}>
        {t('reading.empty')}
      </Text>
      <Text variant="body" color="textMuted" style={{ textAlign: 'center' }}>
        {t('reading.emptyBodyPick')}
      </Text>
      <Button title={t('reading.pickBook')} onPress={onPick} style={{ marginTop: theme.spacing.md, alignSelf: 'stretch' }} />
    </View>
  );
}

/** The copy's own page count, if known. */
function effectiveTotal(entry: LibraryEntry): number | null {
  return entry.page_count;
}

/** Progress as a 0-100 whole number, page-based when a total is known, else the legacy percent field. */
function effectivePercent(entry: LibraryEntry): number | null {
  const total = effectiveTotal(entry);
  if (total && entry.current_page) return Math.round((entry.current_page / total) * 100);
  return entry.progress_percent;
}

/** The reading streak in days. Hidden until there is one. */
function StreakPill() {
  const theme = useTheme();
  const { t } = useI18n();
  const streak = minutesStreak(useMinutesLog());
  if (streak <= 0) return null;
  return (
    <View style={[styles.streak, { backgroundColor: theme.colors.accentSoft, borderRadius: theme.radius.pill, paddingVertical: 6, paddingHorizontal: 11 }]}>
      <Ionicons name="flame" size={16} color={theme.colors.accent} />
      <Text variant="label" style={{ color: theme.colors.accentOnSoft, fontWeight: '700' }}>
        {t('reading.streakDays', { count: streak })}
      </Text>
    </View>
  );
}

/** "Oʻqilmoqda 2" with an underline, and the streak on the right. */
function ReadingTabRow({ count }: { count: number }) {
  const theme = useTheme();
  const { t } = useI18n();
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', borderBottomWidth: 1, borderBottomColor: theme.colors.border }}>
      <View style={{ paddingVertical: theme.spacing.sm }}>
        <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 6 }}>
          <Text variant="bodyStrong">{t('status.reading')}</Text>
          <Text variant="caption" color="textMuted">
            {count}
          </Text>
        </View>
        <View style={{ position: 'absolute', left: 0, right: 0, bottom: -1, height: 3, borderRadius: 2, backgroundColor: theme.colors.text }} />
      </View>
      <View style={{ marginLeft: 'auto', paddingBottom: 2 }}>
        <StreakPill />
      </View>
    </View>
  );
}

const COVER_GAP = 12;

/**
 * The books being read as big covers you swipe through: the one in the middle
 * is the active book, its title, progress and buttons are shown underneath, the
 * neighbours are smaller and dimmed.
 */
function ReadingCarousel({ entries, onUpdate }: { entries: LibraryEntry[]; onUpdate: (entry: LibraryEntry) => void }) {
  const theme = useTheme();
  const { t } = useI18n();
  const router = useRouter();
  const { pagePadding } = useLayout();
  const scrollRef = useRef<ScrollView>(null);
  const [width, setWidth] = useState(0);
  const [active, setActive] = useState(0);

  const coverWidth = Math.round(Math.min(190, Math.max(120, width * 0.5)));
  const step = coverWidth + COVER_GAP;
  const side = Math.max(0, (width - coverWidth) / 2);
  const index = Math.min(active, entries.length - 1);
  const entry = entries[index];
  const percent = effectivePercent(entry);
  const clamped = percent == null ? null : Math.max(0, Math.min(100, percent));
  const total = effectiveTotal(entry);

  // A book finished or removed while the row is on a later one.
  useEffect(() => {
    if (active > entries.length - 1) setActive(Math.max(0, entries.length - 1));
  }, [active, entries.length]);

  return (
    <View>
      {/* The covers run to the screen edges, so the row measures itself without the page padding. */}
      <View style={{ marginHorizontal: -pagePadding }} onLayout={(event) => setWidth(event.nativeEvent.layout.width)}>
        {width > 0 ? (
          <ScrollView
            ref={scrollRef}
            horizontal
            showsHorizontalScrollIndicator={false}
            snapToInterval={step}
            decelerationRate="fast"
            scrollEventThrottle={16}
            onScroll={(event) => {
              const next = Math.max(0, Math.min(entries.length - 1, Math.round(event.nativeEvent.contentOffset.x / step)));
              if (next !== active) setActive(next);
            }}
            contentContainerStyle={{ paddingHorizontal: side, paddingVertical: theme.spacing.md, gap: COVER_GAP, alignItems: 'center' }}
          >
            {entries.map((book, i) => {
              const isActive = i === index;
              return (
                <Pressable
                  key={book.id}
                  onPress={() => (isActive ? router.push(`/book/${book.id}`) : scrollRef.current?.scrollTo({ x: i * step, animated: true }))}
                  accessibilityRole="button"
                  accessibilityLabel={book.title}
                  style={[
                    { width: coverWidth, borderRadius: theme.radius.lg, ...theme.shadow.raised, shadowOpacity: isActive ? 0.35 : 0.15, shadowRadius: 16 },
                    { transform: [{ scale: isActive ? 1 : 0.84 }], opacity: isActive ? 1 : 0.7 },
                  ]}
                >
                  <BookCover uri={book.cover_url} title={book.title} authors={book.authors} width={coverWidth} radius={theme.radius.lg} />
                </Pressable>
              );
            })}
          </ScrollView>
        ) : (
          <View style={{ height: 120 }} />
        )}
      </View>

      <View style={{ alignItems: 'center', marginTop: theme.spacing.xs }}>
        <Text variant="heading" numberOfLines={2} style={{ textAlign: 'center' }}>
          {entry.title}
        </Text>
        {entry.authors.length > 0 ? (
          <Text variant="body" color="textMuted" numberOfLines={1} style={{ textAlign: 'center', marginTop: 2 }}>
            {formatAuthors(entry.authors)}
          </Text>
        ) : null}
      </View>

      {clamped != null ? (
        <View style={{ marginTop: theme.spacing.md }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: theme.spacing.sm }} accessibilityRole="progressbar" accessibilityValue={{ min: 0, max: 100, now: clamped }}>
            <View style={{ flex: 1, height: 8, borderRadius: 4, backgroundColor: theme.colors.surfaceSunken, overflow: 'hidden' }}>
              <View style={{ height: '100%', width: `${clamped}%`, borderRadius: 4, backgroundColor: theme.colors.primary }} />
            </View>
            <Text variant="label" style={{ fontWeight: '700' }}>{`${clamped}%`}</Text>
          </View>
          {total && entry.current_page ? (
            <Text variant="caption" color="textMuted" style={{ textAlign: 'right', marginTop: 4 }}>
              {`${entry.current_page} / ${total}`}
            </Text>
          ) : null}
        </View>
      ) : (
        <Text variant="caption" color="textMuted" style={{ textAlign: 'center', marginTop: theme.spacing.md }}>
          {t('book.progressEmpty')}
        </Text>
      )}

      <View style={{ flexDirection: 'row', gap: theme.spacing.sm + 2, marginTop: theme.spacing.lg }}>
        <ReadButton entry={entry} />
        <PillAction icon="create-outline" label={t('reading.actionUpdate')} accessibilityLabel={t('reading.updateProgress')} onPress={() => onUpdate(entry)} />
      </View>
    </View>
  );
}

/** One of the two wide pill buttons under the active book. */
function PillAction({ icon, label, accessibilityLabel, onPress }: { icon: keyof typeof Ionicons.glyphMap; label: string; accessibilityLabel?: string; onPress: () => void }) {
  const theme = useTheme();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? label}
      style={({ pressed }) => [
        {
          flex: 1,
          minWidth: 0,
          height: 54,
          borderRadius: theme.radius.pill,
          backgroundColor: theme.colors.primary,
          borderBottomWidth: 4,
          borderBottomColor: theme.colors.primaryHover,
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: 'center',
          gap: 8,
        },
        pressed && { opacity: 0.85 },
      ]}
    >
      <Ionicons name={icon} size={20} color={theme.colors.textInverted} />
      <Text variant="bodyStrong" numberOfLines={1} style={{ color: theme.colors.textInverted }}>
        {label}
      </Text>
    </Pressable>
  );
}

/** "Mutolaa" asks how long to read, then opens the timer. While a session runs it shows the time left and returns to it. */
function ReadButton({ entry }: { entry: LibraryEntry }) {
  const { t } = useI18n();
  const router = useRouter();
  const session = useReadingSession();
  const now = useNow(1000);
  const [open, setOpen] = useState(false);
  const left = session ? remainingSeconds(session, now) : 0;
  const time = `${String(Math.floor(left / 60)).padStart(2, '0')}:${String(left % 60).padStart(2, '0')}`;

  return (
    <>
      <PillAction
        icon="timer-outline"
        label={session ? `${t('reading.actionRead')} · ${left > 0 ? time : '✓'}` : t('reading.actionRead')}
        accessibilityLabel={session ? t('reading.timer.banner', { time }) : t('reading.timer.start')}
        onPress={() => (session ? router.push('/reading/timer') : setOpen(true))}
      />
      <ReadTimeSheet visible={open} onClose={() => setOpen(false)} entryId={entry.id} />
    </>
  );
}

/** Pick 30 minutes or any other length, then the timer opens ready to start. */
function ReadTimeSheet({ visible, onClose, entryId }: { visible: boolean; onClose: () => void; entryId: string }) {
  const theme = useTheme();
  const { t } = useI18n();
  const router = useRouter();
  const [custom, setCustom] = useState(false);
  const [text, setText] = useState('45');

  useEffect(() => {
    if (!visible) {
      setCustom(false);
      setText('45');
    }
  }, [visible]);

  const value = Number(text);
  const valid = Number.isFinite(value) && value >= 1;

  function start(minutes?: number) {
    onClose();
    router.push({ pathname: '/reading/timer', params: minutes ? { entryId, minutes: String(Math.min(600, Math.round(minutes))) } : { entryId } });
  }

  return (
    <Sheet visible={visible} onClose={onClose} title={t('reading.timer.sheetTitle')}>
      <View style={{ gap: theme.spacing.sm }}>
        <Button title={t('reading.timer.thirtyMin')} block onPress={() => start()} />
        {custom ? (
          <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: theme.spacing.sm }}>
            <TextField
              containerStyle={{ flex: 1 }}
              label={t('reading.timer.minutesField')}
              value={text}
              onChangeText={(next) => setText(next.replace(/[^0-9]/g, ''))}
              keyboardType="number-pad"
              inputMode="numeric"
              maxLength={3}
              returnKeyType="done"
              onSubmitEditing={() => valid && start(value)}
              autoFocus
            />
            <Button title={t('reading.timer.begin')} disabled={!valid} onPress={() => start(value)} />
          </View>
        ) : (
          <Button title={t('reading.timer.otherTime')} variant="secondary" block onPress={() => setCustom(true)} />
        )}
      </View>
    </Sheet>
  );
}

/** A soft tinted card with a link strip along the bottom (daily goal, yearly goal). */
function SoftCard({
  tone,
  strip,
  onStrip,
  children,
}: {
  tone: 'primary' | 'gold';
  strip: string;
  onStrip: () => void;
  children: React.ReactNode;
}) {
  const theme = useTheme();
  const dark = theme.scheme === 'dark';
  const background = tone === 'primary' ? theme.colors.primarySoft : theme.colors.accentSoft;
  const ink = tone === 'primary' ? theme.colors.primaryOnSoft : theme.colors.accentOnSoft;
  return (
    <View style={{ backgroundColor: background, borderRadius: theme.radius.xl, overflow: 'hidden' }}>
      <View style={{ padding: theme.spacing.lg, flexDirection: 'row', alignItems: 'center', gap: theme.spacing.md }}>{children}</View>
      <Pressable
        onPress={onStrip}
        accessibilityRole="button"
        accessibilityLabel={strip}
        style={({ pressed }) => [
          { backgroundColor: dark ? 'rgba(255,255,255,0.05)' : 'rgba(0,0,0,0.05)', paddingVertical: theme.spacing.md - 2, paddingHorizontal: theme.spacing.lg, flexDirection: 'row', justifyContent: 'flex-end', alignItems: 'center', gap: 4 },
          pressed && { opacity: 0.7 },
        ]}
      >
        <Text variant="label" style={{ color: ink, fontWeight: '700' }}>
          {strip}
        </Text>
        <Ionicons name="chevron-forward" size={16} color={ink} />
      </Pressable>
    </View>
  );
}

/** Today's minutes against the daily goal as a ring. The link strip changes the goal. */
function DailyGoalCard() {
  const theme = useTheme();
  const { t } = useI18n();
  const log = useMinutesLog();
  const goal = useDailyGoal();
  const done = minutesToday(log);
  const [editing, setEditing] = useState(false);
  const ink = theme.colors.primaryOnSoft;

  return (
    <>
      <SoftCard tone="primary" strip={t('reading.dailyGoal.settings')} onStrip={() => setEditing(true)}>
        <View style={{ flex: 1, gap: 4 }}>
          <Text variant="heading" style={{ color: ink }}>
            {t('reading.dailyGoal.title')}
          </Text>
          <Text variant="body" style={{ color: ink, opacity: 0.85 }}>
            {done >= goal ? t('reading.dailyGoal.done') : t('reading.dailyGoal.left', { count: goal - done })}
          </Text>
        </View>
        <ProgressRing size={64} progress={done / goal} color={theme.colors.primary} trackColor={`${theme.colors.primary}33`} thickness={8} segments={32}>
          <Text style={{ fontSize: 20, lineHeight: 22, fontWeight: '800', color: ink }}>{Math.min(done, 999)}</Text>
          <Text style={{ fontSize: 9, lineHeight: 11, fontWeight: '600', color: ink, opacity: 0.7 }}>{`/${goal}`}</Text>
        </ProgressRing>
      </SoftCard>
      <GoalSheet visible={editing} onClose={() => setEditing(false)} goal={goal} />
    </>
  );
}

/** Books finished this year against the yearly goal. The strip opens the page with every slot. */
function YearGoalCard({ done }: { done: number }) {
  const theme = useTheme();
  const { t } = useI18n();
  const router = useRouter();
  const year = new Date().getFullYear();
  const goal = useYearlyGoal(year);
  const [editing, setEditing] = useState(false);
  const ink = theme.colors.accentOnSoft;
  const dark = theme.scheme === 'dark';
  const spines = [
    { height: 30, color: theme.colors.primary },
    { height: 40, color: theme.colors.info },
    { height: 34, color: theme.colors.danger },
    { height: 46, color: theme.colors.accent },
  ];

  return (
    <>
      <SoftCard
        tone="gold"
        strip={goal == null ? t('reading.yearGoal.setAction') : t('reading.yearGoal.view')}
        onStrip={() => (goal == null ? setEditing(true) : router.push('/reading/yearly-goal'))}
      >
        <View style={{ flex: 1, gap: 4 }}>
          <Text variant="heading" style={{ color: ink }}>
            {t('reading.yearGoal.title', { year })}
          </Text>
          {goal == null ? (
            <Text variant="body" style={{ color: ink, opacity: 0.85 }}>
              {t('reading.yearGoal.setPrompt')}
            </Text>
          ) : (
            <>
              <Text variant="body" style={{ color: ink, opacity: 0.9 }}>
                {t('reading.yearGoal.progress', { done, goal })}
              </Text>
              <View style={{ height: 12, borderRadius: 6, backgroundColor: dark ? 'rgba(255,255,255,0.1)' : 'rgba(255,255,255,0.7)', overflow: 'hidden', marginTop: 4 }}>
                <View style={{ height: '100%', width: `${Math.min(100, (done / goal) * 100)}%`, borderRadius: 6, backgroundColor: theme.colors.accent }} />
              </View>
            </>
          )}
        </View>
        <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: 6 }}>
          {spines.map((spine, index) => (
            <View key={index} style={{ width: 12, height: spine.height, borderRadius: 2, backgroundColor: spine.color }} />
          ))}
        </View>
      </SoftCard>
      <YearGoalSheet visible={editing} onClose={() => setEditing(false)} year={year} goal={goal} />
    </>
  );
}

/** The latest finished books as a row of covers, each with a round tick. */
function FinishedShelf({ entries }: { entries: LibraryEntry[] }) {
  const theme = useTheme();
  const { t } = useI18n();
  const router = useRouter();
  const { pagePadding } = useLayout();
  if (entries.length === 0) return null;

  return (
    <View>
      <View style={{ flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', marginBottom: theme.spacing.sm }}>
        <Text variant="heading">{`${t('status.finished')} (${entries.length})`}</Text>
        <Pressable onPress={() => router.push('/reading/finished')} hitSlop={8} accessibilityRole="button">
          <Text variant="label" color="primary">
            {t('readers.seeAll')}
          </Text>
        </Pressable>
      </View>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        style={{ marginHorizontal: -pagePadding }}
        contentContainerStyle={{ paddingHorizontal: pagePadding, paddingVertical: 6, gap: theme.spacing.md }}
      >
        {entries.slice(0, 12).map((entry) => (
          <Pressable key={entry.id} onPress={() => router.push(`/book/${entry.id}`)} accessibilityRole="button" accessibilityLabel={entry.title} style={({ pressed }) => [{ width: 88 }, pressed && { opacity: 0.7 }]}>
            <View style={{ borderRadius: theme.radius.sm, ...theme.shadow.raised }}>
              <BookCover uri={entry.cover_url} title={entry.title} authors={entry.authors} width={88} radius={theme.radius.sm} />
              <View style={{ position: 'absolute', top: 6, right: 6, width: 22, height: 22, borderRadius: 11, backgroundColor: theme.colors.primary, alignItems: 'center', justifyContent: 'center' }}>
                <Ionicons name="checkmark" size={14} color={theme.colors.textInverted} />
              </View>
            </View>
            <Text variant="caption" numberOfLines={2} style={{ fontWeight: '600', marginTop: 6 }}>
              {entry.title}
            </Text>
            {entry.authors.length > 0 ? (
              <Text variant="micro" color="textSubtle" numberOfLines={1}>
                {formatAuthors(entry.authors)}
              </Text>
            ) : null}
          </Pressable>
        ))}
      </ScrollView>
    </View>
  );
}
