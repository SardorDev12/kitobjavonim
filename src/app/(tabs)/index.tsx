import Ionicons from '@/components/Ionicons';
import { useRouter } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, FlatList, Pressable, ScrollView, StyleSheet, View } from 'react-native';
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
import { useLibrary, useUpdateReadingProgress } from '@/lib/queries/library';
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
          <StreakPill />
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
                <HeroReading entry={heroEntry} onUpdate={() => setActiveEntry(heroEntry)} />
                <UpNext />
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
  goal: { flexDirection: 'row', alignItems: 'center', borderWidth: 1, marginTop: 4 },
  streak: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 9, paddingVertical: 3 },
  iconButton: { width: 40, height: 40, borderRadius: 20, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
});

const GOAL_PRESETS = [15, 30, 45];

/** The reading streak in days, in the header. Hidden until there is one. */
function StreakPill() {
  const theme = useTheme();
  const { t } = useI18n();
  const streak = minutesStreak(useMinutesLog());
  if (streak <= 0) return null;
  return (
    <View style={[styles.streak, { backgroundColor: theme.colors.accentSoft, borderRadius: theme.radius.pill, marginRight: 8, paddingVertical: 7, paddingHorizontal: 11 }]}>
      <Ionicons name="flame" size={15} color={theme.colors.accent} />
      <Text variant="caption" style={{ color: theme.colors.accentOnSoft, fontWeight: '700' }}>
        {t('reading.streakDays', { count: streak })}
      </Text>
    </View>
  );
}

/** Today's minutes against the daily goal as a ring beside the read button. Tap to change the goal. */
function GoalRing() {
  const theme = useTheme();
  const { t } = useI18n();
  const log = useMinutesLog();
  const goal = useDailyGoal();
  const done = minutesToday(log);
  const [editing, setEditing] = useState(false);

  return (
    <>
      <Pressable
        onPress={() => setEditing(true)}
        accessibilityRole="button"
        accessibilityLabel={`${t('reading.timer.minutesOf', { done: Math.min(done, 9999), goal })}. ${t('reading.goal.edit')}`}
        style={({ pressed }) => [
          { width: 56, height: 56, borderRadius: theme.radius.lg, backgroundColor: 'rgba(255,255,255,0.1)', alignItems: 'center', justifyContent: 'center' },
          pressed && { opacity: 0.7 },
        ]}
      >
        <ProgressRing size={46} progress={done / goal} color={theme.colors.heroAccent} trackColor="rgba(255,255,255,0.18)" thickness={5} segments={30}>
          <Text style={{ fontSize: 11, lineHeight: 13, fontWeight: '800', color: theme.colors.onHero }}>{Math.min(done, 999)}</Text>
          <Text style={{ fontSize: 8, lineHeight: 10, fontWeight: '600', color: theme.colors.onHero, opacity: 0.7 }}>/{goal}</Text>
        </ProgressRing>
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

/** The single big action of the hero card: a gold button on the deep-green card. */
function HeroButton({ label, accessibilityLabel, onPress }: { label: string; accessibilityLabel?: string; onPress: () => void }) {
  const theme = useTheme();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? label}
      style={({ pressed }) => [
        {
          flex: 1,
          height: 56,
          borderRadius: theme.radius.lg,
          backgroundColor: theme.colors.heroAccent,
          ...theme.shadow.raised,
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: 'center',
          gap: 8,
        },
        pressed && { opacity: 0.85 },
      ]}
    >
      <Ionicons name="timer-outline" size={22} color={theme.colors.onHeroAccent} />
      <Text variant="bodyStrong" numberOfLines={1} style={{ color: theme.colors.onHeroAccent }}>
        {label}
      </Text>
    </Pressable>
  );
}

