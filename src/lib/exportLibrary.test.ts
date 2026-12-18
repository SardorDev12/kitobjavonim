import { describe, expect, it } from 'vitest';

import { buildTable, countColumns, EXPORT_GROUPS, exportFileName, toCsv, toJson } from './exportLibrary';
import type { LibraryEntry } from '@/types/database';

function entry(overrides: Partial<LibraryEntry>): LibraryEntry {
  return {
    id: 'a',
    user_id: 'u',
    reading_status: 'finished',
    condition: null,
    rating: 5,
    review: null,
    notes: null,
    date_added: '2026-03-01T10:00:00.000Z',
    availability_type: 'private',
    listed_at: null,
    exchange_preferences: null,
    sale_price: null,
    sale_currency: 'UZS',
    price_negotiable: false,
    sale_description: null,
    shelf_note: null,
    updated_at: '2026-03-01T10:00:00.000Z',
    title: 'Oʻtkan kunlar',
    subtitle: null,
    authors: ['Abdulla Qodiriy'],
    cover_url: null,
    isbn13: null,
    publisher: null,
    publication_year: null,
    language: null,
    page_count: 612,
    description: null,
    household_id: null,
    added_by_name: null,
    added_by_avatar_url: null,
    date_started: null,
    date_finished: '2026-03-20',
    current_page: null,
    progress_percent: null,
    ...overrides,
  } as LibraryEntry;
}

describe('buildTable', () => {
  it('always has the book columns and adds the chosen groups in order', () => {
    const only = buildTable([entry({})], [], { categories: {} });
    expect(only.headers).toEqual(EXPORT_GROUPS[0].columns.map((c) => c.header));
    const all = buildTable([entry({})], ['read', 'copy', 'listing'], { categories: {} });
    expect(all.headers.length).toBe(countColumns(['read', 'copy', 'listing']));
    expect(all.headers).toContain('Reading Status');
    expect(all.headers).toContain('Price');
  });

  it('lists the newest book first and fills authors, categories and flags', () => {
    const older = entry({ id: 'old', title: 'Old', date_added: '2025-01-01T00:00:00.000Z' });
    const newer = entry({ id: 'new', title: 'New', authors: ['A', 'B'], household_id: 'h' });
    const table = buildTable([older, newer], ['copy'], { categories: { new: ['Roman', 'Tarix'] } });
    expect(table.rows.map((row) => row[0])).toEqual(['New', 'Old']);
    expect(table.rows[0][table.headers.indexOf('Authors')]).toBe('A, B');
    expect(table.rows[0][table.headers.indexOf('Collection')]).toBe('Roman, Tarix');
    expect(table.rows[0][table.headers.indexOf('Shared With Family')]).toBe(true);
    expect(table.rows[1][table.headers.indexOf('Date Added')]).toBe('2025-01-01');
  });
});

describe('toCsv', () => {
  it('quotes commas, quotes and line breaks, and starts with a byte-order mark', () => {
    const csv = toCsv({ headers: ['Title', 'Review'], rows: [['Hello, "world"', 'line1\nline2'], [null, 5]] });
    expect(csv.startsWith('\uFEFF')).toBe(true);
    expect(csv).toContain('"Hello, ""world""","line1\nline2"');
    expect(csv).toContain('\r\n,5\r\n');
  });
});

describe('toJson and the file name', () => {
  it('keys each book by its column headers', () => {
    const parsed = JSON.parse(toJson({ headers: ['Title', 'Rating'], rows: [['A', 4]] }));
    expect(parsed).toEqual([{ Title: 'A', Rating: 4 }]);
  });

  it('names the file with the date', () => {
    expect(exportFileName('xlsx', new Date(2026, 11, 8))).toBe('shelfiee-kitoblar-2026-12-08.xlsx');
  });
});
