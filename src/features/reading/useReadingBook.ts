import { useMemo } from 'react';

import { useLibrary } from '@/lib/queries/library';
import type { LibraryEntry } from '@/types/database';

/**
 * The book being read right now — the one on top of the Reading tab: the
 * "reading" copy with the freshest start date.
 */
export function useReadingBook(): LibraryEntry | null {
  const { data: library } = useLibrary();
  return useMemo(
    () =>
      (library ?? [])
        .filter((entry) => entry.reading_status === 'reading')
        .sort((a, b) => (b.date_started ?? '').localeCompare(a.date_started ?? ''))[0] ?? null,
    [library]
  );
}
