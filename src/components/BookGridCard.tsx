import Ionicons from '@/components/Ionicons';
import { memo, useCallback } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { useAuth } from '@/features/auth/AuthProvider';
import { formatAuthors, readingPercent } from '@/lib/format';
import { useI18n } from '@/lib/i18n';
import { useTheme } from '@/theme';
import type { LibraryEntry } from '@/types/database';

import { BookCover } from './BookCover';
import { Chip, Text } from './ui';
import { STATUS_TONE } from './ui/Chip';
import type { PressableState } from '@/lib/hover';

/**
 * A cover-first tile for the Library gallery view — same data as BookCard,
 * denser layout. See BookCard's comment for why onPress takes an id, this
 * is memoized, and how onLongPress/selected stay render-cheap.
 */
export const BookGridCard = memo(function BookGridCard({
  entry,
  width,
  onPress,
  onLongPress,
  selectable = false,
  selected = false,
}: {
  entry: LibraryEntry;
  width: number;
  onPress: (id: string) => void;
  onLongPress?: (id: string) => void;
  /** True while Library's multiselect mode is active — swaps the tap target and shows the checkbox. */
  selectable?: boolean;
  selected?: boolean;
}) {
  const theme = useTheme();
  const { t } = useI18n();
  const { user } = useAuth();
  const addedByOther = entry.user_id !== user?.id ? entry.added_by_name : null;
  const handlePress = useCallback(() => onPress(entry.id), [onPress, entry.id]);
  const handleLongPress = useCallback(() => onLongPress?.(entry.id), [onLongPress, entry.id]);

  const status = entry.reading_status;
  const percent = status === 'reading' ? readingPercent(entry) : null;
  const badgeSize = Math.max(18, Math.round(width * 0.2));

  return (
    <Pressable
      onPress={handlePress}
      onLongPress={handleLongPress}
      accessibilityRole="button"
      accessibilityState={selectable ? { selected } : undefined}
      style={({ pressed, hovered }: PressableState) => [{ width, gap: theme.spacing.sm, opacity: pressed ? 0.85 : hovered ? 0.92 : 1 }]}
    >
      <View>
        <BookCover uri={entry.cover_url} title={entry.title} authors={entry.authors} width={width} radius={theme.radius.md} />
        {/* The cover says where the book stands: a progress bar while reading, a gold check when finished, a blue bookmark on the wishlist. */}
        {percent != null && !selectable ? (
          <View style={[styles.progressTrack, { borderBottomLeftRadius: theme.radius.md, borderBottomRightRadius: theme.radius.md }]}>
            <View style={{ height: '100%', width: `${percent}%`, backgroundColor: '#EBCB7F' }} />
          </View>
        ) : null}
        {!selectable && status === 'finished' ? (
          <View style={[styles.statusBadge, { width: badgeSize, height: badgeSize, borderRadius: badgeSize / 2, backgroundColor: theme.colors.accent }]}>
            <Ionicons name="checkmark" size={Math.round(badgeSize * 0.62)} color={theme.scheme === 'dark' ? '#2A2108' : '#FFFFFF'} />
          </View>
        ) : null}
        {!selectable && status === 'want_to_read' ? (
          <View style={[styles.statusBadge, { width: badgeSize, height: badgeSize, borderRadius: badgeSize / 2, backgroundColor: theme.colors.info }]}>
            <Ionicons name="bookmark" size={Math.round(badgeSize * 0.6)} color={theme.scheme === 'dark' ? '#0E1B26' : '#FFFFFF'} />
          </View>
        ) : null}
        {selectable ? (
          <View style={[styles.checkboxBadge, { backgroundColor: theme.colors.background }]}>
            <Ionicons
              name={selected ? 'checkmark-circle' : 'ellipse-outline'}
              size={22}
              color={selected ? theme.colors.primary : theme.colors.textSubtle}
            />
          </View>
        ) : null}
      </View>

      <View style={styles.body}>
        <Text variant="label" numberOfLines={2}>
          {entry.title}
        </Text>

        {entry.authors.length > 0 ? (
          <Text variant="caption" color="textSubtle" numberOfLines={1}>
            {formatAuthors(entry.authors)}
          </Text>
        ) : null}

        {status === 'reading' && percent != null ? (
          <Chip readOnly tone={STATUS_TONE.reading} label={`${percent}%`} />
        ) : status === 'finished' ? (
          <Chip readOnly tone={STATUS_TONE.finished} label={entry.rating ? `★ ${entry.rating}` : t('status.finished')} />
        ) : null}

        {addedByOther ? (
          <Text variant="caption" color="textSubtle" numberOfLines={1}>
            {t('household.addedBy', { name: addedByOther })}
          </Text>
        ) : null}
      </View>
    </Pressable>
  );
});

const styles = StyleSheet.create({
  body: { gap: 3, alignItems: 'flex-start' },
  checkboxBadge: { position: 'absolute', top: 6, right: 6, borderRadius: 999 },
  progressTrack: { position: 'absolute', left: 0, right: 0, bottom: 0, height: 5, backgroundColor: 'rgba(0,0,0,0.35)', overflow: 'hidden' },
  statusBadge: { position: 'absolute', top: 5, right: 5, alignItems: 'center', justifyContent: 'center' },
});
