import { computeStreak, computePeriodStats, percentChange, type BookCard } from '@/lib/readingStats';
import { minutesInRange, type MinutesLog } from '@/features/reading/readingMinutesCalc';
import type { LibraryEntry } from '@/types/database';

/**
 * "Your year in Shelfiee": everything the year-end story shows, worked out from
 * data the app already has (the library, the reading-activity dates, the pages
 * log, the timer minutes kept on this device). Pure, so it is easy to test; the
 * screens only draw it.
 */

export type PersonaKey = 'steady' | 'marathon' | 'sprinter' | 'explorer' | 'bookworm';

export type YearBook = { id: string; title: string; authors: string[]; coverUrl: string | null };

export type YearReview = {
  year: number;
  booksFinished: number;
  previousBooks: number;
  /** Whole percent against last year; null with no last year to compare. */
  booksChange: number | null;
  pagesRead: number;
  previousPages: number;
  /** Height of this year's pages stacked on top of each other, in centimetres (about 0.1 mm a sheet). */
  stackCm: number;
  avgPagesPerDay: number;
  /** Minutes read with the timer (kept on this device). */
  minutes: number;
  /** Roughly how many two-hour films that is. */
  films: number;
  activeDays: number;
  longestStreak: number;
  /** One entry per calendar month, 0 = January. */
  months: { month: number; books: number; pages: number }[];
  bestMonth: { month: number; books: number; pages: number } | null;
  topAuthor: { name: string; books: number; list: YearBook[] } | null;
  /** The year's finished books in the order they were finished (latest 12), for the covers row. */
  shelf: YearBook[];
  /** Every day this year with reading activity (yyyy-MM-dd), for the heat map. */
  activeDates: string[];
  /** Up to three most-read categories, with their share of all categorised books (whole percent). */
  categories: { id: string; count: number; percent: number }[];
  categoryKinds: number;
  longest: (YearBook & { pages: number }) | null;
  shortest: (YearBook & { pages: number }) | null;
  fastest: (YearBook & { days: number }) | null;
  bestRead: (YearBook & { rating: number }) | null;
  avgRating: number | null;
  first: (YearBook & { date: string }) | null;
  last: (YearBook & { date: string }) | null;
  persona: PersonaKey;
};

const book = (entry: LibraryEntry): YearBook => ({
  id: entry.id,
  title: entry.title,
  authors: entry.authors,
  coverUrl: entry.cover_url,
});

export function personaFor(input: {
  booksFinished: number;
  avgPagesPerBook: number;
  activeDays: number;
  longestStreak: number;
  categoryKinds: number;
}): PersonaKey {
  if (input.longestStreak >= 30 || input.activeDays >= 150) return 'steady';
  if (input.booksFinished >= 3 && input.avgPagesPerBook >= 450) return 'marathon';
  if (input.booksFinished >= 20 && input.avgPagesPerBook > 0 && input.avgPagesPerBook < 300) return 'sprinter';
  if (input.categoryKinds >= 5) return 'explorer';
  return 'bookworm';
}

function daysBetween(from: string, to: string): number {
  const a = Date.parse(`${from.slice(0, 10)}T00:00:00Z`);
  const b = Date.parse(`${to.slice(0, 10)}T00:00:00Z`);
  return Math.max(1, Math.round((b - a) / 86_400_000));
}

