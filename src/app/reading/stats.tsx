import Ionicons from '@/components/Ionicons';
import { useRouter } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { Pressable, ScrollView, Share, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { BookCover } from '@/components/BookCover';
import { DonutRing } from '@/components/DonutRing';
import { BackHeader, Card, LoadingState, Rating, Sheet, Text } from '@/components/ui';
import { formatAuthors, formatDate, formatMonthShort, formatMonthYear, formatWeekRange, formatWeekdayNarrow } from '@/lib/format';
import { useMinutesLog } from '@/features/reading/readingMinutes';
import { useDailyGoal } from '@/features/reading/readingGoal';
import { dayKey, minutesInRange, splitMinutes } from '@/features/reading/readingMinutesCalc';
import { YearBanner } from '@/components/YearBanner';
import { reviewYearToOffer } from '@/lib/yearInReview';
import { useI18n } from '@/lib/i18n';
import { useLibraryCategoryCounts } from '@/lib/queries/categories';
import { useLibrary } from '@/lib/queries/library';
import { useReadingActivity, useReadingPagesLog } from '@/lib/queries/readingActivity';
import { useCategoryOptions } from '@/lib/queries/reference';
import {
  computePeriodStats,
  computeReadingStats,
  computeStreak,
  percentChange,
  shiftPeriod,
  type BookCard,
  type PeriodType,
} from '@/lib/readingStats';
import { shadow, useLayout, useTheme } from '@/theme';
import type { LibraryEntry } from '@/types/database';

const PERIODS: PeriodType[] = ['week', 'month', 'year', 'all'];

const CHART_HEIGHT = 128;
/** Books per page in the "books read" list. */
const BOOKS_PER_PAGE = 10;

/** 5240 -> "5 240": a thin grouping that reads the same in uz, ru and en. */
function formatCount(value: number): string {
  return String(Math.round(value)).replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
}

/** 1250 -> "1.3k": keeps the value above a narrow bar short enough to fit. */
function formatCompact(value: number): string {
  return value >= 1000 ? `${(value / 1000).toFixed(value >= 10000 ? 0 : 1).replace(/\.0$/, '')}k` : String(value);
}

/** Page numbers to show under the list: first, last and the ones around the current page, with gaps as null. */
function pageItems(page: number, pages: number): (number | null)[] {
  const wanted = new Set([0, pages - 1, page - 1, page, page + 1]);
  const list = [...wanted].filter((n) => n >= 0 && n < pages).sort((a, b) => a - b);
  const result: (number | null)[] = [];
  list.forEach((n, i) => {
    if (i > 0 && n - list[i - 1] > 1) result.push(null);
    result.push(n);
  });
  return result;
}

/** Days between start and finish, when both are known and the book took at least a day. */
function finishDays(entry: LibraryEntry): number | null {
  if (!entry.date_started || !entry.date_finished) return null;
  const days = Math.round((new Date(entry.date_finished).getTime() - new Date(entry.date_started).getTime()) / 86_400_000);
  return days > 0 ? days : null;
}

/**
 * The reading-stats page. The period tabs (week / month / year / all) stay
 * pinned while you scroll, and everything below follows them: the headline
 * pages number with its change against the previous period, a bar chart with
 * the value above each bar, the books read in that period (10 per page) and
 * the records. The streak calendar (this month), the library split and the
 * categories are about the whole collection, so the period does not change them.
 */
export default function ReadingStatsScreen() {
  const theme = useTheme();
  const { isWide, contentWidths, pagePadding } = useLayout();
  const { t, locale } = useI18n();
  const router = useRouter();
  const insets = useSafeAreaInsets();

  const { data: library, isPending } = useLibrary();
  const stats = useMemo(() => computeReadingStats(library ?? []), [library]);

  const { data: activityDates } = useReadingActivity();
  const { data: pagesLog } = useReadingPagesLog();
  const streak = useMemo(() => computeStreak(activityDates ?? []), [activityDates]);

  const [period, setPeriod] = useState<PeriodType>('week');
  const [refDate, setRefDate] = useState(() => new Date());
  const periodStats = useMemo(
    () => computePeriodStats(library ?? [], period, refDate, pagesLog ?? []),
    [library, period, refDate, pagesLog]
  );
  const previousPages = useMemo(
    () => (period === 'all' ? 0 : computePeriodStats(library ?? [], period, shiftPeriod(period, refDate, -1), pagesLog ?? []).pagesRead),
    [library, period, refDate, pagesLog]
  );
  const pagesChange = percentChange(periodStats.pagesRead, previousPages);
  const yearStats = useMemo(() => computePeriodStats(library ?? [], 'year', new Date(), pagesLog ?? []), [library, pagesLog]);

  // The bar the reader tapped on the chart and the page of the books list; both reset when the period moves.
  const [selectedBucket, setSelectedBucket] = useState<number | null>(null);
  const [listPage, setListPage] = useState(0);
  useEffect(() => {
    setSelectedBucket(null);
    setListPage(0);
  }, [period, refDate]);

  function selectPeriod(next: PeriodType) {
    setPeriod(next);
    setRefDate(new Date());
  }

  const now = new Date();
  const hasNav = period !== 'all';
  const isAtLatestPeriod = now >= periodStats.start && now <= periodStats.end;

  const earliestYear = useMemo(() => {
    const years = (library ?? []).map((entry) => new Date(entry.date_added).getFullYear());
    return years.length ? Math.min(...years, now.getFullYear()) : now.getFullYear() - 4;
    // now is only read once per render, well within acceptable staleness for a year-picker floor.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [library]);

  const finishedBooks = useMemo(() => (library ?? []).filter((entry) => entry.reading_status === 'finished'), [library]);
  const finishedBookIds = useMemo(() => finishedBooks.map((entry) => entry.id), [finishedBooks]);
  const { data: categoryCounts } = useLibraryCategoryCounts(finishedBookIds);
  const categoryOptions = useCategoryOptions();

  const [yearPickerOpen, setYearPickerOpen] = useState(false);
  const [monthPickerOpen, setMonthPickerOpen] = useState(false);
  const [bestReadsOpen, setBestReadsOpen] = useState(false);

  // Always the current calendar year, whichever period is being browsed.
  function shareYear() {
    const year = new Date().getFullYear();
    const lines = [
      t('reading.shareHeader', { year }),
      t('reading.shareBooks', { count: stats.finished.year }),
      stats.pagesRead > 0 ? t('reading.sharePages', { count: stats.pagesRead }) : null,
      stats.avgRating != null ? t('reading.shareRating', { rating: stats.avgRating.toFixed(1) }) : null,
      stats.longestBook ? t('reading.shareLongest', { title: stats.longestBook.title, pages: stats.longestBook.pages }) : null,
      stats.shortestBook ? t('reading.shareShortest', { title: stats.shortestBook.title, pages: stats.shortestBook.pages }) : null,
      stats.fastestFinish
        ? t('reading.shareFastest', { title: stats.fastestFinish.title, count: stats.fastestFinish.days })
        : null,
      streak.current > 0 ? t('reading.shareStreak', { count: streak.current }) : null,
    ].filter((line): line is string => Boolean(line));
    void Share.share({ message: lines.join('\n') });
  }

  if (isPending) {
    return (
      <View style={{ flex: 1, backgroundColor: theme.colors.background }}>
        <BackHeader size="page" label={t('reading.tabLabel')} />
        <LoadingState />
      </View>
    );
  }

  function navLabel(): string {
    if (period === 'all') return t('reading.statsAllTime');
    if (period === 'year') return String(refDate.getFullYear());
    if (period === 'month') return formatMonthYear(refDate, locale);
    return formatWeekRange(periodStats.start, periodStats.end, locale);
  }

  function chartLabel(bucketStart: Date): string {
    if (period === 'all' || period === 'year') return period === 'all' ? String(bucketStart.getFullYear()) : formatMonthShort(bucketStart, locale);
    if (period === 'week') return formatWeekdayNarrow(bucketStart, locale);
    return String(bucketStart.getDate());
  }

  // The longer name of a bucket, shown above the chart while it is tapped.
  function bucketTitle(bucketStart: Date): string {
    if (period === 'all') return String(bucketStart.getFullYear());
    if (period === 'year') return formatMonthYear(bucketStart, locale);
    if (period === 'week') return formatDate(bucketStart, locale);
    const weekEnd = new Date(Math.min(bucketStart.getTime() + 6 * 86_400_000, periodStats.end.getTime()));
    return formatWeekRange(bucketStart, weekEnd, locale);
  }

  const values = periodStats.chart.map((bucket) => bucket.pages);
  const selected = selectedBucket != null ? periodStats.chart[selectedBucket] : undefined;
  // Pages per day / week / month / year, over the buckets that have started.
  const elapsedBuckets = Math.max(1, periodStats.chart.filter((bucket) => bucket.bucketStart <= now).length);
  const averagePages = Math.round(periodStats.pagesRead / elapsedBuckets);
  const averageLabel = t(
    period === 'week' ? 'reading.statsPerDay' : period === 'month' ? 'reading.statsPerWeek' : period === 'year' ? 'reading.statsPerMonth' : 'reading.statsPerYear'
  );

  // Time read in timed sessions during the browsed period (kept on this device).
  const minutesLog = useMinutesLog();
  const periodMinutes = minutesInRange(minutesLog, periodStats.start, periodStats.end);
  const timeParts = splitMinutes(periodMinutes);
  const timeText =
    timeParts.hours > 0
      ? t('reading.timer.hoursMinutes', { hours: timeParts.hours, minutes: timeParts.minutes })
      : t('reading.timer.minutesShort', { count: timeParts.minutes });

  const compareLine = (() => {
    if (period === 'all') return t('reading.statsAllTimeNote');
    if (previousPages <= 0) return null;
    const diff = Math.abs(periodStats.pagesRead - previousPages);
    return t(periodStats.pagesRead >= previousPages ? 'reading.statsMoreThanBefore' : 'reading.statsLessThanBefore', { prev: formatCount(previousPages), diff: formatCount(diff) });
  })();

  const categoryEntries = categoryOptions
    .map((option) => ({ ...option, count: categoryCounts?.[option.value] ?? 0 }))
    .filter((option) => option.count > 0)
    .sort((a, b) => b.count - a.count);
  const maxCategoryCount = Math.max(1, ...categoryEntries.map((c) => c.count));

  // Records among the books finished in this period.
  const fastest = periodStats.finishedBooks.reduce<{ entry: LibraryEntry; days: number } | null>((best, entry) => {
    const days = finishDays(entry);
    return days != null && (!best || days < best.days) ? { entry, days } : best;
  }, null);
  const records: { key: string; label: string; book: { id: string; title: string; coverUrl: string | null; authors: string[] } }[] = [];
  if (periodStats.longestBook) records.push({ key: 'longest', label: `${t('reading.statsLongestBookTitle')} · ${t('reading.statsPagesCount', { count: periodStats.longestBook.pages })}`, book: periodStats.longestBook });
  if (fastest) records.push({ key: 'fastest', label: `${t('reading.statsFastestTitle')} · ${t('reading.statsDaysShort', { count: fastest.days })}`, book: { id: fastest.entry.id, title: fastest.entry.title, coverUrl: fastest.entry.cover_url, authors: fastest.entry.authors } });
  if (periodStats.shortestBook && periodStats.shortestBook.id !== periodStats.longestBook?.id) records.push({ key: 'shortest', label: `${t('reading.statsShortestBookTitle')} · ${t('reading.statsPagesCount', { count: periodStats.shortestBook.pages })}`, book: periodStats.shortestBook });

  const offerYear = reviewYearToOffer(library ?? []);
  const hasRatings = periodStats.finishedBooks.some((entry) => entry.rating != null);

  const heroBlock = (
    <HeroStats
      label={selected ? bucketTitle(selected.bucketStart) : t('reading.statsPagesTile')}
      value={selected ? selected.pages : periodStats.pagesRead}
      change={selected ? null : period === 'all' ? null : pagesChange}
      compareLine={selected ? null : compareLine}
      buckets={periodStats.chart}
      values={values}
      selected={selectedBucket}
      onSelect={(index) => setSelectedBucket((current) => (current === index ? null : index))}
      labelFor={chartLabel}
      titleFor={bucketTitle}
      emptyLabel={t('reading.statsChartEmpty')}
      unit={t('reading.statsPagesUnit')}
      tiles={[
        { value: timeText, label: t('reading.statsReadingTime') },
        { value: formatCount(periodStats.booksFinished), label: t('reading.statsBooksTile') },
        { value: formatCount(averagePages), label: averageLabel },
      ]}
    />
  );

  const consistencyBlock = <ConsistencyCard streak={streak} />;

  const booksBlock = (
    <ReadBooksCard
      books={periodStats.finishedBooks}
      periodLabel={navLabel()}
      page={listPage}
      onPage={setListPage}
      onOpen={(id) => router.push(`/book/${id}`)}
    />
  );

  const libraryBlock = (
    <Card style={{ borderRadius: theme.radius.xl }}>
      <CardTitle title={t('reading.statsLibrary')} note={t('reading.statsLibraryTotal', { count: stats.totals.library })} />
      <LibraryDonut
        total={stats.totals.library}
        unit={t('reading.statsBooksUnit')}
        segments={[
          { key: 'finished', label: t('status.finished'), count: stats.totals.finished, color: theme.colors.accent },
          { key: 'reading', label: t('status.reading'), count: stats.totals.reading, color: theme.colors.primary },
          { key: 'want', label: t('status.want_to_read'), count: stats.totals.wantToRead, color: theme.colors.info },
        ]}
      />
    </Card>
  );

  const categoriesBlock =
    categoryEntries.length > 0 ? (
      <Card style={{ borderRadius: theme.radius.xl }}>
        <CardTitle title={t('reading.statsCategories')} note={t('reading.statsFinishedGenres')} />
        <View style={{ gap: theme.spacing.md }}>
          {categoryEntries.map((category, index) => (
            <View key={category.value} style={{ gap: 6 }}>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: theme.spacing.md }}>
                <Text variant={index === 0 ? 'label' : 'caption'} color={index === 0 ? 'text' : 'textMuted'} numberOfLines={1} style={{ flex: 1 }}>
                  {category.label}
                </Text>
                <Text variant="label" color={index === 0 ? 'text' : 'textMuted'}>
                  {category.count}
                </Text>
              </View>
              <View style={{ height: 8, borderRadius: 4, backgroundColor: theme.colors.surfaceSunken, overflow: 'hidden' }}>
                <View
                  style={{
                    height: '100%',
                    width: `${(category.count / maxCategoryCount) * 100}%`,
                    borderRadius: 4,
                    backgroundColor: theme.colors.primary,
                    opacity: index === 0 ? 1 : 0.55,
                  }}
                />
              </View>
            </View>
          ))}
        </View>
      </Card>
    ) : null;

  const recordsBlock =
    records.length > 0 ? (
      <Card style={{ borderRadius: theme.radius.xl }}>
        <CardTitle title={t('reading.statsRecords')} note={navLabel()} />
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: theme.spacing.md, paddingBottom: 4 }}>
          {records.map((record) => (
            <Pressable
              key={record.key}
              onPress={() => router.push(`/book/${record.book.id}`)}
              accessibilityRole="button"
              accessibilityLabel={`${record.label}: ${record.book.title}`}
              style={({ pressed }) => [{ width: 128 }, pressed && { opacity: 0.7 }]}
            >
              <View style={{ borderRadius: theme.radius.sm, ...shadow.raised }}>
                <BookCover uri={record.book.coverUrl} title={record.book.title} authors={record.book.authors} width={128} radius={theme.radius.sm} />
                <View style={{ position: 'absolute', left: 6, top: 6, backgroundColor: 'rgba(0,0,0,0.6)', borderRadius: theme.radius.pill, paddingHorizontal: 7, paddingVertical: 2 }}>
                  <Text style={{ color: '#FFFFFF', fontSize: 10, lineHeight: 13, fontWeight: '700' }}>{record.label}</Text>
                </View>
              </View>
              <Text variant="caption" numberOfLines={2} style={{ fontWeight: '600', marginTop: 6 }}>
                {record.book.title}
              </Text>
              {record.book.authors.length > 0 ? (
                <Text variant="micro" color="textSubtle" numberOfLines={1}>
                  {formatAuthors(record.book.authors)}
                </Text>
              ) : null}
            </Pressable>
          ))}
        </ScrollView>
      </Card>
    ) : null;

  const bestReadsBlock =
    hasRatings && period !== 'week' ? (
      <Pressable
        onPress={() => setBestReadsOpen(true)}
        accessibilityRole="button"
        style={({ pressed }) => [
          {
            flexDirection: 'row',
            alignItems: 'center',
            gap: theme.spacing.md,
            backgroundColor: theme.colors.primarySoft,
            borderRadius: theme.radius.xl,
            paddingVertical: theme.spacing.md,
            paddingHorizontal: theme.spacing.lg,
          },
          pressed && { opacity: 0.8 },
        ]}
      >
        <View style={{ width: 36, height: 36, borderRadius: theme.radius.pill, backgroundColor: theme.colors.primary, alignItems: 'center', justifyContent: 'center' }}>
          <Ionicons name="star" size={18} color={theme.colors.textInverted} />
        </View>
        <Text variant="bodyStrong" style={{ flex: 1, color: theme.colors.primaryOnSoft }}>
          {t('reading.statsBestReads')}
        </Text>
        <Ionicons name="chevron-forward" size={18} color={theme.colors.primaryOnSoft} />
      </Pressable>
    ) : null;

  const columnWidth = { width: '100%', maxWidth: contentWidths[isWide ? 'detail' : 'page'], alignSelf: 'center', paddingHorizontal: pagePadding } as const;

  return (
    <View style={{ flex: 1, backgroundColor: theme.colors.background }}>
      <BackHeader size={isWide ? 'detail' : 'page'} label={t('reading.tabLabel')} />
      <ScrollView
        stickyHeaderIndices={[1]}
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{ paddingBottom: theme.spacing['2xl'] + insets.bottom }}
      >
        {/* 0: title and the year card */}
        <View style={[columnWidth, { gap: theme.spacing.lg, paddingBottom: theme.spacing.lg }]}>
          <View style={{ gap: theme.spacing.xs }}>
            <Text variant="display">{t('reading.statsTitle')}</Text>
            <Text variant="body" color="textMuted">
              {t('reading.statsSubtitle')}
            </Text>
          </View>
          <YearShareCard
            title={t('reading.statsYearReady', { year: now.getFullYear() })}
            sub={t('reading.statsYearReadySub', { books: stats.finished.year, pages: formatCount(yearStats.pagesRead) })}
            button={t('reading.statsShareButton')}
            onPress={shareYear}
          />
          {offerYear != null ? <YearBanner year={offerYear} /> : null}
        </View>

        {/* 1: the pinned period tabs */}
        <View style={{ backgroundColor: theme.colors.background }}>
          <View style={[columnWidth, { gap: theme.spacing.sm, paddingTop: theme.spacing.sm, paddingBottom: theme.spacing.md }]}>
            <View style={{ maxWidth: isWide ? 440 : undefined, gap: theme.spacing.sm }}>
              <PeriodTabs period={period} onSelect={selectPeriod} />
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: theme.spacing.sm, minHeight: 40 }}>
                {hasNav ? (
                  <IconButton icon="chevron-back" label={t('reading.statsPrevPeriod')} onPress={() => setRefDate((d) => shiftPeriod(period, d, -1))} />
                ) : null}
                <Pressable
                  onPress={period === 'year' ? () => setYearPickerOpen(true) : period === 'month' ? () => setMonthPickerOpen(true) : undefined}
                  disabled={period !== 'year' && period !== 'month'}
                  accessibilityRole="button"
                  style={{ flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, minHeight: 40 }}
                >
                  <Text variant="bodyStrong" numberOfLines={1}>
                    {navLabel()}
                  </Text>
                  {period === 'year' || period === 'month' ? <Ionicons name="chevron-down" size={14} color={theme.colors.textMuted} /> : null}
                </Pressable>
                {hasNav ? (
                  <IconButton
                    icon="chevron-forward"
                    label={t('reading.statsNextPeriod')}
                    onPress={() => setRefDate((d) => shiftPeriod(period, d, 1))}
                    disabled={isAtLatestPeriod}
                  />
                ) : null}
              </View>
            </View>
          </View>
          <View style={{ height: 1, backgroundColor: theme.colors.border }} />
        </View>

        {/* 2: everything that follows the tabs */}
        <View style={[columnWidth, { paddingTop: theme.spacing.lg }]}>
          {isWide ? (
            <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: theme.spacing.xl }}>
              <View style={{ flex: 1.15, minWidth: 0, gap: theme.spacing.lg }}>
                {heroBlock}
                {consistencyBlock}
                {recordsBlock}
                {bestReadsBlock}
              </View>
              <View style={{ flex: 1, minWidth: 0, gap: theme.spacing.lg }}>
                {booksBlock}
                {libraryBlock}
                {categoriesBlock}
              </View>
            </View>
          ) : (
            <View style={{ gap: theme.spacing.lg }}>
              {heroBlock}
              {consistencyBlock}
              {booksBlock}
              {libraryBlock}
              {categoriesBlock}
              {recordsBlock}
              {bestReadsBlock}
            </View>
          )}
        </View>
      </ScrollView>

      <YearPickerSheet
        visible={yearPickerOpen}
        onClose={() => setYearPickerOpen(false)}
        earliestYear={earliestYear}
        latestYear={now.getFullYear()}
        selectedYear={refDate.getFullYear()}
        onSelect={(year) => {
          setRefDate(new Date(year, refDate.getMonth(), 1));
          setYearPickerOpen(false);
        }}
      />

      <MonthPickerSheet
        visible={monthPickerOpen}
        onClose={() => setMonthPickerOpen(false)}
        earliestYear={earliestYear}
        latestYear={now.getFullYear()}
        selectedDate={refDate}
        onSelect={(date) => {
          setRefDate(date);
          setMonthPickerOpen(false);
        }}
      />

      <BestReadsSheet visible={bestReadsOpen} onClose={() => setBestReadsOpen(false)} books={periodStats.finishedBooks} />
    </View>
  );
}

