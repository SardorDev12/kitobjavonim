import { useQueryClient } from '@tanstack/react-query';
import { useEffect, useSyncExternalStore } from 'react';
import { AppState } from 'react-native';

import { useAuth } from '@/features/auth/AuthProvider';
import { queryKeys } from '@/lib/queries/keys';
import { supabase } from '@/lib/supabase';

/** Several changes arriving together (a friend's heartbeat, a join) cause one refresh. */
const DEBOUNCE_MS = 300;
const RETRY_MS = 5_000;

const WATCHED_TABLES = ['reader_presence', 'friendships', 'co_session_members'] as const;

export type RealtimeStatus = 'off' | 'connecting' | 'live' | 'error';

let status: RealtimeStatus = 'off';
let lastError: string | null = null;
const listeners = new Set<() => void>();

function setStatus(next: RealtimeStatus, error: string | null = null) {
  status = next;
  lastError = error;
  listeners.forEach((listener) => listener());
}

/** Whether live updates are connected (shown in the reader settings, so a problem is visible). */
export function useRealtimeStatus(): { status: RealtimeStatus; error: string | null } {
  const current = useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    () => status,
    () => 'off' as RealtimeStatus
  );
  return { status: current, error: lastError };
}

/**
 * Live updates for Kitobxonlar: while the app is open and in front, listens to
 * changes in friends' presence, friend requests and session invitations
 * (see 0045_partner_realtime.sql) and refreshes the lists right away. The
 * changes only say "something moved" — the lists themselves still come from the
 * functions that apply each person's privacy choices. The slower polling in
 * queries/partners.ts stays as a safety net (a phone that just lost its
 * connection, a friend whose app was killed). A failed connection is retried.
 */
export function PartnersRealtime() {
  const { user } = useAuth();
  const queryClient = useQueryClient();

  useEffect(() => {
    if (!user) {
      setStatus('off');
      return;
    }

    let channel: ReturnType<typeof supabase.channel> | null = null;
    let refreshTimer: ReturnType<typeof setTimeout> | null = null;
    let retryTimer: ReturnType<typeof setTimeout> | null = null;
    let stopped = false;

    const refresh = () => {
      if (refreshTimer) return;
      refreshTimer = setTimeout(() => {
        refreshTimer = null;
        void queryClient.invalidateQueries({ queryKey: queryKeys.partners.all });
      }, DEBOUNCE_MS);
    };

    const disconnect = () => {
      if (retryTimer) {
        clearTimeout(retryTimer);
        retryTimer = null;
      }
      if (channel) {
        void supabase.removeChannel(channel);
        channel = null;
      }
    };

    const connect = () => {
      if (stopped || channel) return;
      setStatus('connecting');
      let next = supabase.channel(`partners:${user.id}`);
      for (const table of WATCHED_TABLES) {
        next = next.on('postgres_changes', { event: '*', schema: 'public', table }, refresh);
      }
      channel = next.subscribe((state, error) => {
        if (state === 'SUBSCRIBED') {
          setStatus('live');
          // Catch up on anything that happened before the connection was up.
          refresh();
        } else if (state === 'CHANNEL_ERROR' || state === 'TIMED_OUT') {
          setStatus('error', error?.message ?? state);
          disconnect();
          if (!stopped && AppState.currentState !== 'background') retryTimer = setTimeout(connect, RETRY_MS);
        } else if (state === 'CLOSED' && !stopped && channel) {
          setStatus('error', 'CLOSED');
        }
      });
    };

    // Everything except "in the background" counts as in front (some Android
    // builds report an unknown state at start-up).
    if (AppState.currentState !== 'background') connect();

    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active') {
        connect();
        // Whatever happened while away.
        refresh();
      } else if (state === 'background') {
        disconnect();
        setStatus('off');
      }
    });

    return () => {
      stopped = true;
      subscription.remove();
      if (refreshTimer) clearTimeout(refreshTimer);
      disconnect();
      setStatus('off');
    };
  }, [user, queryClient]);

  return null;
}
