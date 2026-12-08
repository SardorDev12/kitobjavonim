import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { useAuth } from '@/features/auth/AuthProvider';
import { supabase } from '@/lib/supabase';

import { queryKeys } from './keys';

/**
 * "Kitobxonlar" — friends, who is online, who is reading now, and reading a
 * session together. Everything goes through the functions in
 * 0042_reading_partners.sql: they are what keep a person's online / reading
 * status visible only to the people they chose. Nothing here knows which book
 * anyone is reading.
 */

export type ShareStatus = 'everyone' | 'friends' | 'nobody';

export type PartnerSettings = {
  share_status: ShareStatus;
  accept_requests: boolean;
  accept_invites: boolean;
};

export const DEFAULT_PARTNER_SETTINGS: PartnerSettings = {
  share_status: 'friends',
  accept_requests: true,
  accept_invites: true,
};

export type Relation = 'friend' | 'request_sent' | 'request_received' | 'none';

export type Reader = {
  user_id: string;
  display_name: string;
  avatar_url: string | null;
  relation: Relation;
  friendship_id: string | null;
  is_online: boolean;
  /** When the running timer ends — set only while the person is reading and lets me see it. */
  reading_until: string | null;
  co_session_id: string | null;
  /** How many books this reader has finished (the number only, never which books). */
  finished_count: number | null;
};

export type FriendRequest = {
  friendship_id: string;
  user_id: string;
  display_name: string;
  avatar_url: string | null;
  direction: 'incoming' | 'outgoing';
};

export type CoSessionInfo = {
  session_id: string;
  started_at: string;
  duration_sec: number;
};

export type CoInvite = {
  session_id: string;
  host_id: string;
  host_name: string;
  host_avatar: string | null;
  started_at: string;
  duration_sec: number;
};

export type CoMember = {
  user_id: string;
  display_name: string;
  avatar_url: string | null;
  status: 'joined' | 'invited';
};

/** How often the lists refresh while a screen showing them is open. */
const LIST_REFRESH_MS = 15_000;

export function readerIsReading(reader: Reader, now: number = Date.now()): boolean {
  return reader.reading_until !== null && Date.parse(reader.reading_until) > now;
}

export function usePartnerSettings() {
  const { user } = useAuth();
  return useQuery({
    queryKey: queryKeys.partners.settings(user?.id ?? 'anonymous'),
    enabled: Boolean(user),
    queryFn: async (): Promise<PartnerSettings> => {
      const { data, error } = await supabase
        .from('partner_settings')
        .select('share_status, accept_requests, accept_invites')
        .eq('user_id', user!.id)
        .maybeSingle();
      if (error) throw error;
      return (data as PartnerSettings | null) ?? DEFAULT_PARTNER_SETTINGS;
    },
  });
}

export function useUpdatePartnerSettings() {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (patch: Partial<PartnerSettings>) => {
      const current = queryClient.getQueryData<PartnerSettings>(queryKeys.partners.settings(user!.id)) ?? DEFAULT_PARTNER_SETTINGS;
      const { error } = await supabase
        .from('partner_settings')
        .upsert({ user_id: user!.id, ...current, ...patch, updated_at: new Date().toISOString() });
      if (error) throw error;
    },
    onMutate: async (patch) => {
      const key = queryKeys.partners.settings(user!.id);
      const previous = queryClient.getQueryData<PartnerSettings>(key);
      queryClient.setQueryData<PartnerSettings>(key, { ...(previous ?? DEFAULT_PARTNER_SETTINGS), ...patch });
      return { previous };
    },
    onError: (_error, _patch, context) => {
      if (context?.previous) queryClient.setQueryData(queryKeys.partners.settings(user!.id), context.previous);
    },
    onSettled: () => queryClient.invalidateQueries({ queryKey: queryKeys.partners.all }),
  });
}

/** The anonymous "N people are reading right now" total. */
export function useReadersNow() {
  const { user } = useAuth();
  return useQuery({
    queryKey: queryKeys.partners.readersNow,
    enabled: Boolean(user),
    refetchInterval: LIST_REFRESH_MS,
    queryFn: async (): Promise<number> => {
      const { data, error } = await supabase.rpc('partner_readers_now');
      if (error) throw error;
      return Number(data ?? 0);
    },
  });
}

export function useFriends() {
  const { user } = useAuth();
  return useQuery({
    queryKey: queryKeys.partners.friends(user?.id ?? 'anonymous'),
    enabled: Boolean(user),
    refetchInterval: LIST_REFRESH_MS,
    queryFn: async (): Promise<Reader[]> => {
      const { data, error } = await supabase.rpc('partner_list_friends');
      if (error) throw error;
      return (data ?? []) as Reader[];
    },
  });
}

/** Every reader in the app (the "Global" tab): reading now first, then online, then by name. */
export const GLOBAL_PAGE_SIZE = 50;

