// One import per function — see lib/format.ts for why.
import { addDays } from 'date-fns/addDays';
import { addMonths } from 'date-fns/addMonths';
import { addWeeks } from 'date-fns/addWeeks';
import { addYears } from 'date-fns/addYears';
import { eachDayOfInterval } from 'date-fns/eachDayOfInterval';
import { eachMonthOfInterval } from 'date-fns/eachMonthOfInterval';
import { eachWeekOfInterval } from 'date-fns/eachWeekOfInterval';
import { eachYearOfInterval } from 'date-fns/eachYearOfInterval';
import { endOfDay } from 'date-fns/endOfDay';
import { endOfMonth } from 'date-fns/endOfMonth';
import { endOfWeek } from 'date-fns/endOfWeek';
import { endOfYear } from 'date-fns/endOfYear';
import { format } from 'date-fns/format';
import { isWithinInterval } from 'date-fns/isWithinInterval';
import { max as maxDate } from 'date-fns/max';
import { min as minDate } from 'date-fns/min';
import { startOfDay } from 'date-fns/startOfDay';
import { startOfMonth } from 'date-fns/startOfMonth';
import { startOfWeek } from 'date-fns/startOfWeek';
import { startOfYear } from 'date-fns/startOfYear';

import type { LibraryEntry } from '@/types/database';

export type BookRef = { id: string; title: string };

export type ReadingStats = {
  totals: { library: number; reading: number; wantToRead: number; finished: number };
  finished: { week: number; month: number; year: number };
  pagesRead: number;
  /** Not shown on the page itself — only feeds the "share my year" summary. */
  avgRating: number | null;
  ratedCount: number;
  /** Index 0 = one-star count, ... index 4 = five-star count. */
  ratingDistribution: [number, number, number, number, number];
  longestBook: (BookRef & { pages: number }) | null;
  shortestBook: (BookRef & { pages: number }) | null;
  fastestFinish: (BookRef & { days: number }) | null;
};

/**
 * Pages already read in books that aren't finished yet — the page the reader
 * is on, capped at the book's total when that's known. Counted so the pages
 * tile moves while a book is being read, not only on the day it's finished.
 */
function inProgressPages(library: LibraryEntry[]): number {
  return library
    .filter((entry) => entry.reading_status === 'reading' && entry.current_page)
    .reduce((sum, entry) => {
      const page = entry.current_page ?? 0;
      return sum + (entry.page_count ? Math.min(page, entry.page_count) : page);
    }, 0);
}

/**
 * Every number on the stats page (streak excepted — see readingActivity.ts,
 * it needs its own query), computed client-side from the already-cached
 * library (useLibrary()) rather than a new query — same reasoning as
 * (tabs)/index.tsx's own in-progress list: a personal library is small
 * enough to hold in cache, so there's no round trip this needs to wait on.
 */
