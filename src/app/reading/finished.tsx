import Ionicons from '@/components/Ionicons';
import { useRouter } from 'expo-router';
import { useMemo, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { BookCover } from '@/components/BookCover';
import { EmptyState, LoadingState, Text } from '@/components/ui';
import { BackHeader } from '@/components/ui/BackHeader';
import { useI18n } from '@/lib/i18n';
import { useLibrary } from '@/lib/queries/library';
import { shadow, useLayout, useTheme } from '@/theme';
import type { LibraryEntry } from '@/types/database';

const BACK_HEADER_HEIGHT = 56;
const TITLE_BLOCK_HEIGHT = 96;
const PAGER_HEIGHT = 84;
const TITLE_LINES_HEIGHT = 36;
const PLANK_HEIGHT = 10;
const ROW_GAP = 22;
const COLUMN_GAP = 14;
const MAX_TILE_WIDTH = 130;

/**
 * Every finished book, a page of shelves at a time. The number of shelves on a
 * page is whatever fits the screen, so a page never needs scrolling — more
 * books just means more pages. Covers stand on a wooden-style plank over a soft
 * wash of the brand's two colours.
 */
export default function FinishedBooksScreen() {
  const theme = useTheme();
  const { t } = useI18n();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { width, height, pagePadding, contentWidths } = useLayout();
  const { data: library, isPending } = useLibrary();
  const [page, setPage] = useState(0);

  const books = useMemo(
    () =>
      (library ?? [])
        .filter((entry) => entry.reading_status === 'finished')
        .sort((a, b) => (b.date_finished ?? '').localeCompare(a.date_finished ?? '')),
    [library]
  );

  const contentWidth = Math.min(width, contentWidths.detail) - pagePadding * 2;
  // Covers stay a sensible size on big screens: more columns instead of bigger books.
  const columns = Math.max(3, Math.floor((contentWidth + COLUMN_GAP) / (MAX_TILE_WIDTH + COLUMN_GAP)));
  const tileWidth = Math.floor((contentWidth - COLUMN_GAP * (columns - 1)) / columns);
  const coverHeight = Math.round(tileWidth * 1.5);
  const rowHeight = coverHeight + PLANK_HEIGHT + TITLE_LINES_HEIGHT + ROW_GAP;

  const room = height - insets.top - insets.bottom - BACK_HEADER_HEIGHT - TITLE_BLOCK_HEIGHT - PAGER_HEIGHT;
  const rows = Math.max(1, Math.min(4, Math.floor(room / rowHeight)));
  const perPage = rows * columns;
  const pageCount = Math.max(1, Math.ceil(books.length / perPage));
  const current = Math.min(page, pageCount - 1);
  const visible = books.slice(current * perPage, current * perPage + perPage);

  const shelves: LibraryEntry[][] = [];
  for (let i = 0; i < visible.length; i += columns) shelves.push(visible.slice(i, i + columns));

  const open = (id: string) => router.push(`/book/${id}`);

  return (
    <View style={[styles.fill, { backgroundColor: theme.colors.background }]}>
      {/* A soft wash of the two brand colours — decoration only. */}
      <View pointerEvents="none" style={StyleSheet.absoluteFill}>
        <View style={[styles.glow, { width: 420, height: 420, top: -150, right: -170, backgroundColor: theme.colors.primarySoft, opacity: 0.9 }]} />
        <View style={[styles.glow, { width: 340, height: 340, top: height * 0.38, left: -190, backgroundColor: theme.colors.accentSoft, opacity: 0.7 }]} />
        <View style={[styles.glow, { width: 300, height: 300, bottom: -110, right: -90, backgroundColor: theme.colors.primarySoft, opacity: 0.7 }]} />
      </View>

      <BackHeader size="detail" label={t('reading.statsTitle')} />

      <View style={[styles.body, { paddingHorizontal: pagePadding, maxWidth: contentWidths.detail + pagePadding * 2 }]}>
        <View style={{ height: TITLE_BLOCK_HEIGHT, justifyContent: 'center', gap: 4 }}>
          <Text variant="display">{t('reading.statsFinishedBooks')}</Text>
          {books.length > 0 ? (
            <Text variant="body" color="textMuted">
              {t('reading.finishedSubtitle', { count: books.length })}
            </Text>
          ) : null}
        </View>

        {isPending ? (
          <LoadingState />
        ) : books.length === 0 ? (
          <EmptyState icon="checkmark-done-outline" title={t('reading.finishedEmpty')} />
        ) : (
          <View style={{ flex: 1, justifyContent: 'space-evenly' }}>
            {shelves.map((shelf, shelfIndex) => (
              <View key={`${current}-${shelfIndex}`}>
                <View style={{ flexDirection: 'row', gap: COLUMN_GAP, height: coverHeight, alignItems: 'flex-end' }}>
                  {shelf.map((entry) => (
                    <Pressable
                      key={entry.id}
                      onPress={() => open(entry.id)}
                      accessibilityRole="button"
                      accessibilityLabel={entry.title}
                      style={({ pressed }) => [
                        // A soft drop shadow so each book stands off the shelf.
                        { width: tileWidth, ...shadow.card },
                        pressed && { opacity: 0.6 },
                      ]}
                    >
                      <BookCover uri={entry.cover_url} title={entry.title} authors={entry.authors} width={tileWidth} radius={theme.radius.md} />
                    </Pressable>
                  ))}
                </View>

                <View
                  style={{
                    height: PLANK_HEIGHT,
                    marginHorizontal: -6,
                    borderRadius: PLANK_HEIGHT / 2,
                    backgroundColor: theme.colors.borderStrong,
                    ...shadow.card,
                  }}
                />

                <View style={{ flexDirection: 'row', gap: COLUMN_GAP, marginTop: 6 }}>
                  {shelf.map((entry) => (
                    <View key={entry.id} style={{ width: tileWidth, height: TITLE_LINES_HEIGHT }}>
                      <Text variant="caption" color="textMuted" numberOfLines={2}>
                        {entry.title}
                      </Text>
                    </View>
                  ))}
                </View>
              </View>
            ))}
          </View>
        )}

        {pageCount > 1 ? (
          <View style={[styles.pager, { height: PAGER_HEIGHT, paddingBottom: insets.bottom }]}>
            <PagerButton icon="chevron-back" disabled={current === 0} onPress={() => setPage(current - 1)} label={t('common.back')} />
            <View style={{ alignItems: 'center', gap: 6, minWidth: 110 }}>
              <Text variant="label" style={{ fontVariant: ['tabular-nums'] }}>
                {t('reading.finishedPage', { current: current + 1, total: pageCount })}
              </Text>
              {pageCount <= 8 ? (
                <View style={{ flexDirection: 'row', gap: 6 }}>
                  {Array.from({ length: pageCount }, (_, index) => (
                    <View
                      key={index}
                      style={{
                        width: index === current ? 18 : 6,
                        height: 6,
                        borderRadius: 3,
                        backgroundColor: index === current ? theme.colors.primary : theme.colors.borderStrong,
                      }}
                    />
                  ))}
                </View>
              ) : null}
            </View>
            <PagerButton icon="chevron-forward" disabled={current >= pageCount - 1} onPress={() => setPage(current + 1)} label={t('common.next')} />
          </View>
        ) : (
          <View style={{ height: insets.bottom + theme.spacing.lg }} />
        )}
      </View>
    </View>
  );
}

function PagerButton({
  icon,
  disabled,
  onPress,
  label,
}: {
  icon: 'chevron-back' | 'chevron-forward';
  disabled: boolean;
  onPress: () => void;
  label: string;
}) {
  const theme = useTheme();
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityLabel={label}
      style={({ pressed }) => [
        styles.pagerButton,
        { backgroundColor: theme.colors.surfaceRaised, borderColor: theme.colors.border },
        disabled && { opacity: 0.35 },
        pressed && { opacity: 0.7 },
      ]}
    >
      <Ionicons name={icon} size={22} color={theme.colors.text} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1, overflow: 'hidden' },
  glow: { position: 'absolute', borderRadius: 999 },
  body: { flex: 1, width: '100%', alignSelf: 'center' },
  pager: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 20 },
  pagerButton: { width: 48, height: 48, borderRadius: 24, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
});