/** A quiet secondary action under the hero card (update the page, finish the book). */
function QuietAction({
  icon,
  label,
  accessibilityLabel,
  onPress,
  disabled,
  busy,
}: {
  icon: 'refresh' | 'checkmark';
  label: string;
  accessibilityLabel?: string;
  onPress: () => void;
  disabled?: boolean;
  busy?: boolean;
}) {
  const theme = useTheme();
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? label}
      hitSlop={8}
      style={({ pressed }) => [{ flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 44, paddingHorizontal: 8 }, pressed && { opacity: 0.6 }]}
    >
      {busy ? <ActivityIndicator size="small" color={theme.colors.primary} /> : <Ionicons name={icon} size={18} color={theme.colors.primary} />}
      <Text variant="label" style={{ color: theme.colors.primary, fontWeight: '700' }}>
        {label}
      </Text>
    </Pressable>
  );
}

/** "Mutolaa · 30" starts a 30-minute session (the timer page starts it); while one runs it shows the time left and returns to it. */
function TimerButton({ entry }: { entry: LibraryEntry }) {
  const { t } = useI18n();
  const router = useRouter();
  const session = useReadingSession();
  const now = useNow(1000);
  const left = session ? remainingSeconds(session, now) : 0;
  const time = `${String(Math.floor(left / 60)).padStart(2, '0')}:${String(left % 60).padStart(2, '0')}`;
  return (
    <HeroButton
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

const SEGMENTS = 20;

/** The book being read right now: the cover breaks out of a deep-green card, with a big percentage, a segmented bar and one gold button. */
function HeroReading({ entry, onUpdate }: { entry: LibraryEntry; onUpdate: () => void }) {
  const theme = useTheme();
  const { t } = useI18n();
  const router = useRouter();
  const { finish, finishing } = useFinishBook(entry);

  const percent = useMemo(() => effectivePercent(entry), [entry]);
  const total = effectiveTotal(entry);
  const paceEstimate = useMemo(() => describePace(entry, t), [entry, t]);
  const clamped = percent == null ? null : Math.max(0, Math.min(100, percent));
  const milestone = clamped == null ? null : clamped >= 75 && clamped < 100 ? '75' : clamped >= 50 && clamped < 75 ? '50' : clamped >= 25 && clamped < 50 ? '25' : null;
  const filled = clamped == null ? 0 : Math.round((clamped / 100) * SEGMENTS);
  const coverWidth = 104;
  const onHero = theme.colors.onHero;

  return (
    <View style={{ paddingTop: coverWidth * 0.3 + theme.spacing.md }}>
      <View style={{ backgroundColor: theme.colors.hero, borderRadius: theme.radius.xl + 6, padding: theme.spacing.lg, ...theme.shadow.card }}>
        {/* A soft gold glow in the corner. */}
        <View pointerEvents="none" style={{ ...StyleSheet.absoluteFill as object, borderRadius: theme.radius.xl + 6, overflow: 'hidden' }}>
          <View style={{ position: 'absolute', right: -70, top: -80, width: 220, height: 220, borderRadius: 110, backgroundColor: theme.colors.heroAccent, opacity: 0.12 }} />
          <View style={{ position: 'absolute', right: -30, top: -40, width: 140, height: 140, borderRadius: 70, backgroundColor: theme.colors.heroAccent, opacity: 0.1 }} />
        </View>

        <Pressable
          onPress={() => router.push(`/book/${entry.id}`)}
          accessibilityRole="button"
          accessibilityLabel={entry.title}
          style={({ pressed }) => [{ flexDirection: 'row', gap: theme.spacing.lg, minHeight: coverWidth * 1.5 * 0.7 }, pressed && { opacity: 0.85 }]}
        >
          <View style={{ width: coverWidth }}>
            <View style={{ position: 'absolute', left: 0, top: -(coverWidth * 0.3 + theme.spacing.lg), borderRadius: theme.radius.md, transform: [{ rotate: '-3deg' }], ...theme.shadow.raised, shadowOpacity: 0.45, shadowRadius: 18 }}>
              <BookCover uri={entry.cover_url} title={entry.title} authors={entry.authors} width={coverWidth} radius={theme.radius.md} />
            </View>
          </View>
          <View style={{ flex: 1, minWidth: 0 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 7 }}>
              <View style={{ width: 7, height: 7, borderRadius: 4, backgroundColor: theme.colors.heroAccent }} />
              <Text variant="micro" style={{ color: theme.colors.heroAccent, letterSpacing: 1.1, fontWeight: '700' }}>
                {t('reading.nowReading').toUpperCase()}
              </Text>
            </View>
            <Text variant="heading" numberOfLines={3} style={{ color: onHero, marginTop: 4 }}>
              {entry.title}
            </Text>
            {entry.authors.length > 0 ? (
              <Text variant="caption" numberOfLines={1} style={{ color: onHero, opacity: 0.75, marginTop: 2 }}>
                {formatAuthors(entry.authors)}
              </Text>
            ) : null}
            {milestone ? (
              <View style={{ alignSelf: 'flex-start', marginTop: 'auto', paddingTop: theme.spacing.sm }}>
                <View style={{ borderWidth: 1, borderColor: theme.colors.heroAccent, borderRadius: theme.radius.pill, paddingHorizontal: 10, paddingVertical: 3, backgroundColor: 'rgba(235,203,127,0.16)' }}>
                  <Text variant="caption" style={{ color: theme.colors.heroAccent, fontWeight: '700' }}>
                    {t(`reading.milestone.${milestone}` as 'reading.milestone.50')}
                  </Text>
                </View>
              </View>
            ) : null}
          </View>
        </Pressable>

        {clamped != null ? (
          <View style={{ marginTop: theme.spacing.lg }}>
            <View style={{ flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between' }}>
              <Text style={{ fontSize: 64, lineHeight: 64, fontWeight: '800', letterSpacing: -2, color: onHero }}>
                {clamped}
                <Text style={{ fontSize: 26, fontWeight: '700', letterSpacing: 0, opacity: 0.65, color: onHero }}>%</Text>
              </Text>
              {total && entry.current_page ? (
                <View style={{ alignItems: 'flex-end', paddingBottom: 6 }}>
                  <Text style={{ fontSize: 18, lineHeight: 22, fontWeight: '800', color: onHero }}>{`${entry.current_page} / ${total}`}</Text>
                  <Text variant="caption" style={{ color: onHero, opacity: 0.75 }}>
                    {t('reading.pagesRead')}
                  </Text>
                </View>
              ) : null}
            </View>
            <View style={{ flexDirection: 'row', gap: 3, marginTop: theme.spacing.md }} accessibilityRole="progressbar" accessibilityValue={{ min: 0, max: 100, now: clamped }}>
              {Array.from({ length: SEGMENTS }, (_, index) => (
                <View key={index} style={{ flex: 1, height: 10, borderRadius: 3, backgroundColor: index < filled ? theme.colors.heroAccent : 'rgba(255,255,255,0.16)' }} />
              ))}
            </View>
          </View>
        ) : (
          <Text variant="caption" style={{ color: onHero, opacity: 0.75, marginTop: theme.spacing.lg }}>
            {t('book.progressEmpty')}
          </Text>
        )}

        {paceEstimate ? (
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: theme.spacing.md, padding: theme.spacing.md - 2, borderRadius: theme.radius.md + 2, backgroundColor: 'rgba(255,255,255,0.09)' }}>
            <Ionicons name="trending-up" size={20} color={theme.colors.heroAccent} />
            <Text variant="caption" style={{ color: onHero, flex: 1 }}>
              {paceEstimate}
            </Text>
          </View>
        ) : null}

        <View style={{ flexDirection: 'row', gap: 10, marginTop: theme.spacing.lg }}>
          <TimerButton entry={entry} />
          <GoalRing />
        </View>

        <View style={{ flexDirection: 'row', gap: 8, marginTop: 10 }}>
          <HeroSecondary icon="refresh" label={t('reading.actionUpdate')} accessibilityLabel={t('reading.updateProgress')} onPress={onUpdate} />
          <HeroSecondary icon="checkmark" label={t('reading.actionFinish')} accessibilityLabel={t('reading.finishBook')} onPress={finish} disabled={finishing} busy={finishing} />
        </View>
      </View>
    </View>
  );
}

/** A quiet translucent button inside the hero card (update the page, finish the book). */
function HeroSecondary({
  icon,
  label,
  accessibilityLabel,
  onPress,
  disabled,
  busy,
}: {
  icon: 'refresh' | 'checkmark';
  label: string;
  accessibilityLabel?: string;
  onPress: () => void;
  disabled?: boolean;
  busy?: boolean;
}) {
  const theme = useTheme();
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? label}
      style={({ pressed }) => [
        { flex: 1, minHeight: 44, borderRadius: theme.radius.md + 2, backgroundColor: 'rgba(255,255,255,0.1)', flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6 },
        pressed && { opacity: 0.6 },
      ]}
    >
      {busy ? <ActivityIndicator size="small" color={theme.colors.onHero} /> : <Ionicons name={icon} size={18} color={theme.colors.onHero} />}
      <Text variant="label" style={{ color: theme.colors.onHero, fontWeight: '700' }}>
        {label}
      </Text>
    </Pressable>
  );
}

