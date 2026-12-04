import * as Updates from 'expo-updates';
import { useSyncExternalStore } from 'react';
import { Platform } from 'react-native';

/**
 * Looks for a new over-the-air update in the background, after the app is
 * already on screen. It used to be the other way round: the splash screen
 * stayed up until this network check finished (up to 4 seconds), so every
 * launch paid for it whether or not an update existed.
 *
 * Now the app opens at once and this runs alongside it. If a newer version
 * turns up it is downloaded, and `useUpdateReady()` flips to true so the app
 * can offer "Restart" — or, if that is ignored, the downloaded version simply
 * starts on the next launch (expo-updates' own behaviour), so one relaunch is
 * still always enough.
 *
 * Only runs in a real release build; Expo Go, a dev client and the web have no
 * update channel.
 */
let started = false;
let ready = false;
const listeners = new Set<() => void>();

function emit() {
  listeners.forEach((listener) => listener());
}

export function startBackgroundUpdateCheck() {
  if (started) return;
  started = true;
  if (__DEV__ || Platform.OS === 'web' || !Updates.isEnabled) return;

  void (async () => {
    try {
      const result = await Updates.checkForUpdateAsync();
      if (!result.isAvailable) return;
      await Updates.fetchUpdateAsync();
      ready = true;
      emit();
    } catch {
      // Offline, or the check/download failed — carry on with this version;
      // the next launch (or the Profile button) tries again.
    }
  })();
}

/** True once a newer version has been downloaded and is waiting for a restart. */
export function useUpdateReady(): boolean {
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    () => ready,
    () => ready
  );
}

export function restartIntoUpdate() {
  void Updates.reloadAsync().catch(() => {});
}
