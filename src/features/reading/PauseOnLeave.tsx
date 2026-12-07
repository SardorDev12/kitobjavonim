import { useEffect } from 'react';
import { AppState } from 'react-native';

import { pauseSession, remainingSeconds, getSessionSnapshot } from './readingTimer';

/** Leaving the app (or the browser tab) pauses a running reading session, so only time spent reading counts. */
export function PauseOnLeave() {
  useEffect(() => {
    const subscription = AppState.addEventListener('change', (state) => {
      const session = getSessionSnapshot();
      if (state === 'background' && session && session.pausedAt === null && remainingSeconds(session) > 0) pauseSession();
    });
    return () => subscription.remove();
  }, []);
  return null;
}