export function computeReadingStats(library: LibraryEntry[]): ReadingStats {
  const now = new Date();
  const weekStart = startOfWeek(now, { weekStartsOn: 1 });
  const monthStart = startOfMonth(now);
  const yearStart = startOfYear(now);

  const finishedEntries = library.filter((entry) => entry.reading_status === 'finished' && entry.date_finished);
  const finishedDates = finishedEntries.map((entry) => new Date(entry.date_finished!));

  const countSince = (start: Date) => finishedDates.filter((date) => isWithinInterval(date, { start, end: now })).length;

  const pagesRead = finishedEntries.reduce((sum, entry) => sum + (entry.page_count ?? 0), 0) + inProgressPages(library);

  const ratedEntries = finishedEntries.filter((entry) => entry.rating != null);
  const avgRating = ratedEntries.length
    ? ratedEntries.reduce((sum, entry) => sum + (entry.rating ?? 0), 0) / ratedEntries.length
    : null;

  const ratingDistribution: [number, number, number, number, number] = [0, 0, 0, 0, 0];
  for (const entry of ratedEntries) {
    const star = Math.min(5, Math.max(1, entry.rating!));
    ratingDistribution[star - 1] += 1;
  }

  let longestBook: (BookRef & { pages: number }) | null = null;
  let shortestBook: (BookRef & { pages: number }) | null = null;
  for (const entry of finishedEntries) {
    if (!entry.page_count) continue;
    if (!longestBook || entry.page_count > longestBook.pages) {
      longestBook = { id: entry.id, title: entry.title, pages: entry.page_count };
    }
    if (!shortestBook || entry.page_count < shortestBook.pages) {
      shortestBook = { id: entry.id, title: entry.title, pages: entry.page_count };
    }
  }

  // A same-day finish (0 days between start and finish) isn't a meaningful
  // "fastest" to show off — usually just means the whole book was logged at
  // once rather than actually read in under a day — so it's excluded rather
  // than always winning "fastest finish" by construction.
  let fastestFinish: (BookRef & { days: number }) | null = null;
  for (const entry of finishedEntries) {
    if (!entry.date_started || !entry.date_finished) continue;
    const days = Math.round((new Date(entry.date_finished).getTime() - new Date(entry.date_started).getTime()) / 86_400_000);
    if (days > 0 && (!fastestFinish || days < fastestFinish.days)) {
      fastestFinish = { id: entry.id, title: entry.title, days };
    }
  }

  return {
    totals: {
      library: library.length,
      reading: library.filter((entry) => entry.reading_status === 'reading').length,
      wantToRead: library.filter((entry) => entry.reading_status === 'want_to_read').length,
      finished: finishedEntries.length,
    },
    finished: {
      week: countSince(weekStart),
      month: countSince(monthStart),
      year: countSince(yearStart),
    },
    pagesRead,
    avgRating,
    ratedCount: ratedEntries.length,
    ratingDistribution,
    longestBook,
    shortestBook,
    fastestFinish,
  };
}

/** 'all' is everything so far: one bar per year. */
export type PeriodType = 'day' | 'week' | 'month' | 'year' | 'all';

export type BookCard = BookRef & { pages: number; coverUrl: string | null; authors: string[] };

export type PeriodStats = {
  start: Date;
  end: Date;
  booksFinished: number;
  pagesRead: number;
  avgRating: number | null;
  longestBook: BookCard | null;
  shortestBook: BookCard | null;
  /** Pages read and books finished per bucket (the page picks which to draw). Empty for 'day' — a single bucket isn't a chart. Bucket boundaries
   *  vary by period (a day, for 'week'/'month'; a month, for 'year') —
   *  the caller picks the axis label per period. */
  chart: { bucketStart: Date; pages: number; books: number }[];
  /** Finished within [start, end], newest first. */
  finishedBooks: LibraryEntry[];
};

/** Moves a period's reference date by one whole period, for the stats page's prev/next controls. */
export function shiftPeriod(period: PeriodType, referenceDate: Date, direction: 1 | -1): Date {
  switch (period) {
    case 'day':
      return addDays(referenceDate, direction);
    case 'week':
      return addWeeks(referenceDate, direction);
    case 'month':
      return addMonths(referenceDate, direction);
    case 'year':
      return addYears(referenceDate, direction);
    case 'all':
      return referenceDate;
  }
}

function periodBounds(period: PeriodType, referenceDate: Date, earliest: Date): { start: Date; end: Date } {
  switch (period) {
    case 'day':
      return { start: startOfDay(referenceDate), end: endOfDay(referenceDate) };
    case 'week':
      return { start: startOfWeek(referenceDate, { weekStartsOn: 1 }), end: endOfWeek(referenceDate, { weekStartsOn: 1 }) };
    case 'month':
      return { start: startOfMonth(referenceDate), end: endOfMonth(referenceDate) };
    case 'year':
      return { start: startOfYear(referenceDate), end: endOfYear(referenceDate) };
    case 'all':
      return { start: startOfYear(earliest), end: endOfDay(new Date()) };
  }
}

