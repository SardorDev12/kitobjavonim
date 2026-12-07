import AsyncStorage from '@react-native-async-storage/async-storage';
import { useSyncExternalStore } from 'react';

import { clampGoal, DAILY_GOAL_MINUTES } from './readingMinutesCalc';

/** The reader's own daily reading goal in minutes, kept on this device. */
const STORAGE_KEY = 'reading.goal';

let goal = DAILY_GOAL_MINUTES;
let touched = false;
const listeners = new Set<() => void>();

function emit() {
  listeners.forEach((listener) => listener());
}

AsyncStorage.getItem(STORAGE_KEY)
  .then((raw) => {
    if (touched || !raw) return;
    const parsed = Number(raw);
    if (Number.isFinite(parsed)) {
      goal = clampGoal(parsed);
      emit();
    }
  })
  .catch(() => {});

export function setDailyGoal(minutes: number) {
  touched = true;
  goal = clampGoal(minutes);
  emit();
  AsyncStorage.setItem(STORAGE_KEY, String(goal)).catch(() => {});
}

export function useDailyGoal(): number {
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    () => goal,
    () => DAILY_GOAL_MINUTES
  );
}
