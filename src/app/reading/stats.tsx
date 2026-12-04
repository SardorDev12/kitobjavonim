import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Platform, Pressable, ScrollView, Share, View } from 'react-native';

import { BookCover } from '@/components/BookCover';
import {
  BackHeader,
  Card,
  Divider,
  EmptyState,
  LoadingState,
  Rating,
  Screen,
  SectionHeader,
  Sheet,
  Text,
} from '@/components/ui';
import { formatAuthors, formatDate, formatMonthShort, formatMonthYear, formatWeekRange, formatWeekdayNarrow } from '@/lib/format';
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

const PERIODS: PeriodType[] = ['day', 'week', 'month', 'year'];

const CHART_HEIGHT = 132;
const FINISHED_TILE_WIDTH = 92;

/** 5240 -> "5 240": a thin grouping that reads the same in uz, ru and en. */
function formatCount(value: number): string {
  return String(Math.round(value)).replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
}

/**
 * The full reading-stats page — browsable by period (day/week/month/year,
 * any past date) rather than a single fixed snapshot: a hero number with its
 * change against the previous period, a tappable bar chart, quick-glance
 * tiles (streak included), best-reads shortlist, longest/shortest book and a
 * finished-books carousel, all scoped to whichever period is selected — plus
 * the library's whole-collection breakdown, rating distribution and category
 * ranking below, which aren't period-scoped by nature.
 */