/**
 * Same numbers as computeReadingStats, but scoped to a single browsable
 * period (day/week/month/year, any reference date) instead of always "now"
 * — powers the stats page's period tabs + prev/next/picker navigation.
 * Deliberately a separate function rather than a generalization of
 * computeReadingStats: that one also computes the streak-adjacent "week/
 * month/year/all-time so far" numbers the goal and mini-tiles still use as
 * fixed, always-current reference points regardless of which period is
 * being browsed — conflating the two would make those tiles wrongly track
 * whatever period is on screen.
 */
export function computePeriodStats(
  library: LibraryEntry[],
  period: PeriodType,
  referenceDate: Date,
  pagesLog: { date: string; pages: number }[] = []
): PeriodStats {
  // Where "all" begins: the first finished book or logged page, else this year.
  const firstDates = [
    ...library.filter((entry) => entry.date_finished).map((entry) => entry.date_finished as string),
    ...pagesLog.map((entry) => entry.date),
  ].sort();
  const earliest = firstDates.length > 0 ? new Date(`${firstDates[0].slice(0, 10)}T12:00:00`) : referenceDate;
  const { start, end } = periodBounds(period, referenceDate, earliest);

  const finishedBooks = library
    .filter((entry) => entry.reading_status === 'finished' && entry.date_finished)
    .filter((entry) => isWithinInterval(new Date(entry.date_finished!), { start, end }))
    .sort((a, b) => b.date_finished!.localeCompare(a.date_finished!));

  // Pages logged day by day (0039_reading_pages_log.sql) cover reading since
  // that log started, including books that aren't finished. Before it started
  // there is nothing logged, so those days keep counting a finished book's
  // pages on the day it was finished, as they always did.
  const startKey = format(start, 'yyyy-MM-dd');
  const endKey = format(end, 'yyyy-MM-dd');
  const loggedPages = pagesLog
    .filter((entry) => entry.date >= startKey && entry.date <= endKey)
    .reduce((sum, entry) => sum + entry.pages, 0);
  const firstLoggedDate = pagesLog.reduce<string | null>(
    (first, entry) => (first === null || entry.date < first ? entry.date : first),
    null
  );
  const legacyPages = finishedBooks
    .filter((entry) => firstLoggedDate === null || entry.date_finished! < firstLoggedDate)
    .reduce((sum, entry) => sum + (entry.page_count ?? 0), 0);
  const pagesRead = loggedPages + legacyPages;

  const ratedBooks = finishedBooks.filter((entry) => entry.rating != null);
  const avgRating = ratedBooks.length
    ? ratedBooks.reduce((sum, entry) => sum + (entry.rating ?? 0), 0) / ratedBooks.length
    : null;

  let longestBook: BookCard | null = null;
  let shortestBook: BookCard | null = null;
  for (const entry of finishedBooks) {
    if (!entry.page_count) continue;
    const card: BookCard = { id: entry.id, title: entry.title, pages: entry.page_count, coverUrl: entry.cover_url, authors: entry.authors };
    if (!longestBook || entry.page_count > longestBook.pages) longestBook = card;
    if (!shortestBook || entry.page_count < shortestBook.pages) shortestBook = card;
  }

  // Pages in one chart bucket: what was logged on those days, plus (before the
  // log started) the finished books' pages on their finish day — the same rule
  // as pagesRead above, just cut into smaller ranges. Compared as plain
  // YYYY-MM-DD keys so a date column never shifts across a day boundary.
  const pagesBetween = (bucketStart: Date, bucketEnd: Date) => {
    const from = format(bucketStart, 'yyyy-MM-dd');
    const to = format(bucketEnd, 'yyyy-MM-dd');
    const logged = pagesLog.filter((entry) => entry.date >= from && entry.date <= to).reduce((sum, entry) => sum + entry.pages, 0);
    const legacy = finishedBooks
      .filter((entry) => entry.date_finished! >= from && entry.date_finished! <= to)
      .filter((entry) => firstLoggedDate === null || entry.date_finished! < firstLoggedDate)
      .reduce((sum, entry) => sum + (entry.page_count ?? 0), 0);
    return logged + legacy;
  };

  const booksBetween = (bucketStart: Date, bucketEnd: Date) => {
    const from = format(bucketStart, 'yyyy-MM-dd');
    const to = format(bucketEnd, 'yyyy-MM-dd');
    return finishedBooks.filter((entry) => entry.date_finished! >= from && entry.date_finished! <= to).length;
  };

  const bucket = (bucketStart: Date, from: Date, to: Date) => ({
    bucketStart,
    pages: pagesBetween(from, to),
    books: booksBetween(from, to),
  });

  const chart: { bucketStart: Date; pages: number; books: number }[] =
    period === 'day'
      ? []
      : period === 'week'
        ? eachDayOfInterval({ start, end }).map((day) => bucket(day, startOfDay(day), endOfDay(day)))
        : period === 'month'
          ? eachWeekOfInterval({ start, end }, { weekStartsOn: 1 }).map((weekStart) =>
              bucket(weekStart, maxDate([weekStart, start]), minDate([endOfWeek(weekStart, { weekStartsOn: 1 }), end]))
            )
          : period === 'year'
            ? eachMonthOfInterval({ start, end }).map((monthStart) =>
                bucket(monthStart, startOfMonth(monthStart), endOfMonth(monthStart))
              )
            : eachYearOfInterval({ start, end }).map((yearStart) => bucket(yearStart, startOfYear(yearStart), endOfYear(yearStart)));

  return { start, end, booksFinished: finishedBooks.length, pagesRead, avgRating, longestBook, shortestBook, chart, finishedBooks };
}

