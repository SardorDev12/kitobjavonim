import AsyncStorage from '@react-native-async-storage/async-storage';
import type { Session, User } from '@supabase/supabase-js';
import { createContext, use, useCallback, useEffect, useMemo, useState, type ReactNode } from 'react';

import { supabase } from '@/lib/supabase';
import type { Profile } from '@/types/database';

type AuthValue = {
  session: Session | null;
  user: User | null;
  profile: Profile | null;
  /** False until the persisted session has been restored — routing waits on this. */
  initializing: boolean;
  /** A signed-in user who has not finished the onboarding form yet. */
  needsOnboarding: boolean;
  /**
   * Set when the profile could not be read at all — in practice, migrations that
   * have not been applied to the Supabase project yet.
   */
  setupError: string | null;
  refreshProfile: () => Promise<void>;
  signOut: () => Promise<void>;
};

const AuthContext = createContext<AuthValue | null>(null);

// The last profile read from the server, kept on the device so that opening the
// app doesn't have to wait for a network round trip before showing anything:
// the saved copy is used straight away and refreshed in the background. Per
// user, so signing in as someone else can never show the previous person's.
const PROFILE_CACHE_PREFIX = 'home-library.profile.';

async function readCachedProfile(userId: string): Promise<Profile | null> {
  try {
    const raw = await AsyncStorage.getItem(PROFILE_CACHE_PREFIX + userId);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Profile;
    return parsed && parsed.id === userId ? parsed : null;
  } catch {
    return null;
  }
}

function writeCachedProfile(userId: string, profile: Profile | null) {
  if (profile) AsyncStorage.setItem(PROFILE_CACHE_PREFIX + userId, JSON.stringify(profile)).catch(() => {});
  else AsyncStorage.removeItem(PROFILE_CACHE_PREFIX + userId).catch(() => {});
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [initializing, setInitializing] = useState(true);
  const [setupError, setSetupError] = useState<string | null>(null);

  const loadProfile = useCallback(async (userId: string | undefined) => {
    if (!userId) {
      setProfile(null);
      setSetupError(null);
      return;
    }

    const { data, error } = await supabase.from('profiles').select('*').eq('id', userId).maybeSingle();

    // PostgREST answers 404/PGRST205 when the table is not in its schema cache,
    // which almost always means the migrations have not been run. Swallowing
    // that used to leave `profile` null, which read as "onboarding finished" and
    // waved the user into a Library whose every query then failed. Surface it.
    if (error && (error.code === 'PGRST205' || error.code === '42P01')) {
      setSetupError(
        'The database tables are missing. Run the files in supabase/migrations in order, ' +
          'then reload. See docs/supabase-setup.md.'
      );
      setProfile(null);
      return;
    }

    setSetupError(null);

    // A missing profile row, by contrast, is recoverable — the
    // on_auth_user_created trigger normally creates it, but a user who signed up
    // before the trigger existed would otherwise be stuck on a blank screen.
    if (!error && !data) {
      const { data: created, error: insertError } = await supabase
        .from('profiles')
        .insert({ id: userId, display_name: '' })
        .select()
        .maybeSingle();

      // 23505 = unique_violation — something else (the on_auth_user_created
      // trigger finishing late, or another loadProfile call) already
      // created this row between the select above and this insert. Re-read
      // it instead of overwriting whatever it wrote with null.
      if (insertError?.code === '23505') {
        const { data: existing } = await supabase.from('profiles').select('*').eq('id', userId).maybeSingle();
        setProfile((existing as Profile) ?? null);
        if (existing) writeCachedProfile(userId, existing as Profile);
        return;
      }

      setProfile((created as Profile) ?? null);
      if (created) writeCachedProfile(userId, created as Profile);
      return;
    }

    // A failed read (offline, a timeout) must not wipe a profile we already have
    // — typically the saved copy this launch started with.
    if (error) return;

    setProfile((data as Profile) ?? null);
    if (data) writeCachedProfile(userId, data as Profile);
  }, []);

  useEffect(() => {
    let active = true;

    supabase.auth
      .getSession()
      .then(async ({ data }) => {
        if (!active) return;
        setSession(data.session);
        const userId = data.session?.user.id;
        const cached = userId ? await readCachedProfile(userId) : null;
        if (!active) return;
        if (cached) {
          // Open straight away on the saved profile; the server's copy replaces it
          // a moment later.
          setProfile(cached);
          void loadProfile(userId);
        } else {
          await loadProfile(userId);
        }
      })
      .finally(() => {
        if (active) setInitializing(false);
      });

    const { data: subscription } = supabase.auth.onAuthStateChange(async (event, nextSession) => {
      if (!active) return;
      // supabase-js fires this once immediately on subscribe, with the same
      // restored session getSession() above is already loading — event:
      // 'INITIAL_SESSION'. Without this check both calls raced to load the
      // same profile concurrently; harmless most of the time, but a real bug
      // in the missing-profile branch above: both could find no row and
      // both try to insert one, and whichever call's state update landed
      // second — not necessarily the one whose insert actually won — could
      // overwrite an already-correct profile with null. Only react here to
      // an actual change after mount.
      if (event === 'INITIAL_SESSION') return;
      setSession(nextSession);
      await loadProfile(nextSession?.user.id);
    });

    return () => {
      active = false;
      subscription.subscription.unsubscribe();
    };
  }, [loadProfile]);

  const value = useMemo<AuthValue>(
    () => ({
      session,
      user: session?.user ?? null,
      profile,
      initializing,
      needsOnboarding: Boolean(session) && profile !== null && profile.onboarded_at === null,
      setupError,
      refreshProfile: () => loadProfile(session?.user.id),
      signOut: async () => {
        if (session) writeCachedProfile(session.user.id, null);
        await supabase.auth.signOut();
        setProfile(null);
        setSetupError(null);
      },
    }),
    [session, profile, initializing, setupError, loadProfile]
  );

  return <AuthContext value={value}>{children}</AuthContext>;
}

export function useAuth(): AuthValue {
  const value = use(AuthContext);
  if (!value) throw new Error('useAuth must be used inside <AuthProvider>');
  return value;
}
