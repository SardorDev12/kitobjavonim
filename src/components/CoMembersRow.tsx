import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import Ionicons from '@/components/Ionicons';
import { Avatar, Sheet, Text } from '@/components/ui';
import { useAuth } from '@/features/auth/AuthProvider';
import { useI18n } from '@/lib/i18n';
import { useCoMembers, type CoMember } from '@/lib/queries/partners';
import { useTheme } from '@/theme';

const SHOWN = 2;

/**
 * The other readers of a shared session. People who have joined (started their
 * own timer) are listed under "Birga o‘qiyapti"; people only invited, under
 * "Taklif qilingan" and drawn dimmed — they move up the moment they start. Each
 * group shows the first two, then a "+N" circle that opens the full list.
 */
export function CoMembersRow({ sessionId }: { sessionId: string }) {
  const theme = useTheme();
  const { t } = useI18n();
  const { user } = useAuth();
  const { data: members } = useCoMembers(sessionId);
  const [allOpen, setAllOpen] = useState(false);

  const others = (members ?? []).filter((member) => member.user_id !== user?.id);
  if (others.length === 0) return null;

  // "Reading together" only once they have joined (started their own timer);
  // until then they are just invited.
  const joined = others.filter((member) => member.status === 'joined');
  const invited = others.filter((member) => member.status === 'invited');

  return (
    <View style={{ alignItems: 'center', marginTop: theme.spacing.lg, gap: theme.spacing.lg }}>
      {joined.length > 0 ? <Group title={t('readers.together')} list={joined} onMore={() => setAllOpen(true)} /> : null}
      {invited.length > 0 ? <Group title={t('readers.togetherInvited')} list={invited} onMore={() => setAllOpen(true)} /> : null}

      <Sheet visible={allOpen} onClose={() => setAllOpen(false)} title={t('readers.togetherAll')}>
        {others.map((member) => (
          <View key={member.user_id} style={[styles.listRow, { gap: theme.spacing.md, paddingVertical: theme.spacing.sm }]}>
            <Avatar uri={member.avatar_url} name={member.display_name} size={40} />
            <View style={{ flex: 1, minWidth: 0 }}>
              <Text variant="bodyStrong" numberOfLines={1}>
                {member.display_name}
              </Text>
              <Text variant="caption" color={member.status === 'joined' ? 'primary' : 'textMuted'}>
                {member.status === 'joined' ? t('readers.togetherJoined') : t('readers.togetherInvited')}
              </Text>
            </View>
          </View>
        ))}
      </Sheet>
    </View>
  );
}

/** One titled row of readers: the first two, then a "+N" circle that opens the full list. */
function Group({ title, list, onMore }: { title: string; list: CoMember[]; onMore: () => void }) {
  const theme = useTheme();
  const { t } = useI18n();
  const shown = list.slice(0, SHOWN);
  const extra = list.length - shown.length;

  return (
    <View style={{ alignItems: 'center', gap: theme.spacing.sm }}>
      <Text variant="micro" style={{ color: theme.colors.textMuted, letterSpacing: 0.8 }}>
        {title.toUpperCase()}
      </Text>
      <View style={{ flexDirection: 'row', gap: theme.spacing.lg }}>
        {shown.map((member) => (
          <Person key={member.user_id} member={member} />
        ))}
        {extra > 0 ? (
          <Pressable onPress={onMore} accessibilityRole="button" accessibilityLabel={t('readers.togetherAll')} style={{ alignItems: 'center', gap: 4 }}>
            <View style={[styles.more, { backgroundColor: theme.colors.surfaceRaised, borderColor: theme.colors.border }]}>
              <Text variant="bodyStrong" style={{ color: theme.colors.text }}>
                +{extra}
              </Text>
            </View>
            <Ionicons name="ellipsis-horizontal" size={14} color={theme.colors.textMuted} />
          </Pressable>
        ) : null}
      </View>
    </View>
  );
}

function Person({ member }: { member: CoMember }) {
  const theme = useTheme();
  return (
    <View style={{ alignItems: 'center', gap: 4, opacity: member.status === 'joined' ? 1 : 0.5, maxWidth: 80 }}>
      <Avatar uri={member.avatar_url} name={member.display_name} size={44} />
      <Text variant="micro" numberOfLines={1} style={{ color: theme.colors.textMuted }}>
        {member.display_name.split(' ')[0]}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  more: { width: 44, height: 44, borderRadius: 22, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  listRow: { flexDirection: 'row', alignItems: 'center' },
});
