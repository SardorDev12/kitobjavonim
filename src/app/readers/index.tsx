import { useRouter } from 'expo-router';
import { useMemo, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { InviteSheet } from '@/components/InviteSheet';
import { PillButton, ReaderRow } from '@/components/ReaderRow';
import Ionicons from '@/components/Ionicons';
import { Avatar, BackHeader, HeaderIconButton, LoadingState, Screen, Text, TextField } from '@/components/ui';
import { confirmDialog, showDialog } from '@/features/dialog/dialog';
import { useCoReading } from '@/features/partners/useCoReading';
import { useNow } from '@/features/reading/readingTimer';
import { describeError } from '@/lib/errors';
import { useI18n } from '@/lib/i18n';
import {
  readerIsReading,
  useFriendRequests,
  useFriends,
  useGlobalReaders,
  GLOBAL_PAGE_SIZE,
  useReadersNow,
  useRemoveFriend,
  useRespondFriendRequest,
  useSearchReaders,
  useSendFriendRequest,
  type Reader,
} from '@/lib/queries/partners';
import { useTheme } from '@/theme';

type Tab = 'friends' | 'global' | 'requests';

/**
 * Kitobxonlar: friends (reading now / online / offline), everyone online right
 * now with a name search, and friend requests. Only friends can be invited to
 * read together; everyone else can be sent a friend request.
 */
export default function ReadersScreen() {
  const theme = useTheme();
  const router = useRouter();
  const { t } = useI18n();
  const now = useNow(1000);

  const [tab, setTab] = useState<Tab>('friends');
  const [query, setQuery] = useState('');
  const [inviteOpen, setInviteOpen] = useState(false);
  const [preselect, setPreselect] = useState<string | null>(null);

  const friends = useFriends();
  const [globalLimit, setGlobalLimit] = useState(GLOBAL_PAGE_SIZE);
  const global = useGlobalReaders(globalLimit);
  const requests = useFriendRequests();
  const readersNow = useReadersNow();
  const search = useSearchReaders(query);
  const sendRequest = useSendFriendRequest();
  const respondRequest = useRespondFriendRequest();
  const removeFriend = useRemoveFriend();
  const coReading = useCoReading();

  const searching = query.trim().replace(/^@/, '').length >= 2;
  const incoming = (requests.data ?? []).filter((request) => request.direction === 'incoming');
  const outgoing = (requests.data ?? []).filter((request) => request.direction === 'outgoing');

  const globalGroups = useMemo(() => {
    const list = global.data ?? [];
    return {
      reading: list.filter((reader) => readerIsReading(reader, now)),
      online: list.filter((reader) => reader.is_online && !readerIsReading(reader, now)),
      others: list.filter((reader) => !reader.is_online),
    };
  }, [global.data, now]);

  const friendGroups = useMemo(() => {
    const list = friends.data ?? [];
    return {
      reading: list.filter((reader) => readerIsReading(reader, now)),
      online: list.filter((reader) => reader.is_online && !readerIsReading(reader, now)),
      offline: list.filter((reader) => !reader.is_online),
    };
  }, [friends.data, now]);

  function fail(cause: unknown) {
    void showDialog({ message: describeError(cause, t), cancelLabel: t('common.close'), actions: [] });
  }

  function request(userId: string) {
    sendRequest.mutate(userId, { onError: fail });
  }

  async function confirmRemove(reader: Reader) {
    const ok = await confirmDialog({
      icon: 'people-outline',
      tone: 'danger',
      message: t('readers.removeConfirm', { name: reader.display_name }),
      confirmLabel: t('readers.removeFriend'),
      cancelLabel: t('common.cancel'),
    });
    if (ok) removeFriend.mutate(reader.user_id, { onError: fail });
  }

  function openInvite(friendId: string | null) {
    setPreselect(friendId);
    setInviteOpen(true);
  }

  function pill(label: string, onPress: () => void, tone: 'solid' | 'soft' | 'quiet' = 'solid', disabled = false) {
    const background = tone === 'solid' ? theme.colors.primary : tone === 'soft' ? theme.colors.primarySoft : theme.colors.surfaceSunken;
    const color = tone === 'solid' ? theme.colors.textInverted : tone === 'soft' ? theme.colors.primaryOnSoft : theme.colors.textMuted;
    return (
      <Pressable
        onPress={onPress}
        disabled={disabled}
        accessibilityRole="button"
        style={({ pressed }) => [styles.pill, { backgroundColor: background, borderRadius: theme.radius.pill }, pressed && { opacity: 0.7 }]}
      >
        <Text variant="label" numberOfLines={1} style={{ color, fontWeight: '700' }}>
          {label}
        </Text>
      </Pressable>
    );
  }

  function friendAction(reader: Reader) {
    return readerIsReading(reader, now)
      ? pill(t('readers.join'), () => void coReading.joinFriend(reader.user_id), 'soft', coReading.busy)
      : pill(t('readers.invite'), () => openInvite(reader.user_id), reader.is_online ? 'solid' : 'quiet');
  }

  function discoverAction(reader: Reader) {
    if (reader.relation === 'friend') return friendAction(reader);
    if (reader.relation === 'request_sent') return pill(t('readers.requestSent'), () => {}, 'quiet', true);
    if (reader.relation === 'request_received' && reader.friendship_id) {
      return pill(t('readers.accept'), () => respondRequest.mutate({ friendshipId: reader.friendship_id!, accept: true }, { onError: fail }));
    }
    return pill(t('readers.addFriend'), () => request(reader.user_id), 'solid', sendRequest.isPending);
  }

  function section(title: string, count?: number) {
    return (
      <Text variant="micro" color="textSubtle" style={{ letterSpacing: 0.8, marginTop: theme.spacing.lg, marginBottom: 2 }}>
        {`${title.toUpperCase()}${count != null ? ` · ${count}` : ''}`}
      </Text>
    );
  }

  const unavailable = friends.isError && global.isError;
  const tabs: { key: Tab; label: string }[] = [
    { key: 'friends', label: t('readers.tab.friends') },
    { key: 'global', label: t('readers.tab.global') },
    { key: 'requests', label: incoming.length > 0 ? `${t('readers.tab.requests')} ${incoming.length}` : t('readers.tab.requests') },
  ];

  const header = (
    <BackHeader
      size="page"
      right={<HeaderIconButton icon="settings-outline" label={t('readers.settings.title')} onPress={() => router.push('/readers/settings')} />}
    />
  );

  return (
    <View style={styles.fill}>
      {header}
      <Screen size="page" scroll scrollTopKey="readers">
        <View style={{ gap: theme.spacing.md }}>
          <View style={styles.titleRow}>
            <Text variant="display" style={{ flex: 1 }}>
              {t('readers.title')}
            </Text>
            {(readersNow.data ?? 0) > 0 ? (
              <View style={[styles.live, { backgroundColor: theme.colors.primarySoft, borderRadius: theme.radius.pill }]}>
                <View style={[styles.liveDot, { backgroundColor: theme.colors.success }]} />
                <Text variant="caption" style={{ color: theme.colors.primaryOnSoft, fontWeight: '700' }}>
                  {t('readers.livePill', { count: readersNow.data ?? 0 })}
                </Text>
              </View>
            ) : null}
          </View>

          <View style={[styles.tabs, { backgroundColor: theme.colors.surfaceSunken, borderRadius: theme.radius.md }]}>
            {tabs.map((item) => {
              const active = tab === item.key;
              return (
                <Pressable
                  key={item.key}
                  onPress={() => setTab(item.key)}
                  accessibilityRole="tab"
                  accessibilityState={{ selected: active }}
                  style={[styles.tab, { borderRadius: theme.radius.sm, backgroundColor: active ? theme.colors.primary : 'transparent' }]}
                >
                  <Text variant="label" numberOfLines={1} style={{ color: active ? theme.colors.textInverted : theme.colors.textMuted, fontWeight: '700' }}>
                    {item.label}
                  </Text>
                </Pressable>
              );
            })}
          </View>

          {unavailable ? (
            <Text variant="body" color="textMuted" style={{ textAlign: 'center', marginTop: theme.spacing.xl }}>
              {t('readers.unavailable')}
            </Text>
          ) : null}

          {/* Friends ----------------------------------------------------- */}
          {!unavailable && tab === 'friends' ? (
            friends.isPending ? (
              <LoadingState />
            ) : (friends.data ?? []).length === 0 ? (
              <Text variant="body" color="textMuted" style={{ textAlign: 'center', marginTop: theme.spacing.xl }}>
                {t('readers.empty.friends')}
              </Text>
            ) : (
              <View>
                {(
                  [
                    ['reading', friendGroups.reading, t('readers.section.reading')],
                    ['online', friendGroups.online, t('readers.section.online')],
                    ['offline', friendGroups.offline, t('readers.section.offline')],
                  ] as const
                ).map(([key, list, title]) =>
                  list.length === 0 ? null : (
                    <View key={key}>
                      {section(title, list.length)}
                      {list.map((reader) => (
                        <ReaderRow key={reader.user_id} reader={reader} now={now} action={friendAction(reader)} onPress={() => void confirmRemove(reader)} />
                      ))}
                    </View>
                  )
                )}
              </View>
            )
          ) : null}

          {/* Online + search --------------------------------------------- */}
          {!unavailable && tab === 'global' ? (
            <View>
              <TextField
                value={query}
                onChangeText={setQuery}
                placeholder={t('readers.search')}
                autoCapitalize="none"
                autoCorrect={false}
                returnKeyType="search"
                trailing={
                  query ? (
                    <Pressable onPress={() => setQuery('')} hitSlop={8} accessibilityLabel={t('common.clear')}>
                      <Ionicons name="close-circle" size={18} color={theme.colors.textSubtle} />
                    </Pressable>
                  ) : (
                    <Ionicons name="search" size={18} color={theme.colors.textSubtle} />
                  )
                }
              />
              {searching ? (
                search.isPending ? (
                  <LoadingState />
                ) : (search.data ?? []).length === 0 ? (
                  <Text variant="body" color="textMuted" style={{ textAlign: 'center', marginTop: theme.spacing.xl }}>
                    {t('readers.noResults')}
                  </Text>
                ) : (
                  (search.data ?? []).map((reader) => (
                    <ReaderRow key={reader.user_id} reader={reader} now={now} action={discoverAction(reader)} />
                  ))
                )
              ) : global.isPending ? (
                <LoadingState />
              ) : (global.data ?? []).length === 0 ? (
                <Text variant="body" color="textMuted" style={{ textAlign: 'center', marginTop: theme.spacing.xl }}>
                  {t('readers.empty.global')}
                </Text>
              ) : (
                <View>
                  {(
                    [
                      ['reading', globalGroups.reading, t('readers.section.reading')],
                      ['online', globalGroups.online, t('readers.section.online')],
                      ['others', globalGroups.others, t('readers.section.others')],
                    ] as const
                  ).map(([key, list, title]) =>
                    list.length === 0 ? null : (
                      <View key={key}>
                        {section(title)}
                        {list.map((reader) => (
                          <ReaderRow key={reader.user_id} reader={reader} now={now} action={discoverAction(reader)} />
                        ))}
                      </View>
                    )
                  )}
                  {(global.data ?? []).length >= globalLimit ? (
                    <View style={{ alignItems: 'center', marginTop: theme.spacing.md }}>
                      <PillButton label={t('readers.more')} tone="soft" onPress={() => setGlobalLimit((current) => current + GLOBAL_PAGE_SIZE)} />
                    </View>
                  ) : null}
                </View>
              )}
            </View>
          ) : null}

          {/* Requests ---------------------------------------------------- */}
          {!unavailable && tab === 'requests' ? (
            requests.isPending ? (
              <LoadingState />
            ) : incoming.length + outgoing.length === 0 ? (
              <Text variant="body" color="textMuted" style={{ textAlign: 'center', marginTop: theme.spacing.xl }}>
                {t('readers.empty.requests')}
              </Text>
            ) : (
              <View>
                {incoming.length > 0 ? section(t('readers.incoming'), incoming.length) : null}
                {incoming.map((request) => (
                  <RequestRow
                    key={request.friendship_id}
                    name={request.display_name}
                    avatar={request.avatar_url}
                    actions={
                      <View style={styles.actions}>
                        {pill(t('readers.accept'), () => respondRequest.mutate({ friendshipId: request.friendship_id, accept: true }, { onError: fail }))}
                        <Pressable
                          onPress={() => respondRequest.mutate({ friendshipId: request.friendship_id, accept: false }, { onError: fail })}
                          accessibilityRole="button"
                          accessibilityLabel={t('readers.decline')}
                          hitSlop={8}
                          style={[styles.decline, { backgroundColor: theme.colors.surfaceSunken }]}
                        >
                          <Ionicons name="close" size={18} color={theme.colors.textMuted} />
                        </Pressable>
                      </View>
                    }
                  />
                ))}
                {outgoing.length > 0 ? section(t('readers.outgoing'), outgoing.length) : null}
                {outgoing.map((request) => (
                  <RequestRow
                    key={request.friendship_id}
                    name={request.display_name}
                    avatar={request.avatar_url}
                    actions={pill(t('readers.cancelRequest'), () => removeFriend.mutate(request.user_id, { onError: fail }), 'quiet')}
                  />
                ))}
              </View>
            )
          ) : null}
        </View>
      </Screen>

      <InviteSheet
        visible={inviteOpen}
        onClose={() => setInviteOpen(false)}
        friends={friends.data ?? []}
        preselect={preselect}
        busy={coReading.busy}
        onSend={(ids) => {
          setInviteOpen(false);
          void coReading.startWith(ids);
        }}
      />
    </View>
  );
}

function RequestRow({ name, avatar, actions }: { name: string; avatar: string | null; actions: React.ReactNode }) {
  const theme = useTheme();
  return (
    <View style={[styles.requestRow, { paddingVertical: theme.spacing.sm, gap: theme.spacing.md }]}>
      <Avatar uri={avatar} name={name} size={44} />
      <Text variant="bodyStrong" numberOfLines={1} style={{ flex: 1, minWidth: 0 }}>
        {name}
      </Text>
      {actions}
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  live: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingVertical: 5, paddingHorizontal: 10 },
  liveDot: { width: 8, height: 8, borderRadius: 4 },
  tabs: { flexDirection: 'row', padding: 3, gap: 2 },
  tab: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingVertical: 9 },
  pill: { paddingHorizontal: 14, paddingVertical: 8, alignItems: 'center', justifyContent: 'center' },
  actions: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  decline: { width: 34, height: 34, borderRadius: 17, alignItems: 'center', justifyContent: 'center' },
  requestRow: { flexDirection: 'row', alignItems: 'center' },
});