export type Streak = { current: number; longest: number };

/**
 * Current and longest consecutive-day streaks from a list of days ("YYYY-MM-DD",
 * local dates) on which the person read: a day counts when they updated their
 * progress or read with the timer (see useStreak). "Current" counts backward
 * from today, but doesn't reset to 0 just because today hasn't happened yet:
 * reading yesterday and not having opened the app *yet* today is still an
 * active streak, the same way Duolingo's own streak doesn't lapse at midnight,
 * only once a full day is skipped.
 */
export function computeStreak(activityDates: string[], now: Date = new Date()): Streak {
  const days = new Set(activityDates.map((d) => d.slice(0, 10)));
  if (days.size === 0) return { current: 0, longest: 0 };

  const pad = (n: number) => String(n).padStart(2, '0');
  // Today as the reader's own calendar day, not the UTC one.
  const todayKey = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
  // Plain date arithmetic on the keys themselves, so time zones never shift a day.
  const shiftKey = (key: string, n: number) => new Date(Date.parse(`${key}T00:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);

  let current = 0;
  let cursor = days.has(todayKey) ? todayKey : shiftKey(todayKey, -1);
  while (days.has(cursor)) {
    current += 1;
    cursor = shiftKey(cursor, -1);
  }

  const sorted = [...days].sort();
  let longest = 0;
  let run = 0;
  let previous: string | null = null;
  for (const key of sorted) {
    run = previous && shiftKey(previous, 1) === key ? run + 1 : 1;
    longest = Math.max(longest, run);
    previous = key;
  }

  return { current, longest };
}

/**
 * How much `current` moved against `previous`, as a whole percent — the
 * "+12% vs previous period" chip on the stats page. Null when there is
 * nothing to compare against (previous is 0), rather than a meaningless
 * infinite percentage.
 */
export function percentChange(current: number, previous: number): number | null {
  if (previous <= 0) return null;
  return Math.round(((current - previous) / previous) * 100);
}
