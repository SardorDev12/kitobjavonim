import Ionicons from '@/components/Ionicons';
import Constants from 'expo-constants';
import { useRouter } from 'expo-router';
import * as Updates from 'expo-updates';
import { useMemo, useState, type ReactNode } from 'react';
import { ActivityIndicator, Linking, Pressable, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Avatar, Button, Divider, ListRow, Screen, Sheet, Text } from '@/components/ui';
import { useAuth } from '@/features/auth/AuthProvider';
import { confirmDialog } from '@/features/dialog/dialog';
import { useManualUpdateCheck } from '@/features/updates/manualUpdate';
import { formatMonthYear } from '@/lib/format';
import { LOCALE_LABELS, LOCALES, useI18n, type Locale } from '@/lib/i18n';
import { SUPPORT_EMAIL } from '@/lib/legalContent';
import { useLibrary } from '@/lib/queries/library';
import { useUpdateProfile } from '@/lib/queries/profile';
import { useLocationOptions } from '@/lib/queries/reference';
import { THEME_MODES, useLayout, useTheme, type ThemeMode } from '@/theme';

type IconName = keyof typeof Ionicons.glyphMap;

/**
 * Who you are (a card with your reading numbers) and the app's settings,
 * grouped by purpose: Account, Library, App, Help. On phones it is one column;
 * on wide windows the profile card stays on the left and the groups sit in two
 * columns beside it.
 */
