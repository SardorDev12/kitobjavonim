import AsyncStorage from '@react-native-async-storage/async-storage';
import { useCallback, useEffect, useRef, useState } from 'react';

/**
 * Background music for the year story: a loopable instrumental track
 * (assets/audio/year-story.mp3), faded in when the story plays and out when it
 * pauses, ends or is closed. The sound reader can turn it off, and the choice is
 * remembered. expo-audio is a native module, so a phone whose installed app was
 * built before it was added simply has no music (`available` stays false and the
 * mute button is hidden) — nothing else changes.
 */
const MUTED_KEY = 'yearReview.musicMuted';
const VOLUME = 0.55;
const FADE_MS = 600;
const STEP_MS = 50;

type Player = { volume: number; loop: boolean; play: () => void; pause: () => void; remove: () => void };

export function useStoryMusic({ enabled, playing }: { enabled: boolean; playing: boolean }) {
  const [muted, setMuted] = useState(false);
  const [available, setAvailable] = useState(false);
  const playerRef = useRef<Player | null>(null);
  const fadeRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const startedRef = useRef(false);

  useEffect(() => {
    AsyncStorage.getItem(MUTED_KEY)
      .then((value) => setMuted(value === '1'))
      .catch(() => {});
  }, []);

  // Load the track while the story is open; remove it when the story closes.
  useEffect(() => {
    if (!enabled) return;
    let cancelled = false;
    (async () => {
      try {
        const audio = await import('expo-audio');
        await audio.setAudioModeAsync({ playsInSilentMode: true, shouldPlayInBackground: false });
        if (cancelled) return;
        const player = audio.createAudioPlayer(require('@/assets/audio/year-story.mp3')) as unknown as Player;
        player.loop = true;
        player.volume = 0;
        playerRef.current = player;
        setAvailable(true);
      } catch {
        // No audio module in this build: the story simply has no music.
      }
    })();
    return () => {
      cancelled = true;
      if (fadeRef.current) clearInterval(fadeRef.current);
      const player = playerRef.current;
      playerRef.current = null;
      startedRef.current = false;
      setAvailable(false);
      try {
        player?.pause();
        player?.remove();
      } catch {
        // Already gone.
      }
    };
  }, [enabled]);

  const target = enabled && playing && !muted ? VOLUME : 0;

  // Fade towards the target volume; start the track on the way up, pause it once silent.
  useEffect(() => {
    const player = playerRef.current;
    if (!player) return;
    if (fadeRef.current) clearInterval(fadeRef.current);
    try {
      if (target > 0 && !startedRef.current) {
        player.play();
        startedRef.current = true;
      } else if (target > 0) {
        player.play();
      }
    } catch {
      return;
    }
    const step = (VOLUME * STEP_MS) / FADE_MS;
    fadeRef.current = setInterval(() => {
      const p = playerRef.current;
      if (!p) return;
      try {
        const next = p.volume < target ? Math.min(target, p.volume + step) : Math.max(target, p.volume - step);
        p.volume = next;
        if (next === target) {
          if (fadeRef.current) clearInterval(fadeRef.current);
          if (target === 0) p.pause();
        }
      } catch {
        if (fadeRef.current) clearInterval(fadeRef.current);
      }
    }, STEP_MS);
    return () => {
      if (fadeRef.current) clearInterval(fadeRef.current);
    };
  }, [target, available]);

  const toggleMuted = useCallback(() => {
    setMuted((current) => {
      const next = !current;
      AsyncStorage.setItem(MUTED_KEY, next ? '1' : '0').catch(() => {});
      return next;
    });
  }, []);

  return { muted, toggleMuted, available };
}
