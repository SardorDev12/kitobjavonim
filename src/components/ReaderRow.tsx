import type { ReactNode } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { Avatar, Text } from '@/components/ui';
import { readerIsReading, type Reader } from '@/lib/queries/partners';
import { useI18n } from '@/lib/i18n';
import { useTheme } from '@/theme';

function clock(totalSeconds: number): string {
  const s = Math.max(0, totalSeconds);
  return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
}

/**
 * One reader: avatar with a green dot while online, the name, a status line
 * ("18:20 left" while reading, "Online", "Offline") and the action on the right.
 * `now` is passed in so a whole list ticks off one clock.
 */
export function ReaderRow({
  reader,
  now,
  action,
  onPress,
  subtitle,
}: {
  reader: Reader;
  now: number;
  action?: ReactNode;
  onPress?: () => void;
  /** Replaces the status line (e.g. in the requests tab). */
  subtitle?: string;
}) {
  const theme = useTheme();
  const { t } = useI18n();
  const reading = readerIsReading(reader, now);

  let status = reader.is_online ? t('readers.statusOnline') : t('readers.statusOffline');
  let statusColor: 'primary' | 'textMuted' = 'textMuted';
  if (reading) {
    status = t('readers.timeLeft', { time: clock(Math.round((Date.parse(reader.reading_until!) - now) / 1000)) });
    statusColor = 'primary';
  }

  return (
    <Pressable
      onPress={onPress}
      disabled={!onPress}
      accessibilityRole={onPress ? 'button' : undefined}
      style={({ pressed }) => [styles.row, { paddingVertical: theme.spacing.sm, gap: theme.spacing.md }, pressed && { opacity: 0.7 }]}
    >
      <View>
        <Avatar uri={reader.avatar_url} name={reader.display_name} size={44} />
        {reader.is_online ? (
          <View style={[styles.dot, { backgroundColor: theme.colors.success, borderColor: theme.colors.background }]} />
        ) : null}
      </View>
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text variant="bodyStrong" numberOfLines={1}>
          {reader.display_name}
        </Text>
        {subtitle ? (
          <Text variant="caption" color="textMuted" numberOfLines={1}>
            {subtitle}
          </Text>
        ) : (
          <Text variant="caption" color="textMuted" numberOfLines={1}>
            <Text variant="caption" color={statusColor} style={reading ? { fontWeight: '700' } : undefined}>
              {status}
            </Text>
            {reader.finished_count != null ? ` · ${t('readers.booksRead', { count: reader.finished_count })}` : ''}
          </Text>
        )}
      </View>
      {action}
    </Pressable>
  );
}

/** The small rounded button on the right of a reader row. */
export function PillButton({
  label,
  onPress,
  tone = 'solid',
  disabled = false,
}: {
  label: string;
  onPress: () => void;
  tone?: 'solid' | 'soft' | 'quiet';
  disabled?: boolean;
}) {
  const theme = useTheme();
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

const styles = StyleSheet.create({
  pill: { paddingHorizontal: 14, paddingVertical: 8, alignItems: 'center', justifyContent: 'center' },
  row: { flexDirection: 'row', alignItems: 'center' },
  dot: { position: 'absolute', right: -1, bottom: -1, width: 13, height: 13, borderRadius: 7, borderWidth: 2 },
});