/** A card heading: the title on the left, a quiet note on the right. */
function CardTitle({ title, note }: { title: string; note?: string }) {
  const theme = useTheme();
  return (
    <View style={{ flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', gap: theme.spacing.md, marginBottom: theme.spacing.md }}>
      <Text variant="heading">{title}</Text>
      {note ? (
        <Text variant="caption" color="textSubtle" numberOfLines={1} style={{ flexShrink: 1 }}>
          {note}
        </Text>
      ) : null}
    </View>
  );
}

/** "Your 2026 is ready": the share button, first thing on the page. */
function YearShareCard({ title, sub, button, onPress }: { title: string; sub: string; button: string; onPress: () => void }) {
  const theme = useTheme();
  return (
    <View
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        gap: theme.spacing.md,
        backgroundColor: theme.colors.primarySoft,
        borderRadius: theme.radius.xl,
        paddingVertical: theme.spacing.md,
        paddingHorizontal: theme.spacing.lg,
      }}
    >
      <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
        <Text variant="bodyStrong" style={{ color: theme.colors.primaryOnSoft }}>
          {title}
        </Text>
        <Text variant="caption" style={{ color: theme.colors.primaryOnSoft, opacity: 0.8 }}>
          {sub}
        </Text>
      </View>
      <Pressable
        onPress={onPress}
        accessibilityRole="button"
        accessibilityLabel={button}
        style={({ pressed }) => [{ backgroundColor: theme.colors.primary, borderRadius: theme.radius.md, paddingHorizontal: 16, minHeight: 44, alignItems: 'center', justifyContent: 'center' }, pressed && { opacity: 0.8 }]}
      >
        <Text variant="label" style={{ color: theme.colors.textInverted, fontWeight: '700' }}>
          {button}
        </Text>
      </Pressable>
    </View>
  );
}

