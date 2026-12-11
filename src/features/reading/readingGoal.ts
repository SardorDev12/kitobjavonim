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
      touched = true;
      goal = clampGoal(parsed);
      emit();
    }
  })
  .catch(() => {});

let observer: ((minutes: number) => void) | null = null;

/** Told when this device's person changes the goal, so the sync can send it on. */
export function setGoalObserver(next: ((minutes: number) => void) | null) {
  observer = next;
}

export function getDailyGoal(): number {
  return goal;
}

/** Whether the goal was ever chosen on this device (an untouched default is not worth sending). */
export function hasChosenGoal(): boolean {
  return touched;
}

/** Takes the goal from another device without reporting it back. */
export function applyRemoteGoal(minutes: number) {
  goal = clampGoal(minutes);
  emit();
  AsyncStorage.setItem(STORAGE_KEY, String(goal)).catch(() => {});
}

export function setDailyGoal(minutes: number) {
  touched = true;
  goal = clampGoal(minutes);
  emit();
  AsyncStorage.setItem(STORAGE_KEY, String(goal)).catch(() => {});
  try {
    observer?.(goal);
  } catch {
    // Sync problems never reach the goal.
  }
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
