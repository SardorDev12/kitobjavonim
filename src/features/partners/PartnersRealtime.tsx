import { useQueryClient } from '@tanstack/react-query';
import { useEffect } from 'react';
import { AppState } from 'react-native';

import { useAuth } from '@/features/auth/AuthProvider';
import { queryKeys } from '@/lib/queries/keys';
import { supabase } from '@/lib/supabase';

/** Several changes arriving together (a friend's heartbeat, a join) cause one refresh. */
const DEBOUNCE_MS = 600;

const WATCHED_TABLES = ['reader_presence', 'friendships', 'co_session_members'] as const;

/**
 * Live updates for Kitobxonlar: while the app is open and in front, listens to
 * changes in friends' presence, friend requests and session invitations
 * (see 0045_partner_realtime.sql) and refreshes the lists right away. The
 * changes only say "something moved" — the lists themselves still come from the
 * functions that apply each person's privacy choices. The slower polling in
 * queries/partners.ts stays as a safety net (a phone that just lost its
 * connection, a friend whose app was killed).
 */
export function PartnersRealtime() {
  const { user } = useAuth();
  const queryClient = useQueryClient();

  useEffect(() => {
    if (!user) return;

    let channel: ReturnType<typeof supabase.channel> | null = null;
    let timer: ReturnType<typeof setTimeout> | null = null;

    const refresh = () => {
      if (timer) return;
      timer = setTimeout(() => {
        timer = null;
        void queryClient.invalidateQueries({ queryKey: queryKeys.partners.all });
      }, DEBOUNCE_MS);
    };

    const connect = () => {
      if (channel) return;
      let next = supabase.channel(`partners:${user.id}`);
      for (const table of WATCHED_TABLES) {
        next = next.on('postgres_changes', { event: '*', schema: 'public', table }, refresh);
      }
      channel = next.subscribe();
    };

    const disconnect = () => {
      if (!channel) return;
      void supabase.removeChannel(channel);
      channel = null;
    };

    if (AppState.currentState === 'active') connect();

    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active') {
        connect();
        // Whatever happened while away.
        refresh();
      } else if (state === 'background') {
        disconnect();
      }
    });

    return () => {
      subscription.remove();
      if (timer) clearTimeout(timer);
      disconnect();
    };
  }, [user, queryClient]);

  return null;
}
