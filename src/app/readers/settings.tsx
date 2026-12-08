import { Pressable, StyleSheet, View } from 'react-native';

import { BackHeader, Card, Screen, Text, Toggle } from '@/components/ui';
import { useRealtimeStatus } from '@/features/partners/PartnersRealtime';
import { useI18n } from '@/lib/i18n';
import { DEFAULT_PARTNER_SETTINGS, usePartnerSettings, useUpdatePartnerSettings, type ShareStatus } from '@/lib/queries/partners';
import { useTheme } from '@/theme';

const OPTIONS: ShareStatus[] = ['everyone', 'friends', 'nobody'];

/** Who sees my online / reading status, and whether I accept friend requests and invitations. */
export default function ReaderSettingsScreen() {
  const theme = useTheme();
  const { t } = useI18n();
  const { data } = usePartnerSettings();
  const update = useUpdatePartnerSettings();
  const settings = data ?? DEFAULT_PARTNER_SETTINGS;
  const live = useRealtimeStatus();

  return (
    <View style={styles.fill}>
      <BackHeader size="form" />
      <Screen size="form" scroll>
        <View style={{ gap: theme.spacing.lg }}>
          <Text variant="display">{t('readers.settings.title')}</Text>

          <Card>
            <Text variant="bodyStrong">{t('readers.settings.status')}</Text>
            <Text variant="caption" color="textMuted">
              {t('readers.settings.statusHint')}
            </Text>
            <View style={[styles.segments, { backgroundColor: theme.colors.surfaceSunken, borderRadius: theme.radius.md, marginTop: theme.spacing.md }]}>
              {OPTIONS.map((option) => {
                const active = settings.share_status === option;
                return (
                  <Pressable
                    key={option}
                    onPress={() => update.mutate({ share_status: option })}
                    accessibilityRole="radio"
                    accessibilityState={{ selected: active }}
                    style={[styles.segment, { borderRadius: theme.radius.sm, backgroundColor: active ? theme.colors.primary : 'transparent' }]}
                  >
                    <Text variant="label" numberOfLines={1} style={{ color: active ? theme.colors.textInverted : theme.colors.textMuted, fontWeight: '700' }}>
                      {t(`readers.share.${option}`)}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          </Card>

          <Card>
            <Toggle
              label={t('readers.settings.requests')}
              hint={t('readers.settings.requestsHint')}
              value={settings.accept_requests}
              onChange={(value) => update.mutate({ accept_requests: value })}
            />
            <View style={{ height: theme.spacing.md }} />
            <Toggle
              label={t('readers.settings.invites')}
              hint={t('readers.settings.invitesHint')}
              value={settings.accept_invites}
              onChange={(value) => update.mutate({ accept_invites: value })}
            />
          </Card>

          <Text variant="caption" color="textSubtle">
            {t('readers.settings.anon')}
          </Text>

          <Text variant="caption" color={live.status === 'live' ? 'primary' : 'textMuted'}>
            {live.status === 'live'
              ? t('readers.live.on')
              : live.status === 'connecting'
                ? t('readers.live.connecting')
                : `${t('readers.live.off')}${live.error ? ` (${live.error})` : ''}`}
          </Text>
        </View>
      </Screen>
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  segments: { flexDirection: 'row', padding: 3, gap: 2 },
  segment: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingVertical: 9 },
});