/** A round, tinted icon button — share, and the previous/next period arrows. */
function IconButton({
  icon,
  label,
  onPress,
  disabled = false,
}: {
  icon: keyof typeof Ionicons.glyphMap;
  label: string;
  onPress: () => void;
  disabled?: boolean;
}) {
  const theme = useTheme();

  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      hitSlop={6}
      accessibilityRole="button"
      accessibilityLabel={label}
      style={({ pressed }) => [
        {
          width: 40,
          height: 40,
          borderRadius: theme.radius.pill,
          backgroundColor: theme.colors.surfaceSunken,
          alignItems: 'center',
          justifyContent: 'center',
          opacity: disabled ? 0.4 : 1,
        },
        pressed && { opacity: 0.7 },
      ]}
    >
      <Ionicons name={icon} size={20} color={theme.colors.text} />
    </Pressable>
  );
}

/** Week / Month / Year / All as a pill-shaped segmented control. */
function PeriodTabs({ period, onSelect }: { period: PeriodType; onSelect: (period: PeriodType) => void }) {
  const theme = useTheme();
  const { t } = useI18n();

  const labels: Record<PeriodType, string> = {
    day: t('reading.statsTabDay'),
    week: t('reading.statsTabWeek'),
    month: t('reading.statsTabMonth'),
    year: t('reading.statsTabYear'),
    all: t('reading.statsTabAll'),
  };

  return (
    <View style={{ flexDirection: 'row', backgroundColor: theme.colors.surfaceSunken, borderRadius: theme.radius.pill, padding: 4 }}>
      {PERIODS.map((p) => {
        const active = p === period;
        return (
          <Pressable
            key={p}
            onPress={() => onSelect(p)}
            accessibilityRole="button"
            accessibilityState={{ selected: active }}
            style={[
              { flex: 1, alignItems: 'center', justifyContent: 'center', paddingVertical: theme.spacing.sm, borderRadius: theme.radius.pill },
              active && { backgroundColor: theme.scheme === 'dark' ? theme.layer.floating : theme.colors.surfaceRaised, ...shadow.card },
            ]}
          >
            <Text variant="label" color={active ? 'text' : 'textMuted'} style={{ fontWeight: active ? '700' : '500' }}>
              {labels[p]}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

/**
 * The headline: pages read in the period, how that compares with the period
 * before, a bar chart with the value above every bar, and three small tiles.
 * The deep-green hero surface, like the Reading tab's current book.
 */
function HeroStats({
  label,
  value,
  change,
  compareLine,
  buckets,
  values,
  selected,
  onSelect,
  labelFor,
  titleFor,
  emptyLabel,
  unit,
  tiles,
}: {
  label: string;
  value: number;
  change: number | null;
  compareLine: string | null;
  buckets: { bucketStart: Date }[];
  values: number[];
  selected: number | null;
  onSelect: (index: number) => void;
  labelFor: (bucketStart: Date) => string;
  titleFor: (bucketStart: Date) => string;
  emptyLabel: string;
  unit: string;
  tiles: { value: string; label: string }[];
}) {
  const theme = useTheme();
  const ink = theme.colors.onHero;
  const max = Math.max(1, ...values);
  const empty = values.every((v) => v === 0);
  // Room above the tallest bar for its value label.
  const barArea = CHART_HEIGHT - 22;

  return (
    <View style={{ backgroundColor: theme.colors.hero, borderRadius: theme.radius.xl + 4, padding: theme.spacing.lg, gap: theme.spacing.md, overflow: 'hidden', ...shadow.raised }}>
      <View pointerEvents="none" style={{ position: 'absolute', right: -60, top: -70, width: 200, height: 200, borderRadius: 100, backgroundColor: theme.colors.heroAccent, opacity: 0.1 }} />

      <View style={{ gap: 2 }}>
        <Text variant="micro" style={{ color: ink, opacity: 0.8, letterSpacing: 1, fontWeight: '700' }}>
          {label.toUpperCase()}
        </Text>
        <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: theme.spacing.sm }}>
          <Text style={{ color: ink, fontSize: 52, lineHeight: 56, fontWeight: '800', letterSpacing: -1.5 }}>{formatCount(value)}</Text>
          <Text variant="body" style={{ color: ink, opacity: 0.75, paddingBottom: 8 }}>
            {unit}
          </Text>
          {change != null ? (
            <View style={{ marginLeft: 'auto', marginBottom: 8, flexDirection: 'row', alignItems: 'center', gap: 4, backgroundColor: change < 0 ? 'rgba(238,138,123,0.22)' : 'rgba(124,194,152,0.24)', borderRadius: theme.radius.pill, paddingHorizontal: 10, paddingVertical: 4 }}>
              <Ionicons name={change > 0 ? 'trending-up' : change < 0 ? 'trending-down' : 'remove'} size={14} color={ink} />
              <Text variant="caption" style={{ color: ink, fontWeight: '700' }}>{`${change > 0 ? '+' : ''}${change}%`}</Text>
            </View>
          ) : null}
        </View>
        {compareLine ? (
          <Text variant="caption" style={{ color: ink, opacity: 0.75 }}>
            {compareLine}
          </Text>
        ) : null}
      </View>

      {empty ? (
        <View style={{ height: CHART_HEIGHT, alignItems: 'center', justifyContent: 'center' }}>
          <Text variant="caption" style={{ color: ink, opacity: 0.7 }}>
            {emptyLabel}
          </Text>
        </View>
      ) : (
        <View>
          <View style={{ flexDirection: 'row', alignItems: 'flex-end', height: CHART_HEIGHT, gap: 6 }}>
            {buckets.map((bucket, index) => {
              const v = values[index];
              const isSelected = selected === index;
              return (
                <Pressable
                  key={index}
                  onPress={() => onSelect(index)}
                  accessibilityRole="button"
                  accessibilityLabel={`${titleFor(bucket.bucketStart)}: ${v}`}
                  accessibilityState={{ selected: isSelected }}
                  style={{ flex: 1, height: CHART_HEIGHT, justifyContent: 'flex-end', alignItems: 'center' }}
                >
                  <Text style={{ color: isSelected ? theme.colors.heroAccent : ink, opacity: isSelected ? 1 : 0.85, fontSize: 11, lineHeight: 14, fontWeight: '700', marginBottom: 4 }} numberOfLines={1}>
                    {formatCompact(v)}
                  </Text>
                  <View
                    style={{
                      width: '78%',
                      maxWidth: 30,
                      height: v > 0 ? Math.max(6, (v / max) * barArea) : 4,
                      borderTopLeftRadius: 7,
                      borderTopRightRadius: 7,
                      borderBottomLeftRadius: 3,
                      borderBottomRightRadius: 3,
                      backgroundColor: isSelected ? theme.colors.heroAccent : 'rgba(255,255,255,0.24)',
                    }}
                  />
                </Pressable>
              );
            })}
          </View>
          <View style={{ flexDirection: 'row', gap: 6, marginTop: theme.spacing.sm }}>
            {buckets.map((bucket, index) => (
              <View key={index} style={{ flex: 1, alignItems: 'center' }}>
                <Text variant="micro" style={{ color: selected === index ? theme.colors.heroAccent : ink, opacity: selected === index ? 1 : 0.7, fontWeight: selected === index ? '700' : '500' }}>
                  {labelFor(bucket.bucketStart)}
                </Text>
              </View>
            ))}
          </View>
        </View>
      )}

      <View style={{ flexDirection: 'row', gap: theme.spacing.sm }}>
        {tiles.map((tile) => (
          <View key={tile.label} style={{ flex: 1, minWidth: 0, backgroundColor: 'rgba(255,255,255,0.09)', borderRadius: theme.radius.md + 2, padding: theme.spacing.sm + 2 }}>
            <Text style={{ color: ink, fontSize: 17, lineHeight: 22, fontWeight: '800' }} numberOfLines={2}>
              {tile.value}
            </Text>
            <Text variant="micro" style={{ color: ink, opacity: 0.75 }} numberOfLines={2}>
              {tile.label}
            </Text>
          </View>
        ))}
      </View>
    </View>
  );
}

/** Streak numbers and this month as a calendar, each day shaded by how much of the daily goal was read. */
function ConsistencyCard({ streak }: { streak: { current: number; longest: number } }) {
  const theme = useTheme();
  const { t, locale } = useI18n();
  const log = useMinutesLog();
  const goal = useDailyGoal();

  const today = new Date();
  const year = today.getFullYear();
  const month = today.getMonth();
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  // Monday-first: how many empty cells come before the 1st.
  const lead = (new Date(year, month, 1).getDay() + 6) % 7;
  const minutesOn = (day: number) => log[dayKey(new Date(year, month, day))] ?? 0;
  const goalDays = Array.from({ length: today.getDate() }, (_, i) => minutesOn(i + 1)).filter((m) => m >= goal).length;

  const weekdayHeads = Array.from({ length: 7 }, (_, i) => formatWeekdayNarrow(new Date(2024, 0, 1 + i), locale));
  const cells: (number | null)[] = [...Array.from({ length: lead }, () => null), ...Array.from({ length: daysInMonth }, (_, i) => i + 1)];
  while (cells.length % 7 !== 0) cells.push(null);
  const rows = Array.from({ length: cells.length / 7 }, (_, r) => cells.slice(r * 7, r * 7 + 7));

  function shade(minutes: number): { bg: string; fg: string } {
    const ratio = minutes / Math.max(1, goal);
    if (minutes <= 0) return { bg: theme.colors.surfaceSunken, fg: theme.colors.textMuted };
    if (ratio < 0.34) return { bg: `${theme.colors.primary}47`, fg: theme.colors.text };
    if (ratio < 0.67) return { bg: `${theme.colors.primary}85`, fg: theme.colors.text };
    if (ratio < 1) return { bg: `${theme.colors.primary}C2`, fg: theme.colors.textInverted };
    return { bg: theme.colors.primary, fg: theme.colors.textInverted };
  }

  const tile = (value: string, label: string, accent = false) => (
    <View style={{ flex: 1, minWidth: 0, backgroundColor: accent ? theme.colors.accentSoft : theme.colors.surfaceSunken, borderRadius: theme.radius.md + 2, padding: theme.spacing.sm + 2 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
        {accent ? <Ionicons name="flame" size={16} color={theme.colors.accent} /> : null}
        <Text style={{ fontSize: 18, lineHeight: 24, fontWeight: '800', color: accent ? theme.colors.accentOnSoft : theme.colors.text }} numberOfLines={1}>
          {value}
        </Text>
      </View>
      <Text variant="micro" color="textMuted" numberOfLines={2}>
        {label}
      </Text>
    </View>
  );

  return (
    <Card style={{ borderRadius: theme.radius.xl }}>
      <CardTitle title={t('reading.statsConsistency')} note={formatMonthYear(today, locale)} />
      <View style={{ flexDirection: 'row', gap: theme.spacing.sm }}>
        {tile(t('reading.statsDays', { count: streak.current }), t('reading.statsStreakNow'), true)}
        {tile(t('reading.statsDays', { count: streak.longest }), t('reading.statsStreakBest'))}
        {tile(`${goalDays} / ${today.getDate()}`, t('reading.statsGoalDays'))}
      </View>

      <View style={{ marginTop: theme.spacing.md, gap: 5 }}>
        <View style={{ flexDirection: 'row', gap: 5 }}>
          {weekdayHeads.map((head, i) => (
            <Text key={i} variant="micro" color="textSubtle" style={{ flex: 1, textAlign: 'center' }}>
              {head}
            </Text>
          ))}
        </View>
        {rows.map((row, r) => (
          <View key={r} style={{ flexDirection: 'row', gap: 5 }}>
            {row.map((day, c) => {
              if (day == null) return <View key={c} style={{ flex: 1 }} />;
              const future = day > today.getDate();
              const isToday = day === today.getDate();
              const colors = shade(minutesOn(day));
              return (
                <View
                  key={c}
                  style={[
                    { flex: 1, aspectRatio: 1, borderRadius: 9, alignItems: 'center', justifyContent: 'center', backgroundColor: future ? 'transparent' : colors.bg },
                    future && { borderWidth: 1, borderStyle: 'dashed', borderColor: theme.colors.border },
                    isToday && { borderWidth: 2, borderColor: theme.colors.accent },
                  ]}
                >
                  <Text style={{ fontSize: 11, lineHeight: 14, fontWeight: isToday ? '800' : '600', color: future ? theme.colors.textSubtle : colors.fg }}>{day}</Text>
                </View>
              );
            })}
          </View>
        ))}
      </View>
    </Card>
  );
}

/** Books finished in the chosen period, newest first, ten to a page. */
function ReadBooksCard({
  books,
  periodLabel,
  page,
  onPage,
  onOpen,
}: {
  books: LibraryEntry[];
  periodLabel: string;
  page: number;
  onPage: (page: number) => void;
  onOpen: (id: string) => void;
}) {
  const theme = useTheme();
  const { t, locale } = useI18n();
  const pages = Math.max(1, Math.ceil(books.length / BOOKS_PER_PAGE));
  const current = Math.min(page, pages - 1);
  const slice = books.slice(current * BOOKS_PER_PAGE, current * BOOKS_PER_PAGE + BOOKS_PER_PAGE);

  const pageButton = (label: string, target: number, options: { active?: boolean; disabled?: boolean; accessibilityLabel: string; icon?: 'chevron-back' | 'chevron-forward' }) => (
    <Pressable
      key={`${label}-${target}`}
      onPress={() => onPage(target)}
      disabled={options.disabled}
      accessibilityRole="button"
      accessibilityLabel={options.accessibilityLabel}
      accessibilityState={{ selected: options.active, disabled: options.disabled }}
      style={({ pressed }) => [
        {
          minWidth: 36,
          height: 36,
          borderRadius: theme.radius.md,
          borderWidth: 1,
          borderColor: options.active ? theme.colors.primary : theme.colors.border,
          backgroundColor: options.active ? theme.colors.primary : theme.layer.control,
          alignItems: 'center',
          justifyContent: 'center',
          opacity: options.disabled ? 0.35 : 1,
        },
        pressed && { opacity: 0.7 },
      ]}
    >
      {options.icon ? (
        <Ionicons name={options.icon} size={16} color={theme.colors.text} />
      ) : (
        <Text variant="label" style={{ color: options.active ? theme.colors.textInverted : theme.colors.text, fontWeight: '700' }}>
          {label}
        </Text>
      )}
    </Pressable>
  );

  return (
    <Card style={{ borderRadius: theme.radius.xl }}>
      <CardTitle title={t('reading.statsReadBooks')} note={`${periodLabel} · ${t('reading.statsBooksCount', { count: books.length })}`} />
      {slice.length === 0 ? (
        <Text variant="caption" color="textSubtle" style={{ textAlign: 'center', paddingVertical: theme.spacing.lg }}>
          {t('reading.statsPeriodEmpty')}
        </Text>
      ) : (
        slice.map((entry, index) => (
          <Pressable
            key={entry.id}
            onPress={() => onOpen(entry.id)}
            accessibilityRole="button"
            style={({ pressed }) => [
              { flexDirection: 'row', alignItems: 'center', gap: theme.spacing.md, paddingVertical: theme.spacing.sm + 2 },
              index > 0 && { borderTopWidth: 1, borderTopColor: theme.colors.border },
              pressed && { opacity: 0.7 },
            ]}
          >
            <BookCover uri={entry.cover_url} title={entry.title} authors={entry.authors} width={42} radius={theme.radius.sm} />
            <View style={{ flex: 1, minWidth: 0, gap: 1 }}>
              <Text variant="bodyStrong" numberOfLines={1}>
                {entry.title}
              </Text>
              {entry.authors.length > 0 ? (
                <Text variant="caption" color="textMuted" numberOfLines={1}>
                  {formatAuthors(entry.authors)}
                </Text>
              ) : null}
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 2, flexWrap: 'wrap' }}>
                <Text variant="micro" color="textSubtle">
                  {[entry.page_count ? t('reading.statsPagesCount', { count: entry.page_count }) : null, formatDate(entry.date_finished, locale)].filter(Boolean).join(' · ')}
                </Text>
                {entry.rating ? <Rating value={entry.rating} readOnly size={11} /> : null}
              </View>
            </View>
          </Pressable>
        ))
      )}

      {pages > 1 ? (
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: theme.spacing.sm, marginTop: theme.spacing.md, paddingTop: theme.spacing.md, borderTopWidth: 1, borderTopColor: theme.colors.border }}>
          <Text variant="caption" color="textMuted" numberOfLines={1}>
            {t('reading.statsPageRange', { from: current * BOOKS_PER_PAGE + 1, to: Math.min(books.length, (current + 1) * BOOKS_PER_PAGE), total: books.length })}
          </Text>
          <View style={{ flexDirection: 'row', gap: 4 }}>
            {pageButton('', current - 1, { disabled: current === 0, accessibilityLabel: t('reading.statsPrevListPage'), icon: 'chevron-back' })}
            {pageItems(current, pages).map((item, i) =>
              item == null ? (
                <View key={`gap-${i}`} style={{ minWidth: 20, height: 36, alignItems: 'center', justifyContent: 'center' }}>
                  <Text variant="label" color="textSubtle">
                    …
                  </Text>
                </View>
              ) : (
                pageButton(String(item + 1), item, { active: item === current, accessibilityLabel: t('reading.statsListPage', { page: item + 1 }) })
              )
            )}
            {pageButton('', current + 1, { disabled: current === pages - 1, accessibilityLabel: t('reading.statsNextListPage'), icon: 'chevron-forward' })}
          </View>
        </View>
      ) : null}
    </Card>
  );
}

/** The whole collection as a donut: finished, reading, want to read. */
function LibraryDonut({
  total,
  unit,
  segments,
}: {
  total: number;
  unit: string;
  segments: { key: string; label: string; count: number; color: string }[];
}) {
  const theme = useTheme();

  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: theme.spacing.xl }}>
      <DonutRing size={108} thickness={14} trackColor={theme.colors.surfaceSunken} parts={segments.map((s) => ({ value: s.count, color: s.color }))}>
        <Text style={{ fontSize: 24, lineHeight: 28, fontWeight: '800' }}>{formatCount(total)}</Text>
        <Text variant="micro" color="textMuted">
          {unit}
        </Text>
      </DonutRing>
      <View style={{ flex: 1, gap: theme.spacing.sm }}>
        {segments.map((segment) => (
          <View key={segment.key} style={{ flexDirection: 'row', alignItems: 'center', gap: theme.spacing.sm }}>
            <View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: segment.color }} />
            <Text variant="body" color="textMuted" style={{ flex: 1 }} numberOfLines={1}>
              {segment.label}
            </Text>
            <Text variant="bodyStrong">{segment.count}</Text>
          </View>
        ))}
      </View>
    </View>
  );
}

