import { describe, expect, it } from 'vitest';

import {
  foldForSearch,
  formatAuthors,
  formatPrice,
  formatWeekRange,
  isValidIsbn,
  normalizeIsbn,
  parseAuthors,
  parsePriceInput,
  readingPercent,
} from './format';

// formatPrice joins every piece — thousands groups, and the number/currency
// boundary — with a non-breaking space (U+00A0), not a plain ASCII one, so
// a price never breaks across a line at an awkward spot. Fixtures below
// build the expected string the same way rather than hardcoding a
// space that would silently never match.
const NBSP = ' ';

describe('foldForSearch', () => {
  it('treats every apostrophe style as the same character', () => {
    const folded = foldForSearch("O'zbek");
    for (const variant of ['Oʻzbek', 'O’zbek', 'O‘zbek', 'Oʼzbek', "O'ZBEK"]) {
      expect(foldForSearch(variant)).toBe(folded);
    }
  });

  it('lowercases', () => {
    expect(foldForSearch('Abadiy ER')).toBe('abadiy er');
  });
});

describe('formatPrice', () => {
  it('groups thousands with a non-breaking space', () => {
    expect(formatPrice(85000, 'uz')).toBe(`85${NBSP}000${NBSP}soʻm`);
  });

  it('handles small amounts with no grouping needed', () => {
    expect(formatPrice(500, 'uz')).toBe(`500${NBSP}soʻm`);
  });

  it('rounds a fractional amount', () => {
    expect(formatPrice(1500.6, 'en')).toBe(`1${NBSP}501${NBSP}UZS`);
  });

  it('returns empty string for null/undefined/empty', () => {
    expect(formatPrice(null, 'uz')).toBe('');
    expect(formatPrice(undefined, 'uz')).toBe('');
    expect(formatPrice('', 'uz')).toBe('');
  });

  it('returns empty string for a non-numeric string', () => {
    expect(formatPrice('not-a-number', 'uz')).toBe('');
  });

  it('uses the given currency code when not UZS', () => {
    expect(formatPrice(10, 'en', 'USD')).toBe(`10${NBSP}USD`);
  });

  it('parses a numeric string amount', () => {
    expect(formatPrice('20000', 'ru')).toBe(`20${NBSP}000${NBSP}сум`);
  });
});

describe('parsePriceInput', () => {
  it('strips grouping characters back to a plain number', () => {
    expect(parsePriceInput(`85${NBSP}000`)).toBe(85000);
  });

  it('strips non-digit characters generally', () => {
    expect(parsePriceInput('$1,234.56')).toBe(123456);
  });

  it('returns null for empty or non-numeric input', () => {
    expect(parsePriceInput('')).toBeNull();
    expect(parsePriceInput('   ')).toBeNull();
    expect(parsePriceInput('abc')).toBeNull();
  });
});

describe('normalizeIsbn', () => {
  it('strips hyphens and spaces', () => {
    expect(normalizeIsbn('978-0-13-468599-1')).toBe('9780134685991');
  });

  it('uppercases a trailing X (ISBN-10 check digit)', () => {
    expect(normalizeIsbn('080442957x')).toBe('080442957X');
  });
});

describe('isValidIsbn', () => {
  it('accepts a real ISBN-13', () => {
    // The Pragmatic Programmer, 20th anniversary edition.
    expect(isValidIsbn('978-0-13-595705-9')).toBe(true);
  });

  it('rejects an ISBN-13 with a wrong check digit', () => {
    expect(isValidIsbn('978-0-13-595705-0')).toBe(false);
  });

  it('accepts a real ISBN-10, including an X check digit', () => {
    expect(isValidIsbn('0-596-52068-9')).toBe(true);
    expect(isValidIsbn('080442957X')).toBe(true);
  });

  it('rejects an ISBN-10 with a wrong check digit', () => {
    expect(isValidIsbn('0-596-52068-0')).toBe(false);
  });

  it('rejects the wrong length entirely', () => {
    expect(isValidIsbn('12345')).toBe(false);
    expect(isValidIsbn('')).toBe(false);
  });
});

describe('parseAuthors', () => {
  it('splits and trims comma-separated names', () => {
    expect(parseAuthors('Chingiz Aytmatov, Erkin Vohidov')).toEqual(['Chingiz Aytmatov', 'Erkin Vohidov']);
  });

  it('collapses internal runs of whitespace to one space', () => {
    expect(parseAuthors('Chingiz    Aytmatov')).toEqual(['Chingiz Aytmatov']);
  });

  it('drops empty segments from stray or trailing commas', () => {
    expect(parseAuthors('A. Author, , B. Author,')).toEqual(['A. Author', 'B. Author']);
  });

  it('removes case-insensitive duplicates, keeping the first spelling seen', () => {
    expect(parseAuthors('J.K. Rowling, j.k. rowling')).toEqual(['J.K. Rowling']);
  });

  it('returns an empty array for blank input', () => {
    expect(parseAuthors('')).toEqual([]);
    expect(parseAuthors('   ')).toEqual([]);
  });
});

describe('formatAuthors', () => {
  it('returns empty string for no authors', () => {
    expect(formatAuthors(null)).toBe('');
    expect(formatAuthors([])).toBe('');
  });

  it('joins up to two authors with a comma', () => {
    expect(formatAuthors(['A. Author'])).toBe('A. Author');
    expect(formatAuthors(['A. Author', 'B. Author'])).toBe('A. Author, B. Author');
  });

  it('collapses three or more authors to the first plus a count', () => {
    expect(formatAuthors(['A', 'B', 'C'])).toBe('A +2');
  });
});

describe('formatWeekRange', () => {
  it('drops the repeated month/year when both ends fall in the same month', () => {
    expect(formatWeekRange(new Date('2026-03-09'), new Date('2026-03-15'), 'en')).toBe('9–15 Mar 2026');
  });

  it('spells out the start month when the week crosses a month boundary', () => {
    expect(formatWeekRange(new Date('2026-03-30'), new Date('2026-04-05'), 'en')).toBe('30 Mar–5 Apr 2026');
  });
});

describe('readingPercent', () => {
  it('uses the page numbers when the total is known', () => {
    expect(readingPercent({ page_count: 351, current_page: 100, progress_percent: null })).toBe(28);
  });

  it('falls back to the older percent field', () => {
    expect(readingPercent({ page_count: null, current_page: null, progress_percent: 40 })).toBe(40);
  });

  it('is null when nothing is tracked, and clamped to 0-100', () => {
    expect(readingPercent({ page_count: null, current_page: null, progress_percent: null })).toBeNull();
    expect(readingPercent({ page_count: 100, current_page: 250, progress_percent: null })).toBe(100);
  });
});
