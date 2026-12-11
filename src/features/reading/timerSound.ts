import AsyncStorage from '@react-native-async-storage/async-storage';
import { useSyncExternalStore } from 'react';

/**
 * The soft chime when a reading session ends. It plays only while the app is
 * open (a closed app would need a scheduled notification, which is not built).
 * expo-audio is a native module, so a phone whose installed app was built
 * without it just stays silent (the haptic still fires). The person can mute
 * it; the choice is remembered on the device.
 */
const MUTED_KEY = 'reading.chimeMuted';

let muted = false;
let touched = false;
const listeners = new Set<() => void>();

function emit() {
  listeners.forEach((listener) => listener());
}

AsyncStorage.getItem(MUTED_KEY)
  .then((value) => {
    if (touched) return;
    muted = value === '1';
    emit();
  })
  .catch(() => {});

export function setChimeMuted(next: boolean) {
  touched = true;
  muted = next;
  emit();
  AsyncStorage.setItem(MUTED_KEY, next ? '1' : '0').catch(() => {});
}

export function useChimeMuted(): boolean {
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    () => muted,
    () => false
  );
}

type Player = { volume: number; play: () => void; remove: () => void };

export async function playTimerChime(): Promise<void> {
  if (muted) return;
  try {
    const audio = await import('expo-audio');
    await audio.setAudioModeAsync({ playsInSilentMode: true, shouldPlayInBackground: false });
    const player = audio.createAudioPlayer(require('@/assets/audio/timer-done.mp3')) as unknown as Player;
    player.volume = 0.9;
    player.play();
    // The track is about three seconds long; free the player afterwards.
    setTimeout(() => {
      try {
        player.remove();
      } catch {
        // Already gone.
      }
    }, 5000);
  } catch {
    // No audio module in this build, or the browser blocked autoplay: stay silent.
  }
}
