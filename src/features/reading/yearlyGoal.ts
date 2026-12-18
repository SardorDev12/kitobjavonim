import AsyncStorage from '@react-native-async-storage/async-storage';
import { useSyncExternalStore } from 'react';

/** The reader's own goal for how many books to finish in a calendar year, kept on this device. */
const STORAGE_KEY = 'reading.yearGoals';

export const MIN_YEAR_GOAL = 1;
export const MAX_YEAR_GOAL = 1000;

/** Keeps a chosen goal within a sensible range (whole books). */
export function clampYearGoal(books: number): number {
  if (!Number.isFinite(books)) return MIN_YEAR_GOAL;
  return Math.min(MAX_YEAR_GOAL, Math.max(MIN_YEAR_GOAL, Math.round(books)));
}

let goals: Record<string, number> = {};
let loaded = false;
const listeners = new Set<() => void>();

function emit() {
  listeners.forEach((listener) => listener());
}

AsyncStorage.getItem(STORAGE_KEY)
  .then((raw) => {
    if (!raw) return;
    try {
      const parsed = JSON.parse(raw) as Record<string, number>;
      // A goal chosen before this finished loading wins over the stored one.
      goals = { ...parsed, ...goals };
      emit();
    } catch {
      AsyncStorage.removeItem(STORAGE_KEY).catch(() => {});
    }
  })
  .catch(() => {})
  .finally(() => {
    loaded = true;
  });

export function setYearlyGoal(year: number, books: number) {
  goals = { ...goals, [String(year)]: clampYearGoal(books) };
  emit();
  AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(goals)).catch(() => {});
}

/** The goal for a year, or null when none was chosen. */
export function useYearlyGoal(year: number): number | null {
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    () => goals[String(year)] ?? null,
    () => null
  );
}

/** For tests and screens that need to know whether the stored goals have been read yet. */
export function yearlyGoalsLoaded(): boolean {
  return loaded;
}
