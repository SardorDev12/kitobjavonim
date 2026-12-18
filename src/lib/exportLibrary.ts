import type { LibraryEntry } from '@/types/database';

/**
 * Exporting the library: which columns exist, how a book becomes a row, and how
 * rows become CSV, JSON or an Excel sheet. Header names are English and fixed so
 * the file reads the same whatever the app language is; the first ones match what
 * Import recognises ("Title", "Authors", "Reading Status", ...), so an Excel or
 * CSV export can be loaded back.
 */

export type ExportFormat = 'xlsx' | 'csv' | 'json';
export type ExportGroupKey = 'book' | 'read' | 'copy' | 'listing';
export type ExportValue = string | number | boolean | null;

/** Extra per-book data that is not on the library row. */
export type ExportContext = {
  /** Category labels by book (copy) id. */
  categories: Record<string, string[]>;
};

type Column = { header: string; value: (entry: LibraryEntry, context: ExportContext) => ExportValue };

export const EXPORT_GROUPS: { key: ExportGroupKey; required?: boolean; columns: Column[] }[] = [
  {
    key: 'book',
    required: true,
    columns: [
      { header: 'Title', value: (e) => e.title },
      { header: 'Subtitle', value: (e) => e.subtitle },
      { header: 'Authors', value: (e) => (e.authors.length ? e.authors.join(', ') : null) },
      { header: 'ISBN-13', value: (e) => e.isbn13 },
      { header: 'Publisher', value: (e) => e.publisher },
      { header: 'Year', value: (e) => e.publication_year },
      { header: 'Language', value: (e) => e.language },
      { header: 'Total Pages', value: (e) => e.page_count },
      { header: 'Description', value: (e) => e.description },
      { header: 'Collection', value: (e, c) => (c.categories[e.id]?.length ? c.categories[e.id].join(', ') : null) },
      { header: 'Cover URL', value: (e) => e.cover_url },
    ],
  },
  {
    key: 'read',
    columns: [
      { header: 'Reading Status', value: (e) => e.reading_status },
      { header: 'Start Date', value: (e) => e.date_started },
      { header: 'End Date', value: (e) => e.date_finished },
      { header: 'Current Page', value: (e) => e.current_page },
      { header: 'Progress %', value: (e) => e.progress_percent },
      { header: 'Rating', value: (e) => e.rating },
      { header: 'Review', value: (e) => e.review },
      { header: 'Notes', value: (e) => e.notes },
    ],
  },
  {
    key: 'copy',
    columns: [
      { header: 'Date Added', value: (e) => e.date_added.slice(0, 10) },
      { header: 'Condition', value: (e) => e.condition },
      { header: 'Location', value: (e) => e.shelf_note },
      { header: 'Shared With Family', value: (e) => e.household_id != null },
      { header: 'Added By', value: (e) => e.added_by_name },
    ],
  },
  {
    key: 'listing',
    columns: [
      { header: 'Listing', value: (e) => e.availability_type },
      { header: 'Price', value: (e) => e.sale_price },
      { header: 'Currency', value: (e) => (e.sale_price != null ? e.sale_currency : null) },
      { header: 'Price Negotiable', value: (e) => (e.sale_price != null ? e.price_negotiable : null) },
      { header: 'Exchange Wishes', value: (e) => e.exchange_preferences },
      { header: 'Listing Description', value: (e) => e.sale_description },
    ],
  },
];

/** How many columns a set of groups adds up to. */
export function countColumns(groups: ExportGroupKey[]): number {
  return EXPORT_GROUPS.filter((g) => g.required || groups.includes(g.key)).reduce((sum, g) => sum + g.columns.length, 0);
}

export type ExportTable = { headers: string[]; rows: ExportValue[][] };

/** The books as a table, newest first: the required group plus the chosen ones, in their usual order. */
export function buildTable(entries: LibraryEntry[], groups: ExportGroupKey[], context: ExportContext): ExportTable {
  const columns = EXPORT_GROUPS.filter((g) => g.required || groups.includes(g.key)).flatMap((g) => g.columns);
  const sorted = [...entries].sort((a, b) => b.date_added.localeCompare(a.date_added));
  return {
    headers: columns.map((c) => c.header),
    rows: sorted.map((entry) => columns.map((c) => c.value(entry, context))),
  };
}

function csvCell(value: ExportValue): string {
  if (value === null || value === undefined) return '';
  const text = String(value);
  return /[",\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

/** CSV with a byte-order mark (so Excel reads the Uzbek letters as UTF-8) and CRLF line ends. */
export function toCsv(table: ExportTable): string {
  const lines = [table.headers, ...table.rows].map((row) => row.map(csvCell).join(','));
  return `\uFEFF${lines.join('\r\n')}\r\n`;
}

/** One object per book, keyed by the column headers. */
export function toJson(table: ExportTable): string {
  const records = table.rows.map((row) => Object.fromEntries(table.headers.map((header, i) => [header, row[i]])));
  return JSON.stringify(records, null, 2);
}

/** An .xlsx workbook with one sheet. The xlsx library is loaded only when someone exports. */
export async function toXlsx(table: ExportTable): Promise<Uint8Array> {
  const XLSX = await import('xlsx');
  const sheet = XLSX.utils.aoa_to_sheet([table.headers, ...table.rows.map((row) => row.map((v) => (v === null ? '' : v)))]);
  // Wide enough to read: the longest of the first 100 values, within 12 to 60 characters.
  sheet['!cols'] = table.headers.map((header, i) => ({
    wch: Math.min(60, Math.max(12, header.length + 2, ...table.rows.slice(0, 100).map((row) => String(row[i] ?? '').length))),
  }));
  const book = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(book, sheet, 'Books');
  return XLSX.write(book, { type: 'array', bookType: 'xlsx' }) as Uint8Array;
}

export const EXPORT_MIME: Record<ExportFormat, string> = {
  xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  csv: 'text/csv',
  json: 'application/json',
};

/** shelfiee-kitoblar-2026-12-18.xlsx */
export function exportFileName(format: ExportFormat, now: Date = new Date()): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `shelfiee-kitoblar-${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}.${format}`;
}
