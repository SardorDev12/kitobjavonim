import AsyncStorage from '@react-native-async-storage/async-storage';
import { useSyncExternalStore } from 'react';

/**
 * Which years' "year in review" stories the reader has watched to the end
 * (kept on this device). The Reading tab shows the story's card until then;
 * afterwards it stays only on the stats page.
 */
const STORAGE_KEY = 'yearReview.seen';

let seen: number[] = [];
const listeners = new Set<() => void>();

function emit() {
  listeners.forEach((listener) => listener());
}

AsyncStorage.getItem(STORAGE_KEY)
  .then((raw) => {
    if (!raw) return;
    try {
      const parsed = JSON.parse(raw) as number[];
      if (Array.isArray(parsed)) {
        seen = [...new Set([...parsed.filter((n) => Number.isInteger(n)), ...seen])];
        emit();
      }
    } catch {
      // A damaged value is ignored; the next save overwrites it.
    }
  })
  .catch(() => {});

export function markYearSeen(year: number) {
  if (seen.includes(year)) return;
  seen = [...seen, year];
  emit();
  AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(seen)).catch(() => {});
}

export function useYearSeen(year: number | null): boolean {
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    () => (year != null ? seen.includes(year) : false),
    () => false
  );
}
