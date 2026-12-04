import { useRouter } from 'expo-router';
import * as Updates from 'expo-updates';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Alert, Linking, Platform, Pressable, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Avatar, Button, Card, Divider, ListRow, Screen, Sheet, Text } from '@/components/ui';
import { useAuth } from '@/features/auth/AuthProvider';
import { getTelegramOidcConfig } from '@/features/auth/telegramOidc';
import { useManualUpdateCheck } from '@/features/updates/manualUpdate';
import { formatMonthYear } from '@/lib/format';
import { LOCALE_LABELS, LOCALES, useI18n, type Locale } from '@/lib/i18n';
import { SUPPORT_EMAIL } from '@/lib/legalContent';
import { useUpdateProfile } from '@/lib/queries/profile';
import { useLocationOptions } from '@/lib/queries/reference';
import { THEME_MODES, useTheme } from '@/theme';

export default function ProfileScreen() {
  const theme = useTheme();
  const { t, locale, setLocale } = useI18n();
  const router = useRouter();
  const insets = useSafeAreaInsets();

  const { profile, signOut } = useAuth();
  const locations = useLocationOptions();
  const updateProfile = useUpdateProfile();

  const [languageOpen, setLanguageOpen] = useState(false);
  const [appearanceOpen, setAppearanceOpen] = useState(false);
  const updateCheck = useManualUpdateCheck();

  // The new version is downloaded; ask before restarting into it.
  useEffect(() => {
    if (updateCheck.status !== 'ready') return;
    Alert.alert(t('update.readyTitle'), t('update.readyBody'), [
      { text: t('update.notNow'), style: 'cancel' },
      { text: t('update.restart'), onPress: updateCheck.restart },
    ]);
    // Only meant to fire when the status becomes 'ready'.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [updateCheck.status]);

  const location = locations.describe(profile?.district_id ?? null, profile?.region_id ?? null);

  function confirmSignOut() {
    if (Platform.OS === 'web') {
      if (globalThis.confirm(t('profile.signOutConfirm'))) void signOut();
      return;
    }

    Alert.alert('', t('profile.signOutConfirm'), [
      { text: t('common.cancel'), style: 'cancel' },
      { text: t('auth.signOut'), style: 'destructive', onPress: () => void signOut() },
    ]);
  }

  function chooseLocale(next: Locale) {
    setLocale(next);
    // Mirrored onto the profile so the choice follows the user to a new device.
    updateProfile.mutate({ preferred_locale: next });
    setLanguageOpen(false);
  }

  return (
    <Screen scroll size="page">
      <View style={{ gap: theme.spacing.xl, paddingTop: insets.top + theme.spacing.md }}>
        <View style={[styles.identity, { gap: theme.spacing.md }]}>
          <Avatar uri={profile?.avatar_url} name={profile?.display_name} size={72} />

          <View style={styles.identityText}>
            <Text variant="title">{profile?.display_name || t('profile.title')}</Text>
            {location ? (
              <Text variant="body" color="textMuted">
                {location}
              </Text>
            ) : null}
            {profile?.created_at ? (
              <Text variant="caption" color="textSubtle">
                {t('profile.memberSince', { date: formatMonthYear(profile.created_at, locale) })}
              </Text>
            ) : null}
          </View>
        </View>

        <Card padded={false}>
          <ListRow
            icon="person-outline"
            label={t('profile.edit')}
            onPress={() => router.push('/settings/profile')}
          />
          <Divider inset={theme.spacing.lg} />
          <ListRow
            icon="lock-closed-outline"
            label={t('security.title')}
            onPress={() => router.push('/settings/security')}
          />
          <Divider inset={theme.spacing.lg} />
          <ListRow
            icon="cloud-upload-outline"
            label={t('import.title')}
            onPress={() => router.push('/library/import')}
          />
          <Divider inset={theme.spacing.lg} />
          <ListRow
            icon="heart-outline"
            label={t('wishlist.title')}
            onPress={() => router.push('/wishlist')}
          />
          <Divider inset={theme.spacing.lg} />
          <ListRow
            icon="people-outline"
            label={t('household.title')}
            onPress={() => router.push('/settings/household')}
          />
          <Divider inset={theme.spacing.lg} />
          <ListRow
            icon="language-outline"
            label={t('profile.language')}
            value={LOCALE_LABELS[locale]}
            onPress={() => setLanguageOpen(true)}
          />
          <Divider inset={theme.spacing.lg} />
          <ListRow
            icon={theme.scheme === 'dark' ? 'moon-outline' : 'sunny-outline'}
            label={t('profile.appearance')}
            value={t(`profile.appearance.${theme.mode}`)}
            onPress={() => setAppearanceOpen(true)}
          />
          <Divider inset={theme.spacing.lg} />
          {updateCheck.supported ? (
            <>
              <ListRow
                icon="cloud-download-outline"
                label={t('update.check')}
                value={
                  updateCheck.status === 'checking'
                    ? t('update.checking')
                    : updateCheck.status === 'downloading'
                      ? t('update.downloading')
                      : updateCheck.status === 'upToDate'
                        ? t('update.upToDate')
                        : updateCheck.status === 'error'
                          ? t('update.checkFailed')
                          : undefined
                }
                disabled={updateCheck.status === 'checking' || updateCheck.status === 'downloading'}
                onPress={updateCheck.status === 'ready' ? updateCheck.restart : () => void updateCheck.check()}
                trailing={
                  updateCheck.status === 'checking' || updateCheck.status === 'downloading' ? (
                    <ActivityIndicator size="small" color={theme.colors.primary} />
                  ) : undefined
                }
              />
              <Divider inset={theme.spacing.lg} />
            </>
          ) : null}
          <ListRow
            icon="document-text-outline"
            label={t('legal.termsOfService')}
            onPress={() => router.push('/legal/terms')}
          />
          <Divider inset={theme.spacing.lg} />
          <ListRow
            icon="shield-checkmark-outline"
            label={t('legal.privacyPolicy')}
            onPress={() => router.push('/legal/privacy')}
          />
          <Divider inset={theme.spacing.lg} />
          <ListRow
            icon="mail-outline"
            label={t('profile.sendInquiry')}
            onPress={() => void Linking.openURL(`mailto:${SUPPORT_EMAIL}`)}
          />
        </Card>

        <Button title={t('auth.signOut')} variant="secondary" fullWidth onPress={confirmSignOut} />

        <BuildInfo />
      </View>

      <Sheet visible={languageOpen} onClose={() => setLanguageOpen(false)} title={t('profile.language')}>
        {LOCALES.map((option, index) => (
          <View key={option}>
            {index > 0 ? <Divider /> : null}
            <ListRow
              label={LOCALE_LABELS[option]}
              onPress={() => chooseLocale(option)}
              trailing={
                option === locale ? (
                  <Text variant="label" color="primary">
                    ✓
                  </Text>
                ) : null
              }
            />
          </View>
        ))}
      </Sheet>

      <Sheet visible={appearanceOpen} onClose={() => setAppearanceOpen(false)} title={t('profile.appearance')}>
        {THEME_MODES.map((option, index) => (
          <View key={option}>
            {index > 0 ? <Divider /> : null}
            <ListRow
              label={t(`profile.appearance.${option}`)}
              onPress={() => {
                theme.setMode(option);
                setAppearanceOpen(false);
              }}
              trailing={
                option === theme.mode ? (
                  <Text variant="label" color="primary">
                    ✓
                  </Text>
                ) : null
              }
            />
          </View>
        ))}
      </Sheet>

    </Screen>
  );
}

/** Same row rhythm as ListRow, plus a swatch of the theme's own primary
 *  color — a hex/name alone doesn't actually show what's being picked. */
const styles = StyleSheet.create({
  identity: { flexDirection: 'row', alignItems: 'center' },
  identityText: { flex: 1, gap: 2 },
});

/**
 * A one-line build stamp at the bottom of Profile: the installed version, which
 * JavaScript is running (the code built into the app, or an over-the-air update
 * and its id), and which return link Telegram sign-in would use. Small and grey
 * on purpose — it's for diagnosing "did the update arrive?", not for reading.
 */
function BuildInfo() {
  const [telegramLink, setTelegramLink] = useState<string>('…');
  useEffect(() => {
    let cancelled = false;
    getTelegramOidcConfig()
      .then((config) => {
        if (cancelled) return;
        if (!config) setTelegramLink('off');
        else setTelegramLink(Platform.OS === 'android' && config.nativeRedirect ? 'app link' : 'scheme');
      })
      .catch(() => {
        if (!cancelled) setTelegramLink('?');
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const code = Updates.isEmbeddedLaunch ? 'built-in' : (Updates.updateId ?? '').slice(0, 8) || 'update';
  return (
    <Text variant="caption" color="textSubtle" align="center">
      {`v${Updates.runtimeVersion ?? '?'} · ${code} · Telegram: ${telegramLink}`}
    </Text>
  );
}
