import AsyncStorage from '@react-native-async-storage/async-storage';
import { useEffect } from 'react';
import { AppState } from 'react-native';

import { useAuth } from '@/features/auth/AuthProvider';
import { supabase } from '@/lib/supabase';

import { applyRemoteGoal, getDailyGoal, hasChosenGoal, setGoalObserver } from './readingGoal';
import { applyRemoteMinutes, getMinutesSnapshot, minutesLoaded } from './readingMinutes';
import { dayKey, clampGoal } from './readingMinutesCalc';
import {
  aggregateDone,
  legacyRows,
  rowToSession,
  sameSession,
  sessionToRow,
  shouldDropLocalSession,
  uuidFromString,
  type SessionRow,
} from './readingSyncCalc';
import {
  applyRemoteSession,
  ensureSessionId,
  getSessionSnapshot,
  setSessionObserver,
  type ReadingSession,
  type SessionEvent,
} from './readingTimer';

/**
 * Keeps the reading timer, the minutes read and the daily goal in step across
 * a person's devices (see 0046_reading_sync.sql). The device stays the first
 * place everything is written (so the timer never waits for the network);
 * changes are queued, sent when possible and retried, and what other devices
 * did is pulled when the app opens, comes to the front, or Realtime says a
 * session changed. If the migration has not been run, every call fails
 * quietly and the app behaves as it did before — local only.
 */
type Stored = {
  /** Rows waiting to be sent, newest per session id. */
  pending: Record<string, SessionRow>;
  /** Minutes read before syncing existed were uploaded. */
  legacyDone: boolean;
  /** A goal change waiting to be sent. */
  goalPending: number | null;
};

const POLL_MS = 60_000;
const DEBOUNCE_MS = 250;

const storageKey = (userId: string) => `reading.sync.${userId}`;