export function computeYearReview(input: {
  library: LibraryEntry[];
  year: number;
  pagesLog: { date: string; pages: number }[];
  activityDates: string[];
  minutesLog: MinutesLog;
  /** Category id -> number of this year's finished books carrying it. */
  categoryCounts?: Record<string, number>;
}): YearReview {
  const { library, year, pagesLog, activityDates, minutesLog, categoryCounts = {} } = input;
  const prefix = `${year}-`;

  const finished = library
    .filter((entry) => entry.reading_status === 'finished' && entry.date_finished?.startsWith(prefix))
    .sort((a, b) => a.date_finished!.localeCompare(b.date_finished!));

  const stats = computePeriodStats(library, 'year', new Date(year, 6, 1), pagesLog);
  const previous = computePeriodStats(library, 'year', new Date(year - 1, 6, 1), pagesLog);

  const months = Array.from({ length: 12 }, (_, month) => ({
    month,
    books: stats.chart[month]?.books ?? 0,
    pages: stats.chart[month]?.pages ?? 0,
  }));
  const bestMonth = months.reduce<YearReview['bestMonth']>((best, m) => {
    if (m.books === 0 && m.pages === 0) return best;
    if (!best || m.books > best.books || (m.books === best.books && m.pages > best.pages)) return m;
    return best;
  }, null);

  // Most-read author: counted by the first author, case-insensitively.
  const byAuthor = new Map<string, { name: string; books: number; pages: number; list: YearBook[] }>();
  for (const entry of finished) {
    const name = entry.authors[0]?.trim();
    if (!name) continue;
    const key = name.toLowerCase();
    const row = byAuthor.get(key) ?? { name, books: 0, pages: 0, list: [] };
    row.list.push(book(entry));
    row.books += 1;
    row.pages += entry.page_count ?? 0;
    byAuthor.set(key, row);
  }
  const topAuthorRow = [...byAuthor.values()].sort((a, b) => b.books - a.books || b.pages - a.pages)[0];
  const topAuthor = topAuthorRow && topAuthorRow.books >= 2 ? { name: topAuthorRow.name, books: topAuthorRow.books, list: topAuthorRow.list } : null;

  const categoryRows = Object.entries(categoryCounts)
    .filter(([, count]) => count > 0)
    .sort((a, b) => b[1] - a[1]);
  const categoryTotal = categoryRows.reduce((sum, [, count]) => sum + count, 0);
  const categories = categoryRows.slice(0, 3).map(([id, count]) => ({ id, count, percent: Math.round((count / categoryTotal) * 100) }));

  const card = (entry: BookCard | null) => (entry ? { id: entry.id, title: entry.title, authors: entry.authors, coverUrl: entry.coverUrl, pages: entry.pages } : null);

  let fastest: YearReview['fastest'] = null;
  for (const entry of finished) {
    if (!entry.date_started) continue;
    const days = daysBetween(entry.date_started, entry.date_finished!);
    if (!fastest || days < fastest.days) fastest = { ...book(entry), days };
  }

  const rated = finished.filter((entry) => entry.rating != null);
  const bestRated = [...rated].sort((a, b) => (b.rating ?? 0) - (a.rating ?? 0) || (b.page_count ?? 0) - (a.page_count ?? 0))[0];

  const yearDates = activityDates.map((d) => d.slice(0, 10)).filter((d) => d.startsWith(prefix));
  const uniqueDates = [...new Set(yearDates)].sort();
  const activeDays = uniqueDates.length;
  const longestStreak = computeStreak(yearDates).longest;

  const minutes = minutesInRange(minutesLog, new Date(year, 0, 1), new Date(year, 11, 31));
  const isLeap = (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
  const daysInYear = isLeap ? 366 : 365;
  const today = new Date();
  const elapsedDays = today.getFullYear() === year ? Math.max(1, Math.ceil((today.getTime() - new Date(year, 0, 1).getTime()) / 86_400_000)) : daysInYear;

  const avgPagesPerBook = finished.length ? finished.reduce((sum, e) => sum + (e.page_count ?? 0), 0) / finished.length : 0;

  return {
    year,
    booksFinished: stats.booksFinished,
    previousBooks: previous.booksFinished,
    booksChange: percentChange(stats.booksFinished, previous.booksFinished),
    pagesRead: stats.pagesRead,
    previousPages: previous.pagesRead,
    stackCm: Math.round((stats.pagesRead / 200) * 10) / 10,
    avgPagesPerDay: Math.round(stats.pagesRead / elapsedDays),
    minutes,
    films: Math.floor(minutes / 120),
    activeDays,
    activeDates: uniqueDates,
    longestStreak,
    months,
    bestMonth,
    topAuthor,
    shelf: finished.slice(-12).map(book),
    categories,
    categoryKinds: categoryRows.length,
    longest: card(stats.longestBook),
    shortest: card(stats.shortestBook),
    fastest,
    bestRead: bestRated ? { ...book(bestRated), rating: bestRated.rating! } : null,
    avgRating: stats.avgRating,
    first: finished[0] ? { ...book(finished[0]), date: finished[0].date_finished! } : null,
    last: finished.length > 1 ? { ...book(finished[finished.length - 1]), date: finished[finished.length - 1].date_finished! } : null,
    persona: personaFor({
      booksFinished: stats.booksFinished,
      avgPagesPerBook,
      activeDays,
      longestStreak,
      categoryKinds: categoryRows.length,
    }),
  };
}

/** The year the story opens on by default: in January it is still last year's. */
export function defaultReviewYear(now: Date = new Date()): number {
  return now.getMonth() === 0 ? now.getFullYear() - 1 : now.getFullYear();
}

/** The year whose review to offer: the default one, or this year when the default has no finished books. */
export function reviewYearToOffer(library: LibraryEntry[], now: Date = new Date()): number | null {
  const has = (year: number) => library.some((entry) => entry.reading_status === 'finished' && entry.date_finished?.startsWith(`${year}-`));
  const candidates = [defaultReviewYear(now), now.getFullYear()];
  return candidates.find(has) ?? null;
}