/** Books on the "want to read" shelf, as a row of covers right under the hero. */
function UpNext() {
  const theme = useTheme();
  const { t } = useI18n();
  const router = useRouter();
  const { data: library } = useLibrary();
  const books = useMemo(() => (library ?? []).filter((entry) => entry.reading_status === 'want_to_read').slice(0, 8), [library]);
  if (books.length === 0) return null;

  return (
    <View style={{ marginTop: theme.spacing.xl }}>
      <View style={{ flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', marginBottom: theme.spacing.sm }}>
        <Text variant="heading">{t('reading.upNext')}</Text>
        <Pressable onPress={() => goToTab('library')} hitSlop={8} accessibilityRole="button">
          <Text variant="label" color="primary">
            {t('readers.seeAll')}
          </Text>
        </Pressable>
      </View>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: theme.spacing.md, paddingBottom: 6 }}>
        {books.map((entry) => (
          <Pressable key={entry.id} onPress={() => router.push(`/book/${entry.id}`)} accessibilityRole="button" accessibilityLabel={entry.title} style={({ pressed }) => [{ width: 92 }, pressed && { opacity: 0.7 }]}>
            <View style={{ borderRadius: theme.radius.sm, ...theme.shadow.raised }}>
              <BookCover uri={entry.cover_url} title={entry.title} authors={entry.authors} width={92} radius={theme.radius.sm} />
            </View>
            <Text variant="caption" numberOfLines={2} style={{ fontWeight: '600', marginTop: 6 }}>
              {entry.title}
            </Text>
          </Pressable>
        ))}
      </ScrollView>
    </View>
  );
}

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

/** "At your pace: about N days left" from pages per day since the book was started; falls back to pages left. */
function describePace(entry: LibraryEntry, t: ReturnType<typeof useI18n>['t']): string | null {
  const total = effectiveTotal(entry);
  if (!total || !entry.current_page) return null;

  const pagesLeft = Math.max(0, total - entry.current_page);
  if (pagesLeft === 0) return null;

  const started = entry.date_started ? new Date(entry.date_started).getTime() : NaN;
  const days = Number.isFinite(started) ? Math.floor((Date.now() - started) / 86_400_000) + 1 : 0;
  if (days >= 2) {
    const perDay = entry.current_page / days;
    return t('reading.paceDays', { days: Math.max(1, Math.ceil(pagesLeft / perDay)) });
  }
  return t('book.pagesLeft', { count: pagesLeft });
}