function YearPickerSheet({
  visible,
  onClose,
  earliestYear,
  latestYear,
  selectedYear,
  onSelect,
}: {
  visible: boolean;
  onClose: () => void;
  earliestYear: number;
  latestYear: number;
  selectedYear: number;
  onSelect: (year: number) => void;
}) {
  const { t } = useI18n();
  const theme = useTheme();

  const years: number[] = [];
  for (let y = latestYear; y >= earliestYear; y -= 1) years.push(y);

  return (
    <Sheet visible={visible} onClose={onClose} title={t('reading.statsPickYear')}>
      <View style={{ gap: theme.spacing.xs }}>
        {years.map((year) => (
          <Pressable
            key={year}
            onPress={() => onSelect(year)}
            accessibilityRole="button"
            style={({ pressed }) => [
              {
                flexDirection: 'row',
                alignItems: 'center',
                justifyContent: 'space-between',
                paddingVertical: theme.spacing.md,
                paddingHorizontal: theme.spacing.sm,
                borderRadius: theme.radius.md,
              },
              pressed && { backgroundColor: theme.colors.surfaceSunken },
            ]}
          >
            <Text variant="bodyStrong">{year}</Text>
            {year === selectedYear ? <Ionicons name="checkmark" size={20} color={theme.colors.primary} /> : null}
          </Pressable>
        ))}
      </View>
    </Sheet>
  );
}