export default function ProfileScreen() {
  const theme = useTheme();
  const { t, locale, setLocale } = useI18n();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { isWide } = useLayout();

  const { profile, signOut } = useAuth();
  const { data: library } = useLibrary();
  const locations = useLocationOptions();
  const updateProfile = useUpdateProfile();

  const [languageOpen, setLanguageOpen] = useState(false);
  const updateCheck = useManualUpdateCheck();

  const location = locations.describe(profile?.district_id ?? null, profile?.region_id ?? null);

  const counts = useMemo(() => {
    const entries = library ?? [];
    return {
      books: entries.length,
      finished: entries.filter((entry) => entry.reading_status === 'finished').length,
      reading: entries.filter((entry) => entry.reading_status === 'reading').length,
    };
  }, [library]);

  function confirmSignOut() {
    void confirmDialog({
      icon: 'log-out-outline',
      tone: 'danger',
      message: t('profile.signOutConfirm'),
      confirmLabel: t('auth.signOut'),
      cancelLabel: t('common.cancel'),
    }).then((ok) => {
      if (ok) void signOut();
    });
  }

  function chooseLocale(next: Locale) {
    setLocale(next);
    // Mirrored onto the profile so the choice follows the user to a new device.
    updateProfile.mutate({ preferred_locale: next });
    setLanguageOpen(false);
  }

  const updating = ['checking', 'downloading', 'restarting'].includes(updateCheck.status);
  const updateValue =
    updateCheck.status === 'checking'
      ? t('update.checking')
      : updateCheck.status === 'downloading'
        ? t('update.downloading')
        : updateCheck.status === 'restarting'
          ? t('update.restarting')
          : updateCheck.status === 'upToDate'
            ? t('update.upToDate')
            : updateCheck.status === 'error'
              ? t('update.checkFailed')
              : undefined;

  const editRow = <Row icon="person-outline" label={t('profile.edit')} onPress={() => router.push('/settings/profile')} />;
  const securityRow = <Row icon="lock-closed-outline" label={t('security.title')} onPress={() => router.push('/settings/security')} />;

  const accountGroup = (
    <Group title={t('profile.section.account')}>
      {isWide ? null : editRow}
      {securityRow}
    </Group>
  );
  const libraryGroup = (
    <Group title={t('tabs.library')}>
      <Row icon="cloud-upload-outline" tone="gold" label={t('import.title')} onPress={() => router.push('/library/import')} />
      <Row icon="cloud-download-outline" tone="gold" label={t('export.rowLabel')} onPress={() => router.push('/library/export')} />
      <Row icon="people-outline" tone="gold" label={t('household.title')} onPress={() => router.push('/settings/household')} />
    </Group>
  );
  const appGroup = (
    <Group title={t('profile.section.app')}>
      <Row icon="language-outline" label={t('profile.language')} value={LOCALE_LABELS[locale]} onPress={() => setLanguageOpen(true)} />
      <AppearanceRow />
      {updateCheck.supported ? (
        <Row
          icon="cloud-download-outline"
          label={t('update.check')}
          value={updateValue}
          disabled={updating}
          onPress={() => void updateCheck.check()}
          trailing={updating ? <ActivityIndicator size="small" color={theme.colors.primary} /> : undefined}
        />
      ) : null}
    </Group>
  );
  const helpGroup = (
    <Group title={t('profile.section.help')}>
      <Row icon="document-text-outline" label={t('legal.termsOfService')} onPress={() => router.push('/legal/terms')} />
      <Row icon="shield-checkmark-outline" label={t('legal.privacyPolicy')} onPress={() => router.push('/legal/privacy')} />
      <Row icon="mail-outline" label={t('profile.sendInquiry')} onPress={() => void Linking.openURL(`mailto:${SUPPORT_EMAIL}`)} />
    </Group>
  );

  const signOutButton = (
    <Pressable
      onPress={confirmSignOut}
      accessibilityRole="button"
      style={({ pressed }) => [
        styles.signOut,
        // Dark mode: a plain red text button, so the card keeps a single tonal action.
        theme.scheme === 'dark'
          ? { borderColor: 'transparent', backgroundColor: 'transparent', borderRadius: theme.radius.lg }
          : { borderColor: theme.colors.border, backgroundColor: theme.colors.surfaceRaised, borderRadius: theme.radius.lg },
        pressed && { opacity: 0.7 },
      ]}
    >
      <Ionicons name="log-out-outline" size={20} color={theme.colors.danger} />
      <Text variant="bodyStrong" style={{ color: theme.colors.danger }}>
        {t('auth.signOut')}
      </Text>
    </Pressable>
  );

  const profileCard = (
    <View
      style={[
        styles.hero,
        {
          backgroundColor: theme.colors.surfaceRaised,
          borderColor: theme.colors.border,
          borderRadius: theme.radius.xl,
          padding: theme.spacing.lg,
        },
      ]}
    >
      {/* A soft wash of the brand green in the corner — decoration only. */}
      {theme.scheme === 'light' ? <View pointerEvents="none" style={[styles.wash, { backgroundColor: theme.colors.primarySoft }]} /> : null}

      <View style={isWide ? styles.whoWide : styles.who}>
        <Avatar uri={profile?.avatar_url} name={profile?.display_name} size={isWide ? 92 : 68} />
        <View style={[styles.whoText, isWide && { alignItems: 'center' }]}>
          <Text variant="title" numberOfLines={2} style={isWide ? { textAlign: 'center' } : undefined}>
            {profile?.display_name || t('profile.title')}
          </Text>
          {location ? (
            <Text variant="body" color="textMuted" style={isWide ? { textAlign: 'center' } : undefined}>
              {location}
            </Text>
          ) : null}
          {profile?.created_at ? (
            <View style={[styles.since, { backgroundColor: theme.colors.primarySoft, borderRadius: theme.radius.pill }]}>
              <Text variant="micro" style={{ color: theme.colors.primaryOnSoft, fontWeight: '600' }}>
                {t('profile.memberSince', { date: formatMonthYear(profile.created_at, locale) })}
              </Text>
            </View>
          ) : null}
        </View>
      </View>

      <View style={[styles.stats, { borderTopColor: theme.colors.border }]}>
        <Stat value={counts.books} label={t('profile.stat.books')} />
        <View style={[styles.statDivider, { backgroundColor: theme.colors.border }]} />
        <Stat value={counts.finished} label={t('status.finished')} dot="accent" />
        <View style={[styles.statDivider, { backgroundColor: theme.colors.border }]} />
        <Stat value={counts.reading} label={t('status.reading')} dot="primary" />
      </View>

      {isWide ? (
        <View style={{ gap: theme.spacing.sm, marginTop: theme.spacing.lg }}>
          <Button title={t('profile.edit')} variant="tint" block onPress={() => router.push('/settings/profile')} />
          {signOutButton}
        </View>
      ) : null}
    </View>
  );

  return (
    <Screen scroll size={isWide ? 'browse' : 'page'} scrollTopKey="profile">
      {isWide ? (
        <View style={[styles.wide, { paddingTop: theme.spacing.xl, gap: theme.spacing.xl }]}>
          <View style={styles.side}>{profileCard}</View>
          <View style={styles.groups}>
            <View style={styles.groupColumn}>
              {accountGroup}
              {libraryGroup}
            </View>
            <View style={styles.groupColumn}>
              {appGroup}
              {helpGroup}
            </View>
          </View>
        </View>
      ) : (
        <View style={{ gap: theme.spacing.lg, paddingTop: insets.top + theme.spacing.md }}>
          {profileCard}
          {accountGroup}
          {libraryGroup}
          {appGroup}
          {helpGroup}
          {signOutButton}
          <VersionLine />
        </View>
      )}
      {isWide ? <VersionLine /> : null}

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
    </Screen>
  );
}

