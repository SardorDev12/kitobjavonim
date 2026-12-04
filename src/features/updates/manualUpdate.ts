import * as Updates from 'expo-updates';
import { useCallback, useEffect, useState } from 'react';
import { Platform } from 'react-native';

export type UpdateStatus = 'idle' | 'checking' | 'downloading' | 'upToDate' | 'ready' | 'error';

/**
 * A button-driven "check for updates": asks the update server whether a newer
 * JavaScript bundle exists, downloads it if so, and says when it is ready —
 * the caller then offers to restart into it (restart()). The app already does
 * this by itself at launch; this is for someone who wants it now.
 *
 * Only exists in a real release build. Expo Go, a dev client and the web have
 * no update channel, so `supported` is false there and the row stays hidden.
 */
export function useManualUpdateCheck() {
  const supported = Platform.OS !== 'web' && !__DEV__ && Updates.isEnabled;
  const [status, setStatus] = useState<UpdateStatus>('idle');

  // "Up to date" and "error" are just a message for a moment, then the row goes back to normal.
  useEffect(() => {
    if (status !== 'upToDate' && status !== 'error') return;
    const timer = setTimeout(() => setStatus('idle'), 4000);
    return () => clearTimeout(timer);
  }, [status]);

  const check = useCallback(async () => {
    if (!supported || status === 'checking' || status === 'downloading') return;

    setStatus('checking');
    try {
      const result = await Updates.checkForUpdateAsync();
      if (!result.isAvailable) {
        setStatus('upToDate');
        return;
      }

      setStatus('downloading');
      await Updates.fetchUpdateAsync();
      setStatus('ready');
    } catch {
      setStatus('error');
    }
  }, [supported, status]);

  const restart = useCallback(() => {
    void Updates.reloadAsync().catch(() => setStatus('error'));
  }, []);

  return { supported, status, check, restart };
}