export function useGlobalReaders(limit: number) {
  const { user } = useAuth();
  return useQuery({
    queryKey: queryKeys.partners.global(user?.id ?? 'anonymous', limit),
    enabled: Boolean(user),
    refetchInterval: LIST_REFRESH_MS,
    placeholderData: (previous) => previous,
    queryFn: async (): Promise<Reader[]> => {
      const { data, error } = await supabase.rpc('partner_list_global', { p_limit: limit, p_offset: 0 });
      if (error) throw error;
      return (data ?? []) as Reader[];
    },
  });
}

/** Find readers by name or @telegram username (two letters or more). */
export function useSearchReaders(query: string) {
  const { user } = useAuth();
  const term = query.trim();
  return useQuery({
    queryKey: queryKeys.partners.search(user?.id ?? 'anonymous', term),
    enabled: Boolean(user) && term.replace(/^@/, '').length >= 2,
    queryFn: async (): Promise<Reader[]> => {
      const { data, error } = await supabase.rpc('partner_search', { p_query: term });
      if (error) throw error;
      return (data ?? []) as Reader[];
    },
  });
}

export function useFriendRequests() {
  const { user } = useAuth();
  return useQuery({
    queryKey: queryKeys.partners.requests(user?.id ?? 'anonymous'),
    enabled: Boolean(user),
    refetchInterval: LIST_REFRESH_MS,
    queryFn: async (): Promise<FriendRequest[]> => {
      const { data, error } = await supabase.rpc('partner_requests');
      if (error) throw error;
      return (data ?? []) as FriendRequest[];
    },
  });
}

function useInvalidatePartners() {
  const queryClient = useQueryClient();
  return () => queryClient.invalidateQueries({ queryKey: queryKeys.partners.all });
}

export function useSendFriendRequest() {
  const invalidate = useInvalidatePartners();
  return useMutation({
    mutationFn: async (userId: string) => {
      const { error } = await supabase.rpc('partner_friend_request', { p_to: userId });
      if (error) throw error;
    },
    onSuccess: invalidate,
  });
}

export function useRespondFriendRequest() {
  const invalidate = useInvalidatePartners();
  return useMutation({
    mutationFn: async ({ friendshipId, accept }: { friendshipId: string; accept: boolean }) => {
      const { error } = await supabase.rpc('partner_friend_respond', { p_id: friendshipId, p_accept: accept });
      if (error) throw error;
    },
    onSuccess: invalidate,
  });
}

/** Unfriend, cancel a request I sent, or decline one. */
export function useRemoveFriend() {
  const invalidate = useInvalidatePartners();
  return useMutation({
    mutationFn: async (userId: string) => {
      const { error } = await supabase.rpc('partner_friend_remove', { p_user: userId });
      if (error) throw error;
    },
    onSuccess: invalidate,
  });
}

// -----------------------------------------------------------------------------
// Reading together
// -----------------------------------------------------------------------------

/** Starts a shared session now and invites friends. Returns the session to run. */
export function useCreateCoSession() {
  const invalidate = useInvalidatePartners();
  return useMutation({
    mutationFn: async ({ invitees, duration }: { invitees: string[]; duration: number }): Promise<CoSessionInfo> => {
      const { data, error } = await supabase.rpc('co_create', { p_started: null, p_duration: duration, p_invitees: invitees });
      if (error) throw error;
      return data as CoSessionInfo;
    },
    onSuccess: invalidate,
  });
}

/** Joins a friend who is reading right now. */
export function useJoinFriendReading() {
  const invalidate = useInvalidatePartners();
  return useMutation({
    mutationFn: async (friendId: string): Promise<CoSessionInfo> => {
      const { data, error } = await supabase.rpc('co_join_friend', { p_friend: friendId });
      if (error) throw error;
      return data as CoSessionInfo;
    },
    onSuccess: invalidate,
  });
}

export function useRespondCoInvite() {
  const invalidate = useInvalidatePartners();
  return useMutation({
    mutationFn: async ({ sessionId, accept }: { sessionId: string; accept: boolean }): Promise<CoSessionInfo | null> => {
      const { data, error } = await supabase.rpc('co_respond', { p_session: sessionId, p_accept: accept });
      if (error) throw error;
      return (data as CoSessionInfo | null) ?? null;
    },
    onSuccess: invalidate,
  });
}

export function useCoInvites() {
  const { user } = useAuth();
  return useQuery({
    queryKey: queryKeys.partners.invites(user?.id ?? 'anonymous'),
    enabled: Boolean(user),
    refetchInterval: 10_000,
    queryFn: async (): Promise<CoInvite[]> => {
      const { data, error } = await supabase.rpc('co_invites');
      if (error) throw error;
      return (data ?? []) as CoInvite[];
    },
  });
}

/** Who is in a shared session (joined first, then those still invited). */
export function useCoMembers(sessionId: string | undefined) {
  return useQuery({
    queryKey: queryKeys.partners.members(sessionId ?? 'none'),
    enabled: Boolean(sessionId),
    refetchInterval: 10_000,
    queryFn: async (): Promise<CoMember[]> => {
      const { data, error } = await supabase.rpc('co_members', { p_session: sessionId });
      if (error) throw error;
      return (data ?? []) as CoMember[];
    },
  });
}
