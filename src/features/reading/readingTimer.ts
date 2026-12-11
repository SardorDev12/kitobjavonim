import AsyncStorage from '@react-native-async-storage/async-storage';
import { useEffect, useState, useSyncExternalStore } from 'react';

import { newSessionId } from './readingSyncCalc';

/** One timed reading session. Times are wall-clock, so the countdown stays right while the app is in the background. */
export type ReadingSession = {
  /** Identifies the session across devices (made when it starts). */
  id?: string;
  entryId: string;
  durationSec: number;
  startedAt: number;
  /** Set while paused. */
  pausedAt: number | null;
  /** Total time spent paused before now. */
  pausedMs: number;
  /** The minutes were already added to the reading-time log (so reopening the finished screen can't count them twice). */
  logged?: boolean;
  /** Set when this is a session read together with friends (the shared session's id). */
  coSessionId?: string;
};

export const SESSION_SECONDS = 30 * 60;
const STORAGE_KEY = 'reading.session';

let session: ReadingSession | null = null;
const listeners = new Set<() => void>();

/**
 * What happened to the session, for the cross-device sync (readingSync.ts).
 * The timer itself never talks to the network: it only reports, and anything
 * that goes wrong over there cannot touch the countdown.
 */
export type SessionEvent = 'start' | 'pause' | 'resume' | 'finish' | 'logged' | 'clear';
type SessionObserver = (event: SessionEvent, session: ReadingSession | null) => void;
let observer: SessionObserver | null = null;

export function setSessionObserver(next: SessionObserver | null) {
  observer = next;
}

function notify(event: SessionEvent, current: ReadingSession | null) {
  try {
    observer?.(event, current);
  } catch {
    // Sync problems never reach the timer.
  }
}

/** Gives a session that was running before ids existed an id, so it can sync. */
export function ensureSessionId(): ReadingSession | null {
  if (session && !session.id) {
    session = { ...session, id: newSessionId() };
    persist();
  }
  return session;
}

/** Replaces the session with what another device says (or removes it), without reporting it back. */
export function applyRemoteSession(next: ReadingSession | null) {
  session = next;
  persist();
  emit();
}

function emit() {
  listeners.forEach((listener) => listener());
}

function persist() {
  if (session) AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(session)).catch(() => {});
  else AsyncStorage.removeItem(STORAGE_KEY).catch(() => {});
}

// Pick up a session that was running when the app was closed.
AsyncStorage.getItem(STORAGE_KEY)
  .then((raw) => {
    if (!raw || session) return;
    try {
      const parsed = JSON.parse(raw) as ReadingSession;
      if (parsed && typeof parsed.entryId === 'string' && typeof parsed.startedAt === 'number') {
        session = parsed;
        emit();
      }
    } catch {
      AsyncStorage.removeItem(STORAGE_KEY).catch(() => {});
    }
  })
  .catch(() => {});

export function startSession(
  entryId: string,
  durationSec: number = SESSION_SECONDS,
  now: number = Date.now(),
  coSessionId?: string
) {
  session = { id: newSessionId(), entryId, durationSec, startedAt: now, pausedAt: null, pausedMs: 0, ...(coSessionId ? { coSessionId } : {}) };
  persist();
  emit();
  notify('start', session);
}

export function pauseSession(now: number = Date.now()) {
  if (!session || session.pausedAt !== null) return;
  session = { ...session, pausedAt: now };
  persist();
  emit();
  notify('pause', session);
}

export function resumeSession(now: number = Date.now()) {
  if (!session || session.pausedAt === null) return;
  session = { ...session, pausedAt: null, pausedMs: session.pausedMs + (now - session.pausedAt) };
  persist();
  emit();
  notify('resume', session);
}

/** Ends the session now: the time read so far becomes its whole length. */
export function finishEarly(now: number = Date.now()) {
  if (!session) return;
  session = { ...session, durationSec: elapsedSeconds(session, now), pausedAt: null };
  persist();
  emit();
  notify('finish', session);
}

export function markLogged() {
  if (!session || session.logged) return;
  session = { ...session, logged: true };
  persist();
  emit();
  notify('logged', session);
}

export function clearSession() {
  const previous = session;
  session = null;
  persist();
  emit();
  notify('clear', previous);
}

/** Seconds actually spent reading (pauses excluded), capped at the session length. */
export function elapsedSeconds(s: ReadingSession, now: number = Date.now()): number {
  const end = s.pausedAt ?? now;
  const ms = Math.max(0, end - s.startedAt - s.pausedMs);
  return Math.min(s.durationSec, Math.floor(ms / 1000));
}

export function remainingSeconds(s: ReadingSession, now: number = Date.now()): number {
  return Math.max(0, s.durationSec - elapsedSeconds(s, now));
}

export function getSessionSnapshot(): ReadingSession | null {
  return session;
}

export function useReadingSession(): ReadingSession | null {
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    () => session,
    () => null
  );
}

/** Re-renders every `intervalMs` — for a ticking countdown. */
export function useNow(intervalMs: number = 250): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), intervalMs);
    return () => clearInterval(timer);
  }, [intervalMs]);
  return now;
}
