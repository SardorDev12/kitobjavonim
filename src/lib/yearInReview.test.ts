import { describe, expect, it } from 'vitest';

import { computeYearReview, defaultReviewYear, personaFor, reviewYearToOffer } from './yearInReview';
import type { LibraryEntry } from '@/types/database';

function entry(partial: Partial<LibraryEntry> & { id: string }): LibraryEntry {
  return {
    user_id: 'u',
    reading_status: 'finished',
    condition: null,
    rating: null,
    review: null,
    notes: null,
    date_added: '2026-01-01',
    date_finished: null,
    availability_type: 'private',
    listed_at: null,
    exchange_preferences: null,
    sale_price: null,
    sale_currency: 'UZS',
    price_negotiable: false,
    sale_description: null,
    shelf_note: null,
    updated_at: '2026-01-01',
    title: partial.id,
    subtitle: null,
    authors: [],
    cover_url: null,
    isbn13: null,
    publisher: null,
    publication_year: null,
    language: null,
    page_count: 300,
    description: null,
    household_id: null,
    added_by_name: null,
    added_by_avatar_url: null,
    date_started: null,
    current_page: null,
    progress_percent: null,
    ...partial,
  } as LibraryEntry;
}

describe('computeYearReview', () => {
  const library = [
    entry({ id: 'a', date_finished: '2026-03-10', date_started: '2026-03-01', authors: ['Pirimqul Qodirov'], page_count: 351, rating: 5 }),
    entry({ id: 'b', date_finished: '2026-03-20', authors: ['Pirimqul Qodirov'], page_count: 200, rating: 4 }),
    entry({ id: 'c', date_finished: '2026-07-02', date_started: '2026-07-01', authors: ['Cho‘lpon'], page_count: 120 }),
    entry({ id: 'd', date_finished: '2025-05-05', page_count: 300 }),
    entry({ id: 'e', reading_status: 'reading' }),
  ];
  const review = computeYearReview({
    library,
    year: 2026,
    pagesLog: [],
    activityDates: ['2026-03-01', '2026-03-02', '2026-03-03', '2026-07-01'],
    minutesLog: { '2026-03-01': 30, '2026-03-02': 90, '2025-12-31': 500 },
    categoryCounts: { fiction: 3, history: 1 },
  });

  it('counts the year’s finished books and compares with last year', () => {
    expect(review.booksFinished).toBe(3);
    expect(review.previousBooks).toBe(1);
    expect(review.booksChange).toBe(200);
    expect(review.pagesRead).toBe(671);
  });

  it('finds the busiest month, the top author and the extremes', () => {
    expect(review.bestMonth?.month).toBe(2);
    expect(review.topAuthor).toEqual({ name: 'Pirimqul Qodirov', books: 2, list: [expect.objectContaining({ id: 'a' }), expect.objectContaining({ id: 'b' })] });
    expect(review.longest?.title).toBe('a');
    expect(review.shortest?.title).toBe('c');
    expect(review.fastest?.title).toBe('c');
    expect(review.fastest?.days).toBe(1);
    expect(review.bestRead?.title).toBe('a');
    expect(review.first?.title).toBe('a');
    expect(review.last?.title).toBe('c');
  });

  it('uses only this year’s activity and minutes', () => {
    expect(review.activeDays).toBe(4);
    expect(review.longestStreak).toBe(3);
    expect(review.minutes).toBe(120);
    expect(review.films).toBe(1);
  });

  it('works out category shares', () => {
    expect(review.categories).toEqual([
      { id: 'fiction', count: 3, percent: 75 },
      { id: 'history', count: 1, percent: 25 },
    ]);
  });

  it('has no top author unless someone was read twice', () => {
    const single = computeYearReview({ library: [library[2]], year: 2026, pagesLog: [], activityDates: [], minutesLog: {} });
    expect(single.topAuthor).toBeNull();
    expect(single.last).toBeNull();
  });
});

describe('personaFor', () => {
  const base = { booksFinished: 10, avgPagesPerBook: 320, activeDays: 20, longestStreak: 3, categoryKinds: 2 };
  it('picks a reader type from the year', () => {
    expect(personaFor({ ...base, longestStreak: 40 })).toBe('steady');
    expect(personaFor({ ...base, avgPagesPerBook: 520 })).toBe('marathon');
    expect(personaFor({ ...base, booksFinished: 25, avgPagesPerBook: 200 })).toBe('sprinter');
    expect(personaFor({ ...base, categoryKinds: 6 })).toBe('explorer');
    expect(personaFor(base)).toBe('bookworm');
  });
});

describe('which year to offer', () => {
  const lib = [entry({ id: 'x', date_finished: '2025-11-01' }), entry({ id: 'y', date_finished: '2026-02-01' })];
  it('is last year in January and this year otherwise', () => {
    expect(defaultReviewYear(new Date(2026, 0, 10))).toBe(2025);
    expect(defaultReviewYear(new Date(2026, 11, 10))).toBe(2026);
  });
  it('falls back to this year when the default has no finished books', () => {
    expect(reviewYearToOffer(lib, new Date(2026, 0, 10))).toBe(2025);
    expect(reviewYearToOffer([lib[1]], new Date(2026, 0, 10))).toBe(2026);
    expect(reviewYearToOffer([], new Date(2026, 5, 10))).toBeNull();
  });
});