/** A titled group of settings rows in one card. */
function Group({ title, children }: { title: string; children: ReactNode }) {
  const theme = useTheme();
  const rows = (Array.isArray(children) ? children : [children]).filter(Boolean) as ReactNode[];

  return (
    <View style={{ gap: theme.spacing.sm }}>
      <Text variant="micro" color="textSubtle" style={{ letterSpacing: 0.8, marginLeft: 6 }}>
        {title.toUpperCase()}
      </Text>
      <View
        style={{
          borderWidth: 1,
          borderColor: theme.colors.border,
          backgroundColor: theme.colors.surfaceRaised,
          borderRadius: theme.radius.lg,
          overflow: 'hidden',
        }}
      >
        {rows.map((row, index) => (
          <View key={index} style={index > 0 ? { borderTopWidth: 1, borderTopColor: theme.colors.border } : undefined}>
            {row}
          </View>
        ))}
      </View>
    </View>
  );
}

/** A settings row: a tinted icon tile, the label, an optional value, and a chevron. */
function Row({
  icon,
  label,
  value,
  onPress,
  tone = 'green',
  trailing,
  disabled = false,
}: {
  icon: IconName;
  label: string;
  value?: string;
  onPress: () => void;
  tone?: 'green' | 'gold';
  trailing?: ReactNode;
  disabled?: boolean;
}) {
  const theme = useTheme();

  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityLabel={label}
      style={({ pressed }) => [styles.row, pressed && { backgroundColor: theme.colors.surfaceSunken }]}
    >
      <IconTile icon={icon} tone={tone} />
      <Text variant="bodyStrong" style={{ flex: 1 }} numberOfLines={1}>
        {label}
      </Text>
      {value ? (
        <Text variant="body" color="textMuted" numberOfLines={1}>
          {value}
        </Text>
      ) : null}
      {trailing ?? <Ionicons name="chevron-forward" size={16} color={theme.colors.textSubtle} />}
    </Pressable>
  );
}

function IconTile({ icon, tone }: { icon: IconName; tone: 'green' | 'gold' }) {
  const theme = useTheme();
  const gold = tone === 'gold';
  const dark = theme.scheme === 'dark';
  return (
    // Dark mode: one neutral tile with a mint icon, so tile color never competes with status colors.
    <View style={[styles.tile, { backgroundColor: dark ? theme.colors.surfaceRaised2 : gold ? theme.colors.accentSoft : theme.colors.primarySoft }]}>
      <Ionicons name={icon} size={18} color={dark ? theme.colors.primary : gold ? theme.colors.accent : theme.colors.primaryOnSoft} />
    </View>
  );
}

