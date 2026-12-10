import Ionicons from '@/components/Ionicons';
import { useRouter } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, FlatList, Pressable, StyleSheet, View } from 'react-native';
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
import { confirmDialog } from '@/features/dialog/dialog';
import { celebrateFinish } from '@/features/reading/celebration';
import { scrollTopReporter } from '@/features/refresh/appRefresh';
import { useMinutesLog } from '@/features/reading/readingMinutes';
import { useDailyGoal, setDailyGoal } from '@/features/reading/readingGoal';
import { minutesStreak, minutesToday } from '@/features/reading/readingMinutesCalc';
import { remainingSeconds, useNow, useReadingSession } from '@/features/reading/readingTimer';
import { formatAuthors } from '@/lib/format';
import { useI18n } from '@/lib/i18n';
import { useLibrary, useUpdateReadingProgress, useUpdateUserBook } from '@/lib/queries/library';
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
  const [heroEntry, ...restInProgress] = inProgress;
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

        {heroEntry ? (
          <FlatList
            data={restInProgress}
            keyExtractor={(entry) => entry.id}
            renderItem={({ item }) => (
              <View style={styles.column}>
                <ReadingMiniRow entry={item} onUpdate={() => setActiveEntry(item)} />
              </View>
            )}
            onScroll={reportScrollTop}
            scrollEventThrottle={16}
            contentContainerStyle={{ paddingHorizontal: pagePadding, paddingTop: theme.spacing.sm, paddingBottom: theme.spacing['2xl'] }}
            ListHeaderComponent={
              <View style={styles.column}>
                {showYear ? (
                  <View style={{ marginBottom: theme.spacing.sm }}>
                    <YearBanner year={offerYear} />
                  </View>
                ) : null}
                <CoInviteCards />
                <GoalCard />
                <HeroReading entry={heroEntry} onUpdate={() => setActiveEntry(heroEntry)} />
                <FriendsNow />
                {restInProgress.length > 0 ? (
                  <Text variant="micro" color="textSubtle" style={{ letterSpacing: 0.8, marginTop: theme.spacing.xl, marginBottom: theme.spacing.sm }}>
                    {t('reading.alsoReading').toUpperCase()}
                  </Text>
                ) : null}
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
  glow: { position: 'absolute', borderRadius: 999 },
  goal: { flexDirection: 'row', alignItems: 'center', borderWidth: 1, marginTop: 4 },
  streak: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 9, paddingVertical: 3 },
  iconButton: { width: 40, height: 40, borderRadius: 20, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
});

const GOAL_PRESETS = [15, 30, 45];

/** Today's reading minutes against the daily goal, and the streak. Tap to change the goal. */
function GoalCard() {
  const theme = useTheme();
  const { t } = useI18n();
  const log = useMinutesLog();
  const goal = useDailyGoal();
  const done = minutesToday(log);
  const streak = minutesStreak(log);
  const [editing, setEditing] = useState(false);

  return (
    <>
      <Pressable
        onPress={() => setEditing(true)}
        accessibilityRole="button"
        accessibilityLabel={t('reading.goal.edit')}
        style={({ pressed }) => [
          styles.goal,
          { backgroundColor: theme.colors.surfaceRaised, borderColor: theme.colors.border, borderRadius: theme.radius.lg, padding: theme.spacing.md, gap: theme.spacing.md },
          pressed && { opacity: 0.8 },
        ]}
      >
        <ProgressRing size={42} progress={done / goal} color={theme.colors.primary} trackColor={theme.colors.surfaceSunken} thickness={6} segments={36} />
        <View style={{ flex: 1, gap: 2 }}>
          <Text variant="caption" color="textMuted">
            {t('reading.timer.today')}
          </Text>
          <Text variant="bodyStrong">{t('reading.timer.minutesOf', { done: Math.min(done, 9999), goal })}</Text>
        </View>
        {streak > 0 ? (
          <View style={[styles.streak, { backgroundColor: theme.colors.accentSoft, borderRadius: theme.radius.pill }]}>
            <Ionicons name="flame" size={13} color={theme.colors.accent} />
            <Text variant="caption" style={{ color: theme.colors.accent, fontWeight: '700' }}>
              {streak}
            </Text>
          </View>
        ) : null}
        <Ionicons name="create-outline" size={17} color={theme.colors.textSubtle} />
      </Pressable>
      <GoalSheet visible={editing} onClose={() => setEditing(false)} goal={goal} />
    </>
  );
}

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

/** One of the three equal action tiles: a centred icon with its title underneath. */
function ActionTile({
  icon,
  label,
  accessibilityLabel,
  onPress,
  primary = false,
  disabled,
  busy,
}: {
  icon: 'timer-outline' | 'refresh' | 'checkmark';
  label: string;
  accessibilityLabel?: string;
  onPress: () => void;
  primary?: boolean;
  disabled?: boolean;
  busy?: boolean;
}) {
  const theme = useTheme();
  const ink = primary ? theme.colors.textInverted : theme.colors.text;
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? label}
      style={({ pressed }) => [
        {
          flexGrow: 1,
          flexShrink: 1,
          flexBasis: 0,
          minWidth: 0,
          height: 66,
          borderRadius: theme.radius.lg,
          borderWidth: 1,
          borderColor: primary ? theme.colors.primary : theme.colors.border,
          backgroundColor: primary ? theme.colors.primary : theme.colors.surfaceRaised,
          alignItems: 'center',
          justifyContent: 'center',
          gap: 4,
        },
        pressed && { opacity: 0.7 },
      ]}
    >
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, height: 26 }}>
        {busy ? <ActivityIndicator size="small" color={theme.colors.primary} /> : <Ionicons name={icon} size={22} color={ink} />}
      </View>
      <Text variant="caption" numberOfLines={1} style={{ color: primary ? ink : theme.colors.textMuted, fontWeight: '600' }}>
        {label}
      </Text>
    </Pressable>
  );
}