function MonthPickerSheet({
  visible,
  onClose,
  earliestYear,
  latestYear,
  selectedDate,
  onSelect,
}: {
  visible: boolean;
  onClose: () => void;
  earliestYear: number;
  latestYear: number;
  selectedDate: Date;
  onSelect: (date: Date) => void;
}) {
  const { t, locale } = useI18n();
  const theme = useTheme();
  const [browsedYear, setBrowsedYear] = useState(selectedDate.getFullYear());

  return (
    <Sheet
      key={`month-picker-${selectedDate.getFullYear()}-${selectedDate.getMonth()}`}
      visible={visible}
      onClose={onClose}
      title={t('reading.statsPickMonth')}
    >
      <View style={{ gap: theme.spacing.lg }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: theme.spacing.lg }}>
          <Pressable
            onPress={() => setBrowsedYear((y) => Math.max(earliestYear, y - 1))}
            disabled={browsedYear <= earliestYear}
            hitSlop={8}
          >
            <Ionicons name="chevron-back" size={20} color={browsedYear <= earliestYear ? theme.colors.textSubtle : theme.colors.text} />
          </Pressable>
          <Text variant="bodyStrong">{browsedYear}</Text>
          <Pressable onPress={() => setBrowsedYear((y) => Math.min(latestYear, y + 1))} disabled={browsedYear >= latestYear} hitSlop={8}>
            <Ionicons name="chevron-forward" size={20} color={browsedYear >= latestYear ? theme.colors.textSubtle : theme.colors.text} />
          </Pressable>
        </View>

        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: theme.spacing.sm }}>
          {Array.from({ length: 12 }, (_, month) => {
            const isFuture = browsedYear === latestYear && month > new Date().getMonth();
            const isSelected = browsedYear === selectedDate.getFullYear() && month === selectedDate.getMonth();
            return (
              <Pressable
                key={month}
                onPress={() => onSelect(new Date(browsedYear, month, 1))}
                disabled={isFuture}
                style={({ pressed }) => [
                  {
                    width: '31%',
                    alignItems: 'center',
                    paddingVertical: theme.spacing.sm,
                    borderRadius: theme.radius.md,
                    backgroundColor: isSelected ? theme.colors.primary : theme.colors.surfaceSunken,
                    opacity: isFuture ? 0.4 : 1,
                  },
                  pressed && !isFuture && { opacity: 0.8 },
                ]}
              >
                <Text variant="label" style={{ color: isSelected ? theme.colors.textInverted : theme.colors.text }}>
                  {formatMonthShort(new Date(browsedYear, month, 1), locale)}
                </Text>
              </Pressable>
            );
          })}
        </View>
      </View>
    </Sheet>
  );
}

