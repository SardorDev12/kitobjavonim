// One import per function (and per locale): the "date-fns" package root pulls in
// the whole library (about 1.5 MB of source) because the web bundler can't
// drop what isn't used, whereas these bring in only what this app calls.
import { format } from 'date-fns/format';
import { enUS } from 'date-fns/locale/en-US';
import { ru as ruDate } from 'date-fns/locale/ru';
import { uz as uzDate } from 'date-fns/locale/uz';
import { parseISO } from 'date-fns/parseISO';

import type { Locale } from './i18n';

const dateLocales = { uz: uzDate, ru: ruDate, en: enUS } as const;

/** Currency is stored per-row, but in practice everything is UZS at launch. */
const currencySuffix: Record<Locale, string> = {
  uz: 'soʻm',
  ru: 'сум',
  en: 'UZS',
};

/**
 * Groups thousands with a non-breaking space: 85000 → "85 000 soʻm".
 *
 * Done by hand rather than with Intl.NumberFormat because Hermes builds vary in
 * how much ICU data they carry, and a price silently rendering as "85000" on
 * some Android devices is worse than a few lines of formatting code.
 */
export function formatPrice(
  amount: number | string | null | undefined,
  locale: Locale,
  currency = 'UZS'
): string {
  if (amount === null || amount === undefined || amount === '') return '';

  const value = typeof amount === 'string' ? Number(amount) : amount;
  if (!Number.isFinite(value)) return '';

  const whole = Math.round(value);
  const grouped = String(whole).replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
  const suffix = currency === 'UZS' ? currencySuffix[locale] : currency;

  return `${grouped} ${suffix}`;
}

/** Strips grouping characters so a typed price can be parsed back to a number. */
export function parsePriceInput(input: string): number | null {
  const digits = input.replace(/[^\d]/g, '');
  if (!digits) return null;
  const value = Number(digits);
  return Number.isFinite(value) ? value : null;
}

export function formatDate(value: string | Date | null | undefined, locale: Locale): string {
  if (!value) return '';
  const date = typeof value === 'string' ? parseISO(value) : value;
  if (Number.isNaN(date.getTime())) return '';
  return format(date, 'd MMM yyyy', { locale: dateLocales[locale] });
}

export function formatMonthYear(value: string | Date | null | undefined, locale: Locale): string {
  if (!value) return '';
  const date = typeof value === 'string' ? parseISO(value) : value;
  if (Number.isNaN(date.getTime())) return '';
  return format(date, 'LLLL yyyy', { locale: dateLocales[locale] });
}

/** Short month label ("Sen", "Sep") — the stats page's monthly chart axis. */
/** Month name alone: "mart", "March", "март". */
export function formatMonthName(value: Date, locale: Locale): string {
  return format(value, 'LLLL', { locale: dateLocales[locale] });
}

export function formatMonthShort(value: Date, locale: Locale): string {
  return format(value, 'LLL', { locale: dateLocales[locale] });
}

/** Single-letter weekday label ("D", "S") — the stats page's weekly chart axis. */
export function formatWeekdayNarrow(value: Date, locale: Locale): string {
  return format(value, 'EEEEE', { locale: dateLocales[locale] });
}

/** "22–28 Sep 2026" (or "28 Sep – 4 Okt 2026" across a month boundary) — the stats page's week picker label. */
export function formatWeekRange(start: Date, end: Date, locale: Locale): string {
  const opts = { locale: dateLocales[locale] };
  const sameMonth = start.getMonth() === end.getMonth() && start.getFullYear() === end.getFullYear();
  const startLabel = format(start, sameMonth ? 'd' : 'd MMM', opts);
  return `${startLabel}–${format(end, 'd MMM yyyy', opts)}`;
}

/** Reference tables carry one column per language; pick the right one. */
export function localizedName(
  row: { name_uz: string; name_ru: string; name_en: string } | null | undefined,
  locale: Locale
): string {
  if (!row) return '';
  return locale === 'ru' ? row.name_ru : locale === 'en' ? row.name_en : row.name_uz;
}

export function formatAuthors(authors: string[] | null | undefined): string {
  if (!authors || authors.length === 0) return '';
  if (authors.length <= 2) return authors.join(', ');
  return `${authors[0]} +${authors.length - 1}`;
}

/** ISBN-13 with the conventional hyphenation dropped, for display and lookup. */
export function normalizeIsbn(raw: string): string {
  return raw.replace(/[^0-9Xx]/g, '').toUpperCase();
}

/**
 * Turns the comma-separated Authors field into a clean list: each name
 * trimmed, internal runs of whitespace collapsed to one space (stray
 * double-spacing is the one formatting slip AuthorsField's suggestions
 * can't prevent, since it can't see what someone free-types), empty
 * segments dropped, and exact case-insensitive repeats removed — picking
 * the same suggested name twice, or typing one that only differs from an
 * earlier segment by case, shouldn't produce two entries on one book.
 */
export function parseAuthors(raw: string): string[] {
  const seen = new Set<string>();
  const authors: string[] = [];

  for (const segment of raw.split(',')) {
    const name = segment.trim().replace(/\s+/g, ' ');
    if (!name) continue;
    const key = name.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    authors.push(name);
  }

  return authors;
}

export function isValidIsbn(raw: string): boolean {
  const isbn = normalizeIsbn(raw);

  if (isbn.length === 13) {
    if (!/^\d{13}$/.test(isbn)) return false;
    const sum = isbn
      .split('')
      .slice(0, 12)
      .reduce((acc, digit, i) => acc + Number(digit) * (i % 2 === 0 ? 1 : 3), 0);
    return (10 - (sum % 10)) % 10 === Number(isbn[12]);
  }

  if (isbn.length === 10) {
    if (!/^\d{9}[\dX]$/.test(isbn)) return false;
    const sum = isbn
      .split('')
      .reduce((acc, char, i) => acc + (char === 'X' ? 10 : Number(char)) * (10 - i), 0);
    return sum % 11 === 0;
  }

  return false;
}

/**
 * Lowercases text for searching and treats every apostrophe-like character
 * (' ’ ‘ ʻ ʼ ` ´) as the same one, so typing "o'zbek" on a keyboard finds
 * "Oʻzbek" or "O’zbek" however the book was entered. Only for comparing —
 * never stored or shown.
 */
export function foldForSearch(text: string): string {
  return text.toLowerCase().replace(/['’‘ʻʼ`´]/g, "'");
}

/** Reading progress as a 0-100 whole number: page-based when the total is known, else the older percent field. */
export function readingPercent(entry: { page_count: number | null; current_page: number | null; progress_percent: number | null }): number | null {
  const raw = entry.page_count && entry.current_page ? Math.round((entry.current_page / entry.page_count) * 100) : entry.progress_percent;
  return raw == null ? null : Math.max(0, Math.min(100, raw));
}