/** Light / Dark / System as an inline switch — one tap, no popup. */
function AppearanceRow() {
  const theme = useTheme();
  const { t } = useI18n();

  const label = (mode: ThemeMode) => (mode === 'system' ? t('profile.appearance.systemShort') : t(`profile.appearance.${mode}`));

  return (
    <View style={styles.row}>
      <IconTile icon={theme.scheme === 'dark' ? 'moon-outline' : 'sunny-outline'} tone="green" />
      <Text variant="bodyStrong" style={{ flex: 1 }} numberOfLines={1}>
        {t('profile.appearance')}
      </Text>
      <View style={[styles.segmented, { backgroundColor: theme.colors.surfaceSunken }]}>
        {THEME_MODES.map((mode) => {
          const selected = theme.mode === mode;
          return (
            <Pressable
              key={mode}
              onPress={() => theme.setMode(mode)}
              accessibilityRole="button"
              accessibilityState={{ selected }}
              accessibilityLabel={t(`profile.appearance.${mode}`)}
              style={[styles.segment, selected && { backgroundColor: theme.scheme === 'dark' ? theme.colors.surfaceRaised2 : theme.colors.surfaceRaised, ...theme.shadow.card }]}
            >
              <Text variant="caption" color={selected ? 'text' : 'textMuted'} style={{ fontWeight: '600' }}>
                {label(mode)}
              </Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

function Stat({ value, label, dot }: { value: number; label: string; dot?: 'accent' | 'primary' }) {
  const theme = useTheme();
  const dark = theme.scheme === 'dark';
  return (
    <View style={styles.stat}>
      <Text style={{ fontSize: 24, lineHeight: 30, fontWeight: '800', letterSpacing: -0.4, color: dark ? theme.colors.text : theme.colors.primary, fontVariant: ['tabular-nums'] }}>
        {value}
      </Text>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
        {/* Dark mode: a small dot carries the status color (gold finished, mint reading). */}
        {dark && dot ? <View style={{ width: 7, height: 7, borderRadius: 4, backgroundColor: theme.colors[dot] }} /> : null}
        <Text variant="caption" color="textMuted" numberOfLines={1}>
          {label}
        </Text>
      </View>
    </View>
  );
}

/** "Shelfiee 1.4.2", plus the short id of the over-the-air update when one is running. */
function VersionLine() {
  const version = Constants.expoConfig?.version ?? Updates.runtimeVersion ?? '';
  const update = !Updates.isEmbeddedLaunch && Updates.updateId ? ` · ${Updates.updateId.slice(0, 8)}` : '';
  return (
    <Text variant="caption" color="textSubtle" align="center" style={{ marginTop: 4 }}>
      {`Shelfiee ${version}${update}`.trim()}
    </Text>
  );
}

const styles = StyleSheet.create({
  hero: { borderWidth: 1, overflow: 'hidden' },
  wash: { position: 'absolute', width: 260, height: 260, borderRadius: 130, top: -130, right: -90, opacity: 0.9 },
  who: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  whoWide: { alignItems: 'center', gap: 12 },
  whoText: { flex: 1, gap: 2 },
  since: { alignSelf: 'flex-start', paddingHorizontal: 9, paddingVertical: 2, marginTop: 6 },
  stats: { flexDirection: 'row', marginTop: 16, paddingTop: 14, borderTopWidth: 1 },
  stat: { flex: 1, alignItems: 'center' },
  statDivider: { width: 1 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 14, minHeight: 54, paddingVertical: 8 },
  tile: { width: 32, height: 32, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  segmented: { flexDirection: 'row', borderRadius: 10, padding: 3, gap: 2 },
  segment: { paddingHorizontal: 9, paddingVertical: 5, borderRadius: 8 },
  signOut: { height: 50, borderWidth: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 },
  wide: { flexDirection: 'row', alignItems: 'flex-start' },
  side: { width: 300 },
  groups: { flex: 1, flexDirection: 'row', gap: 20, alignItems: 'flex-start' },
  groupColumn: { flex: 1, gap: 18 },
});