/** "Mutolaa ⏱ 30" starts a 30-minute session (the timer page starts it); while one runs it shows the time left and returns to it. */
function TimerButton({ entry }: { entry: LibraryEntry }) {
  const { t } = useI18n();
  const router = useRouter();
  const session = useReadingSession();
  const now = useNow(1000);
  const left = session ? remainingSeconds(session, now) : 0;
  const time = `${String(Math.floor(left / 60)).padStart(2, '0')}:${String(left % 60).padStart(2, '0')}`;
  return (
    <ActionTile
      primary
      icon="timer-outline"
      label={`${t('reading.actionRead')} · ${session ? (left > 0 ? time : '✓') : '30'}`}
      accessibilityLabel={session ? t('reading.timer.banner', { time }) : t('reading.timer.start')}
      onPress={() => router.push(session ? '/reading/timer' : { pathname: '/reading/timer', params: { entryId: entry.id } })}
    />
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

/** Marks a book finished (today, unless already dated) and celebrates. */
function useFinishBook(entry: LibraryEntry) {
  const updateProgress = useUpdateReadingProgress();
  const { t } = useI18n();

  function finishNow() {
    updateProgress.mutate(
      {
        userBookId: entry.id,
        patch: { reading_status: 'finished', date_finished: entry.date_finished ?? new Date().toISOString().slice(0, 10) },
      },
      { onSuccess: () => celebrateFinish({ id: entry.id, title: entry.title, authors: entry.authors }) }
    );
  }

  // Finishing is hard to take back (it dates the book and clears nothing else), so it asks first.
  function finish() {
    void confirmDialog({
      icon: 'checkmark-circle-outline',
      title: t('reading.finishBook'),
      message: t('reading.finishConfirm', { title: entry.title }),
      confirmLabel: t('reading.finishConfirmYes'),
      cancelLabel: t('common.cancel'),
    }).then((ok) => {
      if (ok) finishNow();
    });
  }
  return { finish, finishing: updateProgress.isPending };
}

/** The book being read right now: big cover with a soft glow, one percentage, one bar, one button. */
function HeroReading({ entry, onUpdate }: { entry: LibraryEntry; onUpdate: () => void }) {
  const theme = useTheme();
  const { isWide } = useLayout();
  const { t } = useI18n();
  const router = useRouter();
  const { finish, finishing } = useFinishBook(entry);

  const percent = useMemo(() => effectivePercent(entry), [entry]);
  const total = effectiveTotal(entry);
  const paceEstimate = useMemo(() => describePace(entry, t), [entry, t]);
  const coverWidth = isWide ? 150 : 128;
  const coverHeight = Math.round(coverWidth * 1.5);
  const clamped = percent == null ? null : Math.max(0, Math.min(100, percent));

  return (
    <View style={{ alignItems: 'center', paddingTop: theme.spacing.md }}>
      <Pressable
        onPress={() => router.push(`/book/${entry.id}`)}
        accessibilityRole="button"
        accessibilityLabel={entry.title}
        style={({ pressed }) => [{ alignItems: 'center' }, pressed && { opacity: 0.7 }]}
      >
        <View style={{ width: coverWidth + 120, height: coverHeight + 36, alignItems: 'center', justifyContent: 'center' }}>
          {/* A soft glow in the brand green: two stacked, translucent discs. */}
          <View style={[styles.glow, { width: coverHeight + 36, height: coverHeight + 36, backgroundColor: theme.colors.primary, opacity: 0.09 }]} />
          <View style={[styles.glow, { width: coverHeight - 24, height: coverHeight - 24, backgroundColor: theme.colors.primary, opacity: 0.13 }]} />
          <View style={{ borderRadius: theme.radius.md, ...theme.shadow.raised }}>
            <BookCover uri={entry.cover_url} title={entry.title} authors={entry.authors} width={coverWidth} radius={theme.radius.md} />
          </View>
        </View>

        <Text variant="title" numberOfLines={2} style={{ textAlign: 'center', marginTop: theme.spacing.sm }}>
          {entry.title}
        </Text>
        {entry.authors.length > 0 ? (
          <Text variant="body" color="textMuted" numberOfLines={1} style={{ textAlign: 'center' }}>
            {formatAuthors(entry.authors)}
          </Text>
        ) : null}
      </Pressable>

      <View style={{ width: '100%', marginTop: theme.spacing.lg }}>
        {clamped != null ? (
          <>
            <View style={{ flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between' }}>
              <Text style={{ fontSize: 36, lineHeight: 42, fontWeight: '800', letterSpacing: -0.5, color: theme.colors.primary }}>
                {clamped}%
              </Text>
              {total && entry.current_page ? (
                <Text variant="caption" color="textMuted">
                  {t('reading.pageOfTotal', { page: entry.current_page, total })}
                </Text>
              ) : null}
            </View>
            <View style={{ height: 12, borderRadius: 6, backgroundColor: theme.colors.surfaceSunken, overflow: 'hidden', marginTop: 6 }}>
              <View style={{ height: '100%', width: `${clamped}%`, borderRadius: 6, backgroundColor: theme.colors.primary }} />
            </View>
            {paceEstimate ? (
              <Text variant="caption" color="textSubtle" style={{ marginTop: 8 }}>
                {paceEstimate}
              </Text>
            ) : null}
          </>
        ) : (
          <Text variant="body" color="textMuted" style={{ textAlign: 'center' }}>
            {t('book.progressEmpty')}
          </Text>
        )}
      </View>

      <View style={{ flexDirection: 'row', gap: theme.spacing.sm, marginTop: theme.spacing.lg, width: '100%' }}>
        <TimerButton entry={entry} />
        <ActionTile icon="refresh" label={t('reading.actionUpdate')} accessibilityLabel={t('reading.updateProgress')} onPress={onUpdate} />
        <ActionTile icon="checkmark" label={t('reading.actionFinish')} accessibilityLabel={t('reading.finishBook')} onPress={finish} disabled={finishing} busy={finishing} />
      </View>
    </View>
  );
}

/** Another book in progress: small cover, title, thin bar; tap opens the book, the % opens the page editor. */
function ReadingMiniRow({ entry, onUpdate }: { entry: LibraryEntry; onUpdate: () => void }) {
  const theme = useTheme();
  const router = useRouter();
  const { t } = useI18n();
  const percent = useMemo(() => effectivePercent(entry), [entry]);
  const clamped = percent == null ? 0 : Math.max(0, Math.min(100, percent));

  return (
    <Pressable
      onPress={() => router.push(`/book/${entry.id}`)}
      accessibilityRole="button"
      style={({ pressed }) => [
        {
          flexDirection: 'row',
          alignItems: 'center',
          gap: theme.spacing.md,
          padding: theme.spacing.sm,
          marginBottom: theme.spacing.sm,
          borderRadius: theme.radius.lg,
          borderWidth: 1,
          borderColor: theme.colors.border,
          backgroundColor: theme.colors.surfaceRaised,
        },
        pressed && { opacity: 0.7 },
      ]}
    >
      <BookCover uri={entry.cover_url} title={entry.title} width={40} radius={theme.radius.sm} />
      <View style={{ flex: 1 }}>
        <Text variant="bodyStrong" numberOfLines={1}>
          {entry.title}
        </Text>
        <View style={{ height: 6, borderRadius: 3, backgroundColor: theme.colors.surfaceSunken, overflow: 'hidden', marginTop: 8 }}>
          <View style={{ height: '100%', width: `${clamped}%`, borderRadius: 3, backgroundColor: theme.colors.primary }} />
        </View>
      </View>
      <Pressable
        onPress={onUpdate}
        hitSlop={10}
        accessibilityRole="button"
        accessibilityLabel={t('reading.updateProgress')}
        style={{ paddingHorizontal: 6, paddingVertical: 8 }}
      >
        <Text variant="bodyStrong" style={{ color: theme.colors.primary }}>
          {percent == null ? '—' : `${clamped}%`}
        </Text>
      </Pressable>
    </Pressable>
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

function describePace(entry: LibraryEntry, t: ReturnType<typeof useI18n>['t']): string | null {
  const total = effectiveTotal(entry);
  if (!total || !entry.current_page) return null;

  const pagesLeft = Math.max(0, total - entry.current_page);
  return pagesLeft > 0 ? t('book.pagesLeft', { count: pagesLeft }) : null;
}

function ProgressSheet({ visible, onClose, entry }: { visible: boolean; onClose: () => void; entry: LibraryEntry | null }) {
  const theme = useTheme();
  const { t } = useI18n();
  const updateProgress = useUpdateReadingProgress();
  const updateUserBook = useUpdateUserBook();

  return (
    <Sheet visible={visible} onClose={onClose} title={t('reading.updateProgress')}>
      {entry ? (
        <ProgressSheetForm
          key={`${entry.id}-${entry.updated_at}`}
          entry={entry}
          onSave={async ({ totalPages, currentPage }) => {
            // Nothing changed (the page field was left empty and the total
            // was already known): close without a pointless save.
            if (totalPages == null && (currentPage ?? null) === (entry.current_page ?? null)) {
              onClose();
              return;
            }

            // A newly-entered total goes on the copy itself (user_books.page_count)
            // — shared with the household, unlike current_page below, which is
            // this reader's own reading_progress row.
            await Promise.all([
              updateProgress.mutateAsync({ userBookId: entry.id, patch: { current_page: currentPage, progress_percent: null } }),
              totalPages != null ? updateUserBook.mutateAsync({ id: entry.id, patch: { page_count: totalPages } }) : Promise.resolve(),
            ]);
            onClose();
          }}
          saving={updateProgress.isPending || updateUserBook.isPending}
          theme={theme}
          t={t}
        />
      ) : null}
    </Sheet>
  );
}

/**
 * Progress only — no reading-status chips. Status changes now live on the
 * row itself (the "Finish book" button). Always page-based: when the copy's
 * own page_count isn't known yet, asks for it once (reusing book.pages — no
 * new copy) alongside the current page, saving both together.
 */
function ProgressSheetForm({
  entry,
  onSave,
  saving,
  theme,
  t,
}: {
  entry: LibraryEntry;
  onSave: (input: { totalPages: number | null; currentPage: number | null }) => void;
  saving: boolean;
  theme: ReturnType<typeof useTheme>;
  t: ReturnType<typeof useI18n>['t'];
}) {
  const knownTotal = effectiveTotal(entry);
  const [totalPagesInput, setTotalPagesInput] = useState('');
  const savedPage = entry.current_page ?? 0;
  // The page being typed in — empty means "leave the saved page as it is".
  const [page, setPage] = useState('');

  const enteredTotal = knownTotal ?? (Number.isFinite(Number(totalPagesInput)) ? Number(totalPagesInput) : 0);
  const canSave = enteredTotal > 0;

  function save() {
    if (enteredTotal <= 0) return;
    const parsedPage = page.trim() === '' ? savedPage : Number(page);
    const clamped = Number.isFinite(parsedPage) ? Math.min(Math.max(parsedPage, 0), enteredTotal) : 0;
    onSave({
      totalPages: knownTotal ? null : enteredTotal,
      currentPage: clamped > 0 ? clamped : null,
    });
  }

  return (
    <View style={{ gap: theme.spacing.lg }}>
      {!knownTotal ? (
        <TextField
          label={t('book.pages')}
          value={totalPagesInput}
          onChangeText={setTotalPagesInput}
          keyboardType="number-pad"
          inputMode="numeric"
        />
      ) : null}

      {/* The saved page is shown for reference; the field below takes the
          new current page as an absolute number — not an amount to add — and
          accepts a lower page too, so a wrong entry is fixed by typing the
          right page again. */}
      <View style={{ gap: theme.spacing.xs }}>
        <Text variant="label" color="textMuted">
          {t('book.currentPage')}
        </Text>
        <Text variant="bodyStrong">{savedPage}</Text>
      </View>

      <TextField
        label={t('book.nowOnPage')}
        hint={enteredTotal > 0 ? t('book.currentPageHint', { total: enteredTotal }) : undefined}
        value={page}
        onChangeText={setPage}
        keyboardType="number-pad"
        inputMode="numeric"
        maxLength={enteredTotal > 0 ? String(enteredTotal).length : undefined}
      />

      <Button title={t('common.save')} fullWidth loading={saving} disabled={!canSave} onPress={save} />
    </View>
  );
}