export default function ReadingStatsScreen() {
  const theme = useTheme();
  const { isWide } = useLayout();
  const { t, locale } = useI18n();
  const router = useRouter();

  const { data: library, isPending } = useLibrary();
  const stats = useMemo(() => computeReadingStats(library ?? []), [library]);

  const { data: activityDates } = useReadingActivity();
  const { data: pagesLog } = useReadingPagesLog();
  const streak = useMemo(() => computeStreak(activityDates ?? []), [activityDates]);

  const [period, setPeriod] = useState<PeriodType>('day');
  const [refDate, setRefDate] = useState(() => new Date());
  const periodStats = useMemo(
    () => computePeriodStats(library ?? [], period, refDate, pagesLog ?? []),
    [library, period, refDate, pagesLog]
  );
  const previousPages = useMemo(
    () => computePeriodStats(library ?? [], period, shiftPeriod(period, refDate, -1), pagesLog ?? []).pagesRead,
    [library, period, refDate, pagesLog]
  );
  const pagesChange = percentChange(periodStats.pagesRead, previousPages);

  // The bar the reader tapped on the chart; cleared whenever the period moves.
  const [selectedBucket, setSelectedBucket] = useState<number | null>(null);
  useEffect(() => setSelectedBucket(null), [period, refDate]);

  function selectPeriod(next: PeriodType) {
    setPeriod(next);
    setRefDate(new Date());
  }

  const now = new Date();
  // Everything built from finished books (best reads, longest/shortest book
  // and the carousel) is a month/year-sized view — for a day or a week it
  // would almost always be empty — so it only shows for those two. The chart
  // is pages, so it stays for week/month/year.
  const showFinished = period === 'month' || period === 'year';
  const isAtLatestPeriod = now >= periodStats.start && now <= periodStats.end;

  const earliestYear = useMemo(() => {
    const years = (library ?? []).map((entry) => new Date(entry.date_added).getFullYear());
    return years.length ? Math.min(...years, now.getFullYear()) : now.getFullYear() - 4;
    // now is only read once per render, well within acceptable staleness for a year-picker floor.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [library]);

  // Whole-library finished shelf (unrelated to the period picker) — still
  // needed for the Categories breakdown below, which stays scoped to the
  // whole collection rather than whatever period happens to be browsed.
  const finishedBooks = useMemo(
    () => (library ?? []).filter((entry) => entry.reading_status === 'finished'),
    [library]
  );
  const finishedBookIds = useMemo(() => finishedBooks.map((entry) => entry.id), [finishedBooks]);
  const { data: categoryCounts } = useLibraryCategoryCounts(finishedBookIds);
  const categoryOptions = useCategoryOptions();

  const [yearPickerOpen, setYearPickerOpen] = useState(false);
  const [monthPickerOpen, setMonthPickerOpen] = useState(false);
  const [bestReadsOpen, setBestReadsOpen] = useState(false);

  // Every stat still actually shown on this page gets a line here. Always the
  // current calendar year, regardless of which period is being browsed —
  // "share my year" means the year, not whatever's on screen.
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
      <View style={{ flex: 1 }}>
        <BackHeader size="page" label={t('reading.tabLabel')} />
        <Screen size="page">
          <LoadingState />
        </Screen>
      </View>
    );
  }

  function navLabel(): string {
    if (period === 'year') return String(refDate.getFullYear());
    if (period === 'month') return formatMonthYear(refDate, locale);
    if (period === 'week') return formatWeekRange(periodStats.start, periodStats.end, locale);
    return formatDate(refDate, locale);
  }

  function chartLabel(bucketStart: Date): string {
    if (period === 'year') return formatMonthShort(bucketStart, locale);
    if (period === 'week') return formatWeekdayNarrow(bucketStart, locale);
    return String(bucketStart.getDate());
  }

  // The longer name of a bucket, shown above the chart while it is tapped.
  function bucketTitle(bucketStart: Date): string {
    if (period === 'year') return formatMonthYear(bucketStart, locale);
    if (period === 'week') return formatDate(bucketStart, locale);
    const weekEnd = new Date(Math.min(bucketStart.getTime() + 6 * 86_400_000, periodStats.end.getTime()));
    return formatWeekRange(bucketStart, weekEnd, locale);
  }

  // Year shows how many books were finished each month; week and month show
  // pages, since a week rarely finishes more than one book.
  const chartValue = (bucket: { pages: number; books: number }) => (period === 'year' ? bucket.books : bucket.pages);
  const chartValues = periodStats.chart.map(chartValue);
  const chartTotal = chartValues.reduce((sum, value) => sum + value, 0);
  const selected = selectedBucket != null ? periodStats.chart[selectedBucket] : undefined;
  const maxRatingCount = Math.max(1, ...stats.ratingDistribution);
  const categoryEntries = categoryOptions
    .map((option) => ({ ...option, count: categoryCounts?.[option.value] ?? 0 }))
    .filter((option) => option.count > 0)
    .sort((a, b) => b.count - a.count);
  const maxCategoryCount = Math.max(1, ...categoryEntries.map((c) => c.count));

  const panel = { borderRadius: theme.radius.xl } as const;

  const primaryColumn = (
    <>
          <HeroCard
            pages={periodStats.pagesRead}
            books={periodStats.booksFinished}
            change={pagesChange}
            label={t('reading.statsPagesTile')}
            booksLabel={t('reading.statsBooksCount', { count: periodStats.booksFinished })}
            vsLabel={t('reading.statsVsPrev')}
          />

          {period !== 'day' ? (
            <Card style={panel}>
              <View style={{ flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between', gap: theme.spacing.md }}>
                <View style={{ flex: 1 }}>
                  <Text variant="label" color="textMuted" numberOfLines={1}>
                    {selected ? bucketTitle(selected.bucketStart) : period === 'year' ? t('reading.statsFinishedBooks') : t('reading.statsPagesTile')}
                  </Text>
                </View>
                <Text variant="title">{formatCount(selected ? chartValue(selected) : chartTotal)}</Text>
              </View>

              {chartTotal === 0 ? (
                <View style={{ height: CHART_HEIGHT, alignItems: 'center', justifyContent: 'center' }}>
                  <Text variant="caption" color="textSubtle">
                    {t('reading.statsChartEmpty')}
                  </Text>
                </View>
              ) : (
                <BarChart
                  buckets={periodStats.chart}
                  values={chartValues}
                  selected={selectedBucket}
                  onSelect={(index) => setSelectedBucket((current) => (current === index ? null : index))}
                  labelFor={chartLabel}
                  titleFor={bucketTitle}
                />
              )}
            </Card>
          ) : null}

          <View style={{ flexDirection: 'row', gap: theme.spacing.sm }}>
            <StatTile
              icon="flame"
              tone="warning"
              value={formatCount(streak.current)}
              label={t('reading.statsStreakTile')}
              note={streak.longest > streak.current ? t('reading.statsBestStreak', { count: streak.longest }) : undefined}
            />
            <StatTile icon="library" tone="primary" value={formatCount(stats.finished.year)} label={t('reading.statsBooksYearTile')} />
            <StatTile
              icon="document-text"
              tone="accent"
              value={formatCount(stats.pagesRead)}
              label={t('reading.statsPagesTile')}
              note={t('reading.statsTotal')}
            />
          </View>

          {showFinished && periodStats.finishedBooks.some((entry) => entry.rating != null) ? (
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
              <View
                style={{
                  width: 36,
                  height: 36,
                  borderRadius: theme.radius.pill,
                  backgroundColor: theme.colors.primary,
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                <Ionicons name="star" size={18} color={theme.colors.textInverted} />
              </View>
              <Text variant="bodyStrong" style={{ flex: 1, color: theme.colors.primaryOnSoft }}>
                {t('reading.statsBestReads')}
              </Text>
              <Ionicons name="chevron-forward" size={18} color={theme.colors.primaryOnSoft} />
            </Pressable>
          ) : null}
    </>
  );

  const secondaryColumn = (
    <>
          {showFinished && (periodStats.longestBook || periodStats.shortestBook) ? (
            <View style={{ gap: theme.spacing.sm }}>
              <SectionHeader title={t('reading.statsHighlights')} />
              <Card padded={false} style={panel}>
                {periodStats.longestBook ? (
                  <HighlightRow
                    title={t('reading.statsLongestBookTitle')}
                    book={periodStats.longestBook}
                    icon="trending-up"
                    onPress={() => router.push(`/book/${periodStats.longestBook!.id}`)}
                  />
                ) : null}
                {periodStats.longestBook && periodStats.shortestBook ? <Divider inset={theme.spacing.lg} /> : null}
                {periodStats.shortestBook ? (
                  <HighlightRow
                    title={t('reading.statsShortestBookTitle')}
                    book={periodStats.shortestBook}
                    icon="trending-down"
                    onPress={() => router.push(`/book/${periodStats.shortestBook!.id}`)}
                  />
                ) : null}
              </Card>
            </View>
          ) : null}

          {showFinished ? (
            <View style={{ gap: theme.spacing.sm }}>
              <SectionHeader title={t('reading.statsFinishedBooks')} />
              {periodStats.finishedBooks.length === 0 ? (
                <EmptyState icon="checkmark-done-outline" title={t('reading.statsPeriodEmpty')} body={t('reading.statsPeriodEmptyBody')} />
              ) : (
                // A sideways carousel rather than a grid that grows with the
                // period's whole shelf (or scrolls inside the page's own
                // scroll): swiping it never fights the page scroll.
                <FinishedCarousel books={periodStats.finishedBooks} onOpen={(id) => router.push(`/book/${id}`)} />
              )}
            </View>
          ) : null}

          <View style={{ gap: theme.spacing.sm }}>
            <SectionHeader title={t('reading.statsLibrary')} />
            <Card style={panel}>
              <LibraryBreakdown
                total={stats.totals.library}
                totalLabel={t('reading.statsTotalBooks')}
                segments={[
                  { key: 'finished', label: t('status.finished'), count: stats.totals.finished, color: theme.colors.primary },
                  { key: 'reading', label: t('status.reading'), count: stats.totals.reading, color: theme.colors.accent },
                  { key: 'want', label: t('status.want_to_read'), count: stats.totals.wantToRead, color: theme.colors.borderStrong },
                ]}
              />
            </Card>
          </View>

          {stats.ratedCount > 0 ? (
            <View style={{ gap: theme.spacing.sm }}>
              <SectionHeader title={t('reading.statsRatingDistribution')} />
              <Card style={panel}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: theme.spacing.xl }}>
                  <View style={{ alignItems: 'center', gap: 2 }}>
                    <Text variant="display" style={{ fontSize: 40, lineHeight: 46 }}>
                      {stats.avgRating != null ? stats.avgRating.toFixed(1) : '–'}
                    </Text>
                    <Ionicons name="star" size={16} color={theme.colors.accent} />
                    <Text variant="micro" color="textMuted">
                      {t('reading.statsRatedBooks', { count: stats.ratedCount })}
                    </Text>
                  </View>
                  <View style={{ flex: 1, gap: 6 }}>
                    {[5, 4, 3, 2, 1].map((star) => {
                      const count = stats.ratingDistribution[star - 1];
                      return (
                        <View key={star} style={{ flexDirection: 'row', alignItems: 'center', gap: theme.spacing.sm }}>
                          <Text variant="micro" color="textMuted" style={{ width: 10 }}>
                            {star}
                          </Text>
                          <View style={{ flex: 1, height: 8, borderRadius: 4, backgroundColor: theme.colors.surfaceSunken, overflow: 'hidden' }}>
                            <View
                              style={{
                                height: '100%',
                                width: `${(count / maxRatingCount) * 100}%`,
                                borderRadius: 4,
                                backgroundColor: theme.colors.accent,
                              }}
                            />
                          </View>
                          <Text variant="micro" color="textMuted" style={{ width: 20, textAlign: 'right' }}>
                            {count}
                          </Text>
                        </View>
                      );
                    })}
                  </View>
                </View>
              </Card>
            </View>
          ) : null}

          {categoryEntries.length > 0 ? (
            <View style={{ gap: theme.spacing.sm }}>
              <SectionHeader title={t('reading.statsCategories')} />
              <Card style={panel}>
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
            </View>
          ) : null}
    </>
  );

  return (
    <View style={{ flex: 1 }}>
      <BackHeader size={isWide ? 'detail' : 'page'} label={t('reading.tabLabel')} />
      <Screen size={isWide ? 'detail' : 'page'} scroll>
        <View style={{ gap: theme.spacing.xl, paddingBottom: theme.spacing.lg }}>
          <View style={{ flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', gap: theme.spacing.md }}>
            <View style={{ flex: 1, gap: theme.spacing.xs }}>
              <Text variant="display">{t('reading.statsTitle')}</Text>
              <Text variant="body" color="textMuted">
                {t('reading.statsSubtitle')}
              </Text>
            </View>
            <IconButton icon="share-social-outline" label={t('reading.statsShare')} onPress={shareYear} />
          </View>

          <View style={{ gap: theme.spacing.md, maxWidth: isWide ? 440 : undefined }}>
            <PeriodTabs period={period} onSelect={selectPeriod} />

            <View style={{ flexDirection: 'row', alignItems: 'center', gap: theme.spacing.sm }}>
              <IconButton
                icon="chevron-back"
                label={t('reading.statsPrevPeriod')}
                onPress={() => setRefDate((d) => shiftPeriod(period, d, -1))}
              />

              <Pressable
                onPress={period === 'year' ? () => setYearPickerOpen(true) : period === 'month' ? () => setMonthPickerOpen(true) : undefined}
                disabled={period !== 'year' && period !== 'month'}
                accessibilityRole="button"
                style={{ flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, minHeight: 40 }}
              >
                <Text variant="bodyStrong" numberOfLines={1}>
                  {navLabel()}
                </Text>
                {period === 'year' || period === 'month' ? (
                  <Ionicons name="chevron-down" size={14} color={theme.colors.textMuted} />
                ) : null}
              </Pressable>

              <IconButton
                icon="chevron-forward"
                label={t('reading.statsNextPeriod')}
                onPress={() => setRefDate((d) => shiftPeriod(period, d, 1))}
                disabled={isAtLatestPeriod}
              />
            </View>
          </View>

          {/* Phones: one column. Wide windows: the headline numbers, chart and
              tiles on the left; everything about the books and the library on
              the right. */}
          {isWide ? (
            <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: theme.spacing.xl }}>
              <View style={{ flex: 1.15, minWidth: 0, gap: theme.spacing.xl }}>{primaryColumn}</View>
              <View style={{ flex: 1, minWidth: 0, gap: theme.spacing.xl }}>{secondaryColumn}</View>
            </View>
          ) : (
            <>
              {primaryColumn}
              {secondaryColumn}
            </>
          )}
        </View>
      </Screen>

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

/** Day / Week / Month / Year as a pill-shaped segmented control. */
function PeriodTabs({ period, onSelect }: { period: PeriodType; onSelect: (period: PeriodType) => void }) {
  const theme = useTheme();
  const { t } = useI18n();

  const labels: Record<PeriodType, string> = {
    day: t('reading.statsTabDay'),
    week: t('reading.statsTabWeek'),
    month: t('reading.statsTabMonth'),
    year: t('reading.statsTabYear'),
  };

  return (
    <View
      style={{
        flexDirection: 'row',
        backgroundColor: theme.colors.surfaceSunken,
        borderRadius: theme.radius.pill,
        padding: 4,
      }}
    >
      {PERIODS.map((p) => {
        const active = p === period;
        return (
          <Pressable
            key={p}
            onPress={() => onSelect(p)}
            accessibilityRole="button"
            accessibilityState={{ selected: active }}
            style={[
              {
                flex: 1,
                alignItems: 'center',
                justifyContent: 'center',
                paddingVertical: theme.spacing.sm,
                borderRadius: theme.radius.pill,
              },
              active && { backgroundColor: theme.colors.surfaceRaised, ...shadow.card },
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
 * The headline number for the period — pages read — with how many books were
 * finished and how it compares to the period before. Solid brand color, so it
 * is the one thing on the page the eye lands on first.
 */
function HeroCard({
  pages,
  books,
  change,
  label,
  booksLabel,
  vsLabel,
}: {
  pages: number;
  books: number;
  change: number | null;
  label: string;
  booksLabel: string;
  vsLabel: string;
}) {
  const theme = useTheme();
  const ink = theme.colors.textInverted;
  const chipBackground = `${ink}2E`;

  return (
    <View
      style={{
        backgroundColor: theme.colors.primary,
        borderRadius: theme.radius.xl,
        padding: theme.spacing.xl,
        gap: theme.spacing.lg,
        overflow: 'hidden',
        ...shadow.raised,
      }}
    >
      {/* Two soft circles — quiet depth without an image or gradient dependency. */}
      <View
        pointerEvents="none"
        style={{ position: 'absolute', right: -50, top: -60, width: 190, height: 190, borderRadius: 95, backgroundColor: `${ink}14` }}
      />
      <View
        pointerEvents="none"
        style={{ position: 'absolute', right: 50, bottom: -70, width: 140, height: 140, borderRadius: 70, backgroundColor: `${ink}0F` }}
      />

      <View style={{ gap: 2 }}>
        <Text variant="label" style={{ color: ink, opacity: 0.8 }}>
          {label}
        </Text>
        <Text variant="display" style={{ color: ink, fontSize: 52, lineHeight: 58, fontWeight: '800' }}>
          {formatCount(pages)}
        </Text>
      </View>

      <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: theme.spacing.sm }}>
        {books > 0 ? (
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: chipBackground, borderRadius: theme.radius.pill, paddingVertical: 6, paddingHorizontal: 12 }}>
            <Ionicons name="checkmark-done" size={15} color={ink} />
            <Text variant="label" style={{ color: ink }}>
              {booksLabel}
            </Text>
          </View>
        ) : null}
        {change != null ? (
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: chipBackground, borderRadius: theme.radius.pill, paddingVertical: 6, paddingHorizontal: 12 }}>
            <Ionicons name={change > 0 ? 'trending-up' : change < 0 ? 'trending-down' : 'remove'} size={15} color={ink} />
            <Text variant="label" style={{ color: ink }}>
              {`${change > 0 ? '+' : ''}${change}% ${vsLabel}`}
            </Text>
          </View>
        ) : null}
      </View>
    </View>
  );
}

/**
 * Bars you can tap: the tallest one is drawn solid and the rest softer, a
 * tapped one takes over the solid color, and faint gridlines sit behind them
 * so heights read against a scale.
 */
function BarChart({
  buckets,
  values,
  selected,
  onSelect,
  labelFor,
  titleFor,
}: {
  buckets: { bucketStart: Date }[];
  values: number[];
  selected: number | null;
  onSelect: (index: number) => void;
  labelFor: (bucketStart: Date) => string;
  titleFor: (bucketStart: Date) => string;
}) {
  const theme = useTheme();
  const max = Math.max(1, ...values);
  const peak = values.indexOf(Math.max(...values));
  const solidIndex = selected ?? peak;

  return (
    <View style={{ marginTop: theme.spacing.lg }}>
      <View style={{ height: CHART_HEIGHT }}>
        {[0, 0.5, 1].map((fraction) => (
          <View
            key={fraction}
            pointerEvents="none"
            style={{ position: 'absolute', left: 0, right: 0, bottom: fraction * (CHART_HEIGHT - 1), height: 1, backgroundColor: theme.colors.border }}
          />
        ))}
        <View style={{ flexDirection: 'row', alignItems: 'flex-end', height: CHART_HEIGHT, gap: 6 }}>
          {buckets.map((bucket, index) => {
            const value = values[index];
            const isSolid = index === solidIndex && value > 0;
            return (
              <Pressable
                key={index}
                onPress={() => onSelect(index)}
                accessibilityRole="button"
                accessibilityLabel={`${titleFor(bucket.bucketStart)}: ${value}`}
                accessibilityState={{ selected: selected === index }}
                style={{ flex: 1, height: CHART_HEIGHT, justifyContent: 'flex-end', alignItems: 'center' }}
              >
                <View
                  style={{
                    width: '78%',
                    maxWidth: 34,
                    height: value > 0 ? Math.max(8, (value / max) * (CHART_HEIGHT - 4)) : 4,
                    borderTopLeftRadius: 8,
                    borderTopRightRadius: 8,
                    borderBottomLeftRadius: 3,
                    borderBottomRightRadius: 3,
                    backgroundColor: value > 0 ? theme.colors.primary : theme.colors.surfaceSunken,
                    opacity: value > 0 ? (isSolid ? 1 : 0.4) : 1,
                  }}
                />
              </Pressable>
            );
          })}
        </View>
      </View>
      <View style={{ flexDirection: 'row', gap: 6, marginTop: theme.spacing.sm }}>
        {buckets.map((bucket, index) => (
          <View key={index} style={{ flex: 1, alignItems: 'center' }}>
            <Text variant="micro" color={index === solidIndex && values[index] > 0 ? 'text' : 'textSubtle'}>
              {labelFor(bucket.bucketStart)}
            </Text>
          </View>
        ))}
      </View>
    </View>
  );
}

function StatTile({
  icon,
  tone,
  value,
  label,
  note,
}: {
  icon: keyof typeof Ionicons.glyphMap;
  tone: 'primary' | 'accent' | 'warning';
  value: string;
  label: string;
  note?: string;
}) {
  const theme = useTheme();
  const colors = {
    primary: { bg: theme.colors.primarySoft, fg: theme.colors.primaryOnSoft },
    accent: { bg: theme.colors.accentSoft, fg: theme.colors.accent },
    warning: { bg: theme.colors.warningSoft, fg: theme.colors.warning },
  }[tone];

  return (
    <Card style={{ flex: 1, borderRadius: theme.radius.xl, gap: theme.spacing.md, padding: theme.spacing.md }}>
      <View
        style={{
          width: 36,
          height: 36,
          borderRadius: theme.radius.pill,
          backgroundColor: colors.bg,
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        <Ionicons name={icon} size={18} color={colors.fg} />
      </View>
      <View style={{ gap: 2 }}>
        <Text variant="title" numberOfLines={1} style={{ fontSize: 24, lineHeight: 30 }}>
          {value}
        </Text>
        <Text variant="caption" color="textMuted" numberOfLines={2}>
          {label}
        </Text>
        {note ? (
          <Text variant="micro" color="textSubtle" numberOfLines={1}>
            {note}
          </Text>
        ) : null}
      </View>
    </Card>
  );
}

function HighlightRow({
  title,
  book,
  icon,
  onPress,
}: {
  title: string;
  book: BookCard;
  icon: keyof typeof Ionicons.glyphMap;
  onPress: () => void;
}) {
  const theme = useTheme();
  const { t } = useI18n();

  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      style={({ pressed }) => [
        { flexDirection: 'row', alignItems: 'center', gap: theme.spacing.md, padding: theme.spacing.lg },
        pressed && { backgroundColor: theme.colors.surfaceSunken },
      ]}
    >
      <BookCover uri={book.coverUrl} title={book.title} width={44} radius={theme.radius.sm} />
      <View style={{ flex: 1, gap: 2 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
          <Ionicons name={icon} size={13} color={theme.colors.textMuted} />
          <Text variant="micro" color="textMuted">
            {title}
          </Text>
        </View>
        <Text variant="bodyStrong" numberOfLines={1}>
          {book.title}
        </Text>
        {book.authors.length > 0 ? (
          <Text variant="caption" color="textMuted" numberOfLines={1}>
            {formatAuthors(book.authors)}
          </Text>
        ) : null}
      </View>
      <View style={{ backgroundColor: theme.colors.surfaceSunken, borderRadius: theme.radius.pill, paddingHorizontal: 10, paddingVertical: 4 }}>
        <Text variant="micro" color="textMuted">
          {t('reading.statsPagesCount', { count: book.pages })}
        </Text>
      </View>
    </Pressable>
  );
}

/**
 * The finished-books strip. A finger can swipe it, but a mouse wheel only
 * scrolls vertically, so on the web it also gets previous/next arrows (shown
 * only while there is more to see in that direction) and a visible scrollbar.
 */
function FinishedCarousel({ books, onOpen }: { books: LibraryEntry[]; onOpen: (id: string) => void }) {
  const theme = useTheme();
  const ref = useRef<ScrollView>(null);
  const [offset, setOffset] = useState(0);
  const [contentWidth, setContentWidth] = useState(0);
  const [viewWidth, setViewWidth] = useState(0);
  const isWeb = Platform.OS === 'web';

  const canGoBack = offset > 4;
  const canGoForward = offset + viewWidth < contentWidth - 4;

  function scrollBy(direction: 1 | -1) {
    ref.current?.scrollTo({ x: Math.max(0, offset + direction * viewWidth * 0.8), animated: true });
  }

  const arrow = (direction: 1 | -1, visible: boolean) =>
    isWeb && visible ? (
      <Pressable
        onPress={() => scrollBy(direction)}
        accessibilityRole="button"
        style={({ pressed }) => [
          {
            position: 'absolute',
            top: 44,
            [direction === 1 ? 'right' : 'left']: 4,
            width: 36,
            height: 36,
            borderRadius: 18,
            backgroundColor: theme.colors.surfaceRaised,
            borderWidth: 1,
            borderColor: theme.colors.border,
            alignItems: 'center',
            justifyContent: 'center',
            ...shadow.card,
          },
          pressed && { opacity: 0.8 },
        ]}
      >
        <Ionicons name={direction === 1 ? 'chevron-forward' : 'chevron-back'} size={18} color={theme.colors.text} />
      </Pressable>
    ) : null;

  return (
    <View>
      <ScrollView
        ref={ref}
        horizontal
        showsHorizontalScrollIndicator={isWeb}
        scrollEventThrottle={16}
        onScroll={(event) => setOffset(event.nativeEvent.contentOffset.x)}
        onContentSizeChange={(width) => setContentWidth(width)}
        onLayout={(event) => setViewWidth(event.nativeEvent.layout.width)}
        contentContainerStyle={{ gap: theme.spacing.md, paddingRight: theme.spacing.lg, paddingBottom: isWeb ? theme.spacing.sm : 0 }}
      >
        {books.map((entry) => (
          <FinishedTile key={entry.id} entry={entry} onPress={() => onOpen(entry.id)} />
        ))}
      </ScrollView>
      {arrow(-1, canGoBack)}
      {arrow(1, canGoForward)}
    </View>
  );
}

function FinishedTile({ entry, onPress }: { entry: LibraryEntry; onPress: () => void }) {
  const theme = useTheme();
  const { t } = useI18n();

  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      style={({ pressed }) => [{ width: FINISHED_TILE_WIDTH }, pressed && { opacity: 0.6 }]}
    >
      <View>
        <BookCover uri={entry.cover_url} title={entry.title} width={FINISHED_TILE_WIDTH} radius={theme.radius.md} />
        <View
          accessibilityLabel={t('reading.statsFinishedBadge')}
          style={{
            position: 'absolute',
            top: 6,
            right: 6,
            width: 22,
            height: 22,
            borderRadius: 11,
            backgroundColor: theme.colors.success,
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          <Ionicons name="checkmark" size={14} color={theme.colors.textInverted} />
        </View>
      </View>
      <Text variant="caption" numberOfLines={2} style={{ marginTop: 6 }}>
        {entry.title}
      </Text>
    </Pressable>
  );
}

/** One stacked bar for the whole collection, with a legend that says what each color is. */
function LibraryBreakdown({
  total,
  totalLabel,
  segments,
}: {
  total: number;
  totalLabel: string;
  segments: { key: string; label: string; count: number; color: string }[];
}) {
  const theme = useTheme();

  return (
    <View style={{ gap: theme.spacing.lg }}>
      <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: theme.spacing.sm }}>
        <Text variant="display" style={{ fontSize: 36, lineHeight: 42 }}>
          {formatCount(total)}
        </Text>
        <Text variant="body" color="textMuted">
          {totalLabel}
        </Text>
      </View>

      <View style={{ flexDirection: 'row', height: 12, borderRadius: 6, overflow: 'hidden', backgroundColor: theme.colors.surfaceSunken, gap: 2 }}>
        {segments
          .filter((segment) => segment.count > 0)
          .map((segment) => (
            <View key={segment.key} style={{ flex: segment.count, backgroundColor: segment.color }} />
          ))}
      </View>

      <View style={{ gap: theme.spacing.sm }}>
        {segments.map((segment) => (
          <View key={segment.key} style={{ flexDirection: 'row', alignItems: 'center', gap: theme.spacing.sm }}>
            <View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: segment.color }} />
            <Text variant="body" color="textMuted" style={{ flex: 1 }} numberOfLines={1}>
              {segment.label}
            </Text>
            <Text variant="bodyStrong">{segment.count}</Text>
            <Text variant="caption" color="textSubtle" style={{ width: 40, textAlign: 'right' }}>
              {total > 0 ? `${Math.round((segment.count / total) * 100)}%` : '0%'}
            </Text>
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