export function ReadingSync() {
  const { user } = useAuth();

  useEffect(() => {
    if (!user) return;
    const userId = user.id;
    let stopped = false;
    let state: Stored = { pending: {}, legacyDone: false, goalPending: null };
    let ready = false;
    let running = false;
    let again = false;
    let timer: ReturnType<typeof setTimeout> | null = null;
    let channel: ReturnType<typeof supabase.channel> | null = null;

    const save = () => AsyncStorage.setItem(storageKey(userId), JSON.stringify(state)).catch(() => {});

    const kick = (delay = DEBOUNCE_MS) => {
      if (!ready || stopped) return;
      if (timer) clearTimeout(timer);
      timer = setTimeout(() => {
        timer = null;
        void run();
      }, delay);
    };

    const enqueue = (row: SessionRow) => {
      state.pending[row.id] = row;
      void save();
      kick();
    };

    const onSession = (event: SessionEvent, session: ReadingSession | null) => {
      if (!ready || !session) return;
      const withId = session.id ? (session as ReadingSession & { id: string }) : (ensureSessionId() as ReadingSession & { id: string } | null);
      if (!withId?.id) return;
      if (event === 'logged') {
        enqueue(
          sessionToRow(withId, userId, 'done', {
            minutes: Math.min(240, Math.max(1, Math.round(withId.durationSec / 60))),
            day: dayKey(new Date()),
          })
        );
      } else if (event === 'clear') {
        // Ended without being read to the end (a logged one is already stored as done).
        if (!withId.logged) enqueue(sessionToRow(withId, userId, 'cancelled'));
      } else {
        enqueue(sessionToRow(withId, userId, 'active'));
      }
    };

    const onGoal = (minutes: number) => {
      state.goalPending = minutes;
      void save();
      kick();
    };

    async function flush(): Promise<boolean> {
      let allSent = true;
      for (const row of Object.values(state.pending)) {
        const { error } = await supabase.from('reading_sessions').upsert(row as never, { onConflict: 'id' });
        if (!error) {
          delete state.pending[row.id];
        } else if (error.code === '23505') {
          // Another device already runs a session: drop ours, the pull below adopts theirs.
          delete state.pending[row.id];
        } else {
          allSent = false;
        }
      }
      if (state.goalPending !== null) {
        const { error } = await supabase
          .from('reading_prefs')
          .upsert({ user_id: userId, daily_goal: state.goalPending, updated_at: new Date().toISOString() } as never, { onConflict: 'user_id' });
        if (!error) state.goalPending = null;
        else allSent = false;
      }
      await save();
      return allSent;
    }

    async function uploadLegacy(): Promise<void> {
      if (state.legacyDone) return;
      await minutesLoaded;
      const snapshot = getMinutesSnapshot();
      const rows = legacyRows(userId, snapshot.log, snapshot.books, (key) => uuidFromString(`${userId}|${key}`));
      if (rows.length > 0) {
        const { error } = await supabase.from('reading_sessions').upsert(rows as never, { onConflict: 'id' });
        if (error) return;
      }
      state.legacyDone = true;
      await save();
    }

    async function pullSession(): Promise<void> {
      const local = ensureSessionId();
      // A change of ours still waiting to be sent is newer than anything on the server.
      if (local?.id && state.pending[local.id]) return;
      const { data, error } = await supabase
        .from('reading_sessions')
        .select('*')
        .eq('user_id', userId)
        .eq('status', 'active')
        .maybeSingle();
      if (error) return;
      const row = data as SessionRow | null;
      if (row) {
        const remote = rowToSession(row);
        const merged: ReadingSession = { ...remote, ...(local?.id === remote.id && local.logged ? { logged: true } : {}) };
        if (!local || local.id !== remote.id || !sameSession(local, merged)) applyRemoteSession(merged);
        return;
      }
      if (!local?.id) return;
      const { data: own, error: ownError } = await supabase.from('reading_sessions').select('id,status').eq('id', local.id).maybeSingle();
      if (ownError) return;
      if (own) {
        // It was finished or dropped on another device (or finished here and waiting for the page number: kept).
        if (shouldDropLocalSession(local, true)) applyRemoteSession(null);
      } else {
        // Started before syncing, or never reached the server: send it.
        enqueue(sessionToRow(local as ReadingSession & { id: string }, userId, local.logged ? 'done' : 'active', local.logged ? { minutes: Math.max(1, Math.round(local.durationSec / 60)), day: dayKey(new Date()) } : {}));
      }
    }

    async function pullMinutes(): Promise<void> {
      const { data, error } = await supabase
        .from('reading_sessions')
        .select('entry_id,minutes,day')
        .eq('user_id', userId)
        .eq('status', 'done')
        .range(0, 9999);
      if (error || !data) return;
      applyRemoteMinutes(aggregateDone(data as Pick<SessionRow, 'entry_id' | 'minutes' | 'day'>[]));
    }

    async function pullGoal(): Promise<void> {
      if (state.goalPending !== null) return;
      const { data, error } = await supabase.from('reading_prefs').select('daily_goal').eq('user_id', userId).maybeSingle();
      if (error) return;
      const row = data as { daily_goal: number } | null;
      if (row) {
        if (clampGoal(row.daily_goal) !== getDailyGoal()) applyRemoteGoal(row.daily_goal);
      } else if (hasChosenGoal()) {
        state.goalPending = getDailyGoal();
        await save();
        await flush();
      }
    }

    async function run(): Promise<void> {
      if (running) {
        again = true;
        return;
      }
      running = true;
      try {
        do {
          again = false;
          const sent = await flush();
          await uploadLegacy();
          if (state.legacyDone) {
            await pullSession();
            // Totals are replaced only when everything of ours has reached the server.
            if (sent && Object.keys(state.pending).length === 0) await pullMinutes();
            await pullGoal();
          }
        } while (again && !stopped);
      } catch {
        // Offline or the migration is not applied yet: stay local, try again later.
      } finally {
        running = false;
      }
    }

    function connect() {
      if (channel || stopped) return;
      try {
        channel = supabase
          .channel(`reading:${userId}`)
          .on('postgres_changes', { event: '*', schema: 'public', table: 'reading_sessions', filter: `user_id=eq.${userId}` }, () => kick(100))
          .subscribe();
      } catch {
        channel = null;
      }
    }

    function disconnect() {
      if (channel) {
        void supabase.removeChannel(channel);
        channel = null;
      }
    }

    AsyncStorage.getItem(storageKey(userId))
      .then((raw) => {
        if (raw) {
          try {
            const parsed = JSON.parse(raw) as Partial<Stored>;
            state = { pending: parsed.pending ?? {}, legacyDone: Boolean(parsed.legacyDone), goalPending: parsed.goalPending ?? null };
          } catch {
            // Damaged: start clean.
          }
        }
      })
      .catch(() => {})
      .then(() => {
        if (stopped) return;
        ready = true;
        setSessionObserver(onSession);
        setGoalObserver(onGoal);
        if (AppState.currentState !== 'background') connect();
        kick(0);
      });

    const subscription = AppState.addEventListener('change', (next) => {
      if (next === 'active') {
        connect();
        kick(0);
      } else if (next === 'background') {
        disconnect();
      }
    });
    const interval = setInterval(() => {
      if (AppState.currentState !== 'background') kick(0);
    }, POLL_MS);

    return () => {
      stopped = true;
      setSessionObserver(null);
      setGoalObserver(null);
      subscription.remove();
      clearInterval(interval);
      if (timer) clearTimeout(timer);
      disconnect();
    };
  }, [user]);

  return null;
}
