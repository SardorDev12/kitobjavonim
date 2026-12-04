import { Ionicons } from '@expo/vector-icons';
import { memo, useCallback } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { useAuth } from '@/features/auth/AuthProvider';
import { formatAuthors, formatDate } from '@/lib/format';
import type { PressableState } from '@/lib/hover';
import { useI18n } from '@/lib/i18n';
import { useLayout, useTheme } from '@/theme';
import type { LibraryEntry } from '@/types/database';

import { BookCover } from './BookCover';
import { Chip, Text } from './ui';

const STATUS_TONE = {
  want_to_read: 'neutral',
  reading: 'primary',
  finished: 'success',
} as const;

/**
 * Column sizes shared by the header and every row so they line up. The title
 * column takes whatever width is left; the others are fixed or proportional.
 */
const COLUMNS = {
  status: { width: 132 },
  shelf: { flex: 1.1, minWidth: 0 },
  rating: { width: 76 },
  added: { width: 112 },
} as const;

type SortKey = 'recent' | 'title' | 'author' | 'finished';

/**
 * Column headings for the wide-screen library table. "Title" and "Added" sort
 * the list when clicked, the same sorts the View & sort menu offers.
 */
export function BookTableHeader({ sort, onSort }: { sort: SortKey; onSort: (sort: SortKey) => void }) {
  const theme = useTheme();
  const { t } = useI18n();
  const { pagePadding } = useLayout();

  function heading(label: string, active: boolean, onPress?: () => void) {
    const content = (
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
        <Text variant="micro" color={active ? 'text' : 'textMuted'} style={{ textTransform: 'uppercase', letterSpacing: 0.6 }}>
          {label}
        </Text>
        {active ? <Ionicons name="chevron-down" size={12} color={theme.colors.text} /> : null}
      </View>
    );
    return onPress ? (
      <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={label} hitSlop={6}>
        {content}
      </Pressable>
    ) : (
      content
    );
  }

  return (
    <View
      style={[
        styles.row,
        {
          paddingHorizontal: pagePadding,
          paddingVertical: theme.spacing.sm,
          borderBottomWidth: 1,
          borderBottomColor: theme.colors.border,
        },
      ]}
    >
      <View style={styles.titleCell}>{heading(t('library.col.title'), sort === 'title' || sort === 'author', () => onSort('title'))}</View>
      <View style={COLUMNS.status}>{heading(t('library.col.status'), false)}</View>
      <View style={COLUMNS.shelf}>{heading(t('library.col.shelf'), false)}</View>
      <View style={COLUMNS.rating}>{heading(t('library.col.rating'), false)}</View>
      <View style={COLUMNS.added}>{heading(t('library.col.added'), sort === 'recent', () => onSort('recent'))}</View>
    </View>
  );
}

/**
 * A library row for wide screens: cover, title and author, status, shelf,
 * rating and date added in aligned columns, with a hover highlight. See
 * BookCard's comment for why this is memoized and takes an id rather than a
 * pre-bound callback.
 */
export const BookTableRow = memo(function BookTableRow({
  entry,
  onPress,
  onLongPress,
  selectable = false,
  selected = false,
}: {
  entry: LibraryEntry;
  onPress: (id: string) => void;
  onLongPress?: (id: string) => void;
  /** True while Library's multiselect mode is active — swaps the tap target and shows the checkbox. */
  selectable?: boolean;
  selected?: boolean;
}) {
  const theme = useTheme();
  const { t, locale } = useI18n();
  const { pagePadding } = useLayout();
  const { user } = useAuth();

  const addedByOther = entry.user_id !== user?.id ? entry.added_by_name : null;
  const isListed = entry.availability_type !== 'private';
  const handlePress = useCallback(() => onPress(entry.id), [onPress, entry.id]);
  const handleLongPress = useCallback(() => onLongPress?.(entry.id), [onLongPress, entry.id]);

  return (
    <Pressable
      onPress={handlePress}
      onLongPress={handleLongPress}
      accessibilityRole="button"
      accessibilityState={selectable ? { selected } : undefined}
      style={({ pressed, hovered }: PressableState) => [
        styles.row,
        {
          paddingHorizontal: pagePadding,
          paddingVertical: 10,
          borderBottomWidth: StyleSheet.hairlineWidth,
          borderBottomColor: theme.colors.border,
          backgroundColor: selected ? theme.colors.primarySoft : pressed || hovered ? theme.colors.surfaceSunken : 'transparent',
        },
      ]}
    >
      <View style={[styles.titleCell, { flexDirection: 'row', alignItems: 'center', gap: theme.spacing.md }]}>
        {selectable ? (
          <Ionicons
            name={selected ? 'checkmark-circle' : 'ellipse-outline'}
            size={22}
            color={selected ? theme.colors.primary : theme.colors.textSubtle}
          />
        ) : null}
        <BookCover uri={entry.cover_url} title={entry.title} authors={entry.authors} width={36} radius={theme.radius.sm} />
        <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
          <Text variant="bodyStrong" numberOfLines={1}>
            {entry.title}
          </Text>
          <Text variant="caption" color="textMuted" numberOfLines={1}>
            {entry.authors.length > 0 ? formatAuthors(entry.authors) : ''}
            {addedByOther ? `${entry.authors.length > 0 ? ' · ' : ''}${t('household.addedBy', { name: addedByOther })}` : ''}
          </Text>
        </View>
      </View>

      <View style={[COLUMNS.status, { flexDirection: 'row', alignItems: 'center', gap: 6, flexWrap: 'wrap' }]}>
        <Chip readOnly label={t(`status.${entry.reading_status}`)} tone={STATUS_TONE[entry.reading_status]} />
        {isListed ? (
          <Ionicons
            name={entry.availability_type === 'exchange' ? 'swap-horizontal' : 'pricetag'}
            size={14}
            color={theme.colors.warning}
            accessibilityLabel={t(`availability.${entry.availability_type}`)}
          />
        ) : null}
      </View>

      <View style={COLUMNS.shelf}>
        <Text variant="caption" color={entry.shelf_note ? 'textMuted' : 'textSubtle'} numberOfLines={1}>
          {entry.shelf_note || '—'}
        </Text>
      </View>

      <View style={[COLUMNS.rating, { flexDirection: 'row', alignItems: 'center', gap: 3 }]}>
        {entry.rating ? (
          <>
            <Ionicons name="star" size={13} color={theme.colors.accent} />
            <Text variant="caption" color="textMuted">
              {entry.rating}
            </Text>
          </>
        ) : (
          <Text variant="caption" color="textSubtle">
            —
          </Text>
        )}
      </View>

      <View style={COLUMNS.added}>
        <Text variant="caption" color="textMuted" numberOfLines={1}>
          {formatDate(entry.date_added, locale)}
        </Text>
      </View>
    </Pressable>
  );
});

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 16 },
  titleCell: { flex: 3, minWidth: 0 },
});
