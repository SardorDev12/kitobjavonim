import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import Ionicons from '@/components/Ionicons';
import { Avatar, Button, Sheet, Text } from '@/components/ui';
import { SESSION_SECONDS } from '@/features/reading/readingTimer';
import { useI18n } from '@/lib/i18n';
import type { Reader } from '@/lib/queries/partners';
import { useTheme } from '@/theme';

/**
 * Invite friends to read together: pick one or more, send. The invitation
 * carries no book — everyone reads their own — only the shared start and length.
 */
export function InviteSheet({
  visible,
  onClose,
  friends,
  preselect,
  busy,
  onSend,
}: {
  visible: boolean;
  onClose: () => void;
  friends: Reader[];
  preselect: string | null;
  busy: boolean;
  onSend: (friendIds: string[]) => void;
}) {
  const theme = useTheme();
  const { t } = useI18n();
  const [picked, setPicked] = useState<string[]>([]);

  useEffect(() => {
    if (visible) setPicked(preselect ? [preselect] : []);
  }, [visible, preselect]);

  function toggle(id: string) {
    setPicked((current) => (current.includes(id) ? current.filter((x) => x !== id) : [...current, id]));
  }

  return (
    <Sheet visible={visible} onClose={onClose} title={t('readers.invite.title')}>
      <Text variant="caption" color="textMuted">
        {t('readers.invite.sub', { minutes: Math.round(SESSION_SECONDS / 60) })}
      </Text>
      {friends.length === 0 ? (
        <Text variant="body" color="textMuted" style={{ marginTop: theme.spacing.lg }}>
          {t('readers.invite.noFriends')}
        </Text>
      ) : (
        <View style={{ marginTop: theme.spacing.sm }}>
          {friends.map((friend) => {
            const on = picked.includes(friend.user_id);
            return (
              <Pressable
                key={friend.user_id}
                onPress={() => toggle(friend.user_id)}
                accessibilityRole="checkbox"
                accessibilityState={{ checked: on }}
                style={({ pressed }) => [styles.row, { paddingVertical: theme.spacing.sm, gap: theme.spacing.md }, pressed && { opacity: 0.7 }]}
              >
                <Avatar uri={friend.avatar_url} name={friend.display_name} size={40} />
                <View style={{ flex: 1, minWidth: 0 }}>
                  <Text variant="bodyStrong" numberOfLines={1}>
                    {friend.display_name}
                  </Text>
                  <Text variant="caption" color="textMuted">
                    {friend.is_online ? t('readers.statusOnline') : t('readers.statusOffline')}
                  </Text>
                </View>
                <View
                  style={[
                    styles.check,
                    { borderColor: on ? theme.colors.primary : theme.colors.borderStrong, backgroundColor: on ? theme.colors.primary : 'transparent' },
                  ]}
                >
                  {on ? <Ionicons name="checkmark" size={15} color={theme.colors.textInverted} /> : null}
                </View>
              </Pressable>
            );
          })}
        </View>
      )}
      <Button
        title={t('readers.invite.send', { count: picked.length })}
        block
        disabled={picked.length === 0}
        loading={busy}
        onPress={() => onSend(picked)}
        style={{ marginTop: theme.spacing.md }}
      />
    </Sheet>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center' },
  check: { width: 24, height: 24, borderRadius: 12, borderWidth: 2, alignItems: 'center', justifyContent: 'center' },
});
