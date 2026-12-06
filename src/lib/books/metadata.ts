import type { MetadataSource } from '@/types/database';

/**
 * A book as it travels through the add flow: typed in by hand on the add form
 * (add/manual), then confirmed on add/configure. There is no catalogue lookup —
 * books are entered manually.
 */

export type BookCandidate = {
  /** Stable key for list rendering; not a database id. */
  key: string;
  title: string;
  subtitle: string | null;
  authors: string[];
  isbn13: string | null;
  isbn10: string | null;
  publisher: string | null;
  publication_year: number | null;
  language: string | null;
  cover_url: string | null;
  page_count: number | null;
  description: string | null;
  source: MetadataSource;
  source_id: string | null;
};

/** Blank candidate for the manual-entry form. */
export function emptyCandidate(): BookCandidate {
  return {
    key: 'manual',
    title: '',
    subtitle: null,
    authors: [],
    isbn13: null,
    isbn10: null,
    publisher: null,
    publication_year: null,
    language: null,
    cover_url: null,
    page_count: null,
    description: null,
    source: 'manual',
    source_id: null,
  };
}