function BestReadsSheet({ visible, onClose, books }: { visible: boolean; onClose: () => void; books: LibraryEntry[] }) {
  const { t, locale } = useI18n();
  const theme = useTheme();
  const router = useRouter();

  const sorted = books.filter((entry) => entry.rating != null).sort((a, b) => (b.rating ?? 0) - (a.rating ?? 0));

  return (
    <Sheet visible={visible} onClose={onClose} title={t('reading.statsBestReads')}>
      <View style={{ gap: theme.spacing.sm }}>
        {sorted.map((entry) => (
          <Pressable
            key={entry.id}
            onPress={() => {
              onClose();
              router.push(`/book/${entry.id}`);
            }}
            accessibilityRole="button"
            style={({ pressed }) => [
              {
                flexDirection: 'row',
                alignItems: 'center',
                gap: theme.spacing.md,
                borderRadius: theme.radius.md,
                padding: theme.spacing.sm,
              },
              pressed && { backgroundColor: theme.colors.surfaceSunken },
            ]}
          >
            <BookCover uri={entry.cover_url} title={entry.title} width={40} radius={theme.radius.sm} />
            <View style={{ flex: 1, gap: 2 }}>
              <Text variant="bodyStrong" numberOfLines={1}>
                {entry.title}
              </Text>
              {entry.date_finished ? (
                <Text variant="caption" color="textSubtle">
                  {formatDate(entry.date_finished, locale)}
                </Text>
              ) : null}
              {entry.rating ? <Rating value={entry.rating} readOnly size={14} /> : null}
            </View>
          </Pressable>
        ))}
      </View>
    </Sheet>
  );
}
