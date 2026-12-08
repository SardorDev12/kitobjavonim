import { useEffect } from 'react';
import { AppState } from 'react-native';

import { useAuth } from '@/features/auth/AuthProvider';
import { getSessionSnapshot, remainingSeconds, useReadingSession } from '@/features/reading/readingTimer';
import { supabase } from '@/lib/supabase';

const BEAT_MS = 45_000;

/**
 * Tells the server "I am here" every 45 seconds while the app is open and in
 * front, and — while a reading timer runs — when it ends, so friends can see it
 * (if the reader lets them: see 0042_reading_partners.sql). A paused timer, or
 * none, reports "not reading". Errors are ignored on purpose: presence is a
 * nicety and must never get in the way of reading.
 */
export function PresenceBeat() {
  const { user } = useAuth();
  const session = useReadingSession();

  // Re-beat at once when the timer starts, pauses, resumes or joins a shared session.
  const sessionKey = session ? `${session.startedAt}:${session.pausedAt ?? ''}:${session.coSessionId ?? ''}` : '';

  useEffect(() => {
    if (!user) return;
    let active = AppState.currentState === 'active';

    const beat = () => {
      if (!active) return;
      const current = getSessionSnapshot();
      let started: string | null = null;
      let until: string | null = null;
      let co: string | null = null;
      if (current && current.pausedAt === null) {
        const left = remainingSeconds(current);
        if (left > 0) {
          const end = Date.now() + left * 1000;
          until = new Date(end).toISOString();
          started = new Date(end - current.durationSec * 1000).toISOString();
          co = current.coSessionId ?? null;
        }
      }
      supabase.rpc('partner_heartbeat', { p_started: started, p_until: until, p_co: co }).then(
        () => {},
        () => {}
      );
    };

    beat();
    const timer = setInterval(beat, BEAT_MS);
    const subscription = AppState.addEventListener('change', (state) => {
      active = state === 'active';
      if (active) beat();
      // Leaving the app: friends see "offline" now, not after the timeout.
      else if (state === 'background') supabase.rpc('partner_go_offline').then(() => {}, () => {});
    });
    return () => {
      clearInterval(timer);
      subscription.remove();
    };
  }, [user, sessionKey]);

  return null;
}
