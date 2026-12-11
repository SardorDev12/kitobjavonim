import AsyncStorage from '@react-native-async-storage/async-storage';
import { useCallback, useEffect, useRef, useState } from 'react';

/**
 * Background music for the year story: a loopable instrumental track
 * (assets/audio/year-story.mp3), played while the story plays and paused when it
 * is held, ends or is closed. The sound reader can turn it off, and the choice is
 * remembered. expo-audio is a native module, so a phone whose installed app was
 * built before it was added simply has no music (`available` stays false and the
 * mute button is hidden) — nothing else changes.
 */
const MUTED_KEY = 'yearReview.musicMuted';
const VOLUME = 0.7;

type Status = { isLoaded?: boolean; playing?: boolean };
type Player = {
  volume: number;
  loop: boolean;
  play: () => void;
  pause: () => void;
  remove: () => void;
  addListener?: (event: 'playbackStatusUpdate', listener: (status: Status) => void) => { remove: () => void };
};

export function useStoryMusic({ enabled, playing }: { enabled: boolean; playing: boolean }) {
  const [muted, setMuted] = useState(false);
  const [available, setAvailable] = useState(false);
  const playerRef = useRef<Player | null>(null);
  const wantRef = useRef(false);
  // TEMPORARY: what the audio module reports, shown on screen while the silent-music bug is hunted.
  const [debug, setDebug] = useState('audio v2: waiting');

  useEffect(() => {
    AsyncStorage.getItem(MUTED_KEY)
      .then((value) => setMuted(value === '1'))
      .catch(() => {});
  }, []);

  const want = enabled && playing && !muted;
  wantRef.current = want;

  // Load the track while the story is open; remove it when the story closes.
  useEffect(() => {
    if (!enabled) return;
    let cancelled = false;
    let subscription: { remove: () => void } | undefined;
    (async () => {
      try {
        const audio = await import('expo-audio');
        setDebug('audio v2: module ok');
        await audio.setAudioModeAsync({ playsInSilentMode: true, shouldPlayInBackground: false });
        if (cancelled) return;
        setDebug('audio v2: mode ok');
        const player = audio.createAudioPlayer(require('@/assets/audio/year-story.mp3')) as unknown as Player;
        player.loop = true;
        player.volume = VOLUME;
        playerRef.current = player;
        // A phone starts playing only once the file is loaded: ask again when it is.
        subscription = player.addListener?.('playbackStatusUpdate', (status) => {
          setDebug(`audio v2: ${JSON.stringify(status).slice(0, 220)}`);
          if (status.isLoaded && wantRef.current && !status.playing) {
            try {
              player.play();
            } catch {
              // Not ready yet.
            }
          }
        });
        setAvailable(true);
        setDebug('audio v2: player made');
        if (wantRef.current) player.play();
      } catch (error) {
        setDebug(`audio v2: failed ${String(error).slice(0, 160)}`);
        // No audio module in this build: the story simply has no music.
      }
    })();
    return () => {
      cancelled = true;
      subscription?.remove();
      const player = playerRef.current;
      playerRef.current = null;
      setAvailable(false);
      try {
        player?.pause();
        player?.remove();
      } catch {
        // Already gone.
      }
    };
  }, [enabled]);

  // Play or pause as the story plays, is held, or the sound is muted.
  useEffect(() => {
    const player = playerRef.current;
    if (!player) return;
    try {
      if (want) player.play();
      else player.pause();
    } catch {
      // The player is gone.
    }
  }, [want, available]);

  const toggleMuted = useCallback(() => {
    setMuted((current) => {
      const next = !current;
      AsyncStorage.setItem(MUTED_KEY, next ? '1' : '0').catch(() => {});
      return next;
    });
  }, []);

  return { muted, toggleMuted, available, debug };
}
