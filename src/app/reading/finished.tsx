import Ionicons from '@/components/Ionicons';
import { useRouter } from 'expo-router';
import { useMemo } from 'react';
import { FlatList, Pressable, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { BookCover } from '@/components/BookCover';
import { EmptyState, LoadingState, Rating, Text } from '@/components/ui';
import { BackHeader } from '@/components/ui/BackHeader';
import { formatAuthors, formatDate } from '@/lib/format';
import { useI18n } from '@/lib/i18n';
import { useLibrary } from '@/lib/queries/library';
import { usePersistedState } from '@/lib/usePersistedState';
import { useLayout, useTheme } from '@/theme';
import type { LibraryEntry } from '@/types/database';

type View_ = 'grid' | 'list';

const GAP = 10;
const MAX_TILE_WIDTH = 120;

/**
 * Every finished book, newest first, as a grid of covers with a tick or as a
 * list with author, pages, date and rating. The choice is remembered.
 */
export default function FinishedBooksScreen() {
  const theme = useTheme();
  const { t, locale } = useI18n();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { width, pagePadding, contentWidths } = useLayout();
  const { data: library, isPending } = useLibrary();
  const [view, setView] = usePersistedState<View_>('settings.finishedView', 'grid', (stored) =>
    stored === 'grid' || stored === 'list' ? stored : null
  );

  const books = useMemo(
    () =>
      (library ?? [])
        .filter((entry) => entry.reading_status === 'finished')
        .sort((a, b) => (b.date_finished ?? '').localeCompare(a.date_finished ?? '')),
    [library]
  );

  const contentWidth = Math.min(width, contentWidths.detail) - pagePadding * 2;
  // Covers stay a sensible size on big screens: more columns instead of bigger books.
  const columns = view === 'grid' ? Math.max(4, Math.floor((contentWidth + GAP) / (MAX_TILE_WIDTH + GAP))) : 1;
  const tileWidth = Math.floor((contentWidth - GAP * (columns - 1)) / columns);

  const open = (id: string) => router.push(`/book/${id}`);

  const header = (
    <View style={{ paddingTop: theme.spacing.sm, paddingBottom: theme.spacing.lg, flexDirection: 'row', alignItems: 'flex-end', gap: theme.spacing.md }}>
      <View style={{ flex: 1, gap: 4 }}>
        <Text variant="display">{t('reading.statsFinishedBooks')}</Text>
        {books.length > 0 ? (
          <Text variant="body" color="textMuted">
            {t('reading.finishedSubtitle', { count: books.length })}
          </Text>
        ) : null}
      </View>
      <ViewToggle view={view} onChange={setView} gridLabel={t('library.viewGallery')} listLabel={t('library.viewList')} />
    </View>
  );

  return (
    <View style={{ flex: 1, backgroundColor: theme.colors.background }}>
      <BackHeader size="detail" label={t('reading.statsTitle')} />

      {isPending ? (
        <LoadingState />
      ) : books.length === 0 ? (
        <View style={{ width: '100%', maxWidth: contentWidths.detail, alignSelf: 'center', paddingHorizontal: pagePadding }}>
          {header}
          <EmptyState icon="checkmark-done-outline" title={t('reading.finishedEmpty')} />
        </View>
      ) : (
        <FlatList
          // A new key when the column count changes: FlatList cannot change numColumns in place.
          key={`${view}-${columns}`}
          data={books}
          keyExtractor={(entry) => entry.id}
          numColumns={columns}
          columnWrapperStyle={columns > 1 ? { gap: GAP } : undefined}
          ListHeaderComponent={header}
          showsVerticalScrollIndicator={false}
          contentContainerStyle={{
            width: '100%',
            maxWidth: contentWidths.detail,
            alignSelf: 'center',
            paddingHorizontal: pagePadding,
            paddingBottom: insets.bottom + theme.spacing['2xl'],
            gap: columns > 1 ? GAP + 2 : 0,
          }}
          renderItem={({ item, index }) =>
            view === 'grid' ? (
              <GridTile entry={item} width={tileWidth} onPress={() => open(item.id)} />
            ) : (
              <ListRow entry={item} first={index === 0} locale={locale} onPress={() => open(item.id)} />
            )
          }
        />
      )}
    </View>
  );
}

/** Two round-ended icon buttons: grid and list, the chosen one tinted. */
function ViewToggle({ view, onChange, gridLabel, listLabel }: { view: View_; onChange: (view: View_) => void; gridLabel: string; listLabel: string }) {
  const theme = useTheme();
  const option = (value: View_, icon: keyof typeof Ionicons.glyphMap, label: string) => {
    const active = view === value;
    return (
      <Pressable
        key={value}
        onPress={() => onChange(value)}
        accessibilityRole="button"
        accessibilityLabel={label}
        accessibilityState={{ selected: active }}
        style={({ pressed }) => [
          { width: 40, height: 36, borderRadius: theme.radius.pill, alignItems: 'center', justifyContent: 'center', backgroundColor: active ? theme.colors.primarySoft : 'transparent' },
          pressed && { opacity: 0.7 },
        ]}
      >
        <Ionicons name={icon} size={20} color={active ? theme.colors.primaryOnSoft : theme.colors.textMuted} />
      </Pressable>
    );
  };
  return (
    <View style={{ flexDirection: 'row', padding: 2, borderRadius: theme.radius.pill, borderWidth: 1, borderColor: theme.colors.border, backgroundColor: theme.colors.surfaceRaised }}>
      {option('grid', 'grid-outline', gridLabel)}
      {option('list', 'list-outline', listLabel)}
    </View>
  );
}

/** A cover with a round tick in its corner. */
function GridTile({ entry, width, onPress }: { entry: LibraryEntry; width: number; onPress: () => void }) {
  const theme = useTheme();
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={entry.title} style={({ pressed }) => [{ width }, pressed && { opacity: 0.7 }]}>
      <View style={{ borderRadius: theme.radius.sm, ...theme.shadow.raised }}>
        <BookCover uri={entry.cover_url} title={entry.title} authors={entry.authors} width={width} radius={theme.radius.sm} />
        <View style={{ position: 'absolute', top: 5, right: 5, width: 20, height: 20, borderRadius: 10, backgroundColor: theme.colors.primary, alignItems: 'center', justifyContent: 'center' }}>
          <Ionicons name="checkmark" size={13} color={theme.colors.textInverted} />
        </View>
      </View>
    </Pressable>
  );
}

/** Cover, title, author, pages and finish date, and the rating. */
function ListRow({ entry, first, locale, onPress }: { entry: LibraryEntry; first: boolean; locale: ReturnType<typeof useI18n>['locale']; onPress: () => void }) {
  const theme = useTheme();
  const { t } = useI18n();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      style={({ pressed }) => [
        { flexDirection: 'row', alignItems: 'center', gap: theme.spacing.md, paddingVertical: theme.spacing.md - 2 },
        !first && { borderTopWidth: 1, borderTopColor: theme.colors.border },
        pressed && { opacity: 0.7 },
      ]}
    >
      <BookCover uri={entry.cover_url} title={entry.title} authors={entry.authors} width={48} radius={theme.radius.sm} />
      <View style={{ flex: 1, minWidth: 0, gap: 1 }}>
        <Text variant="bodyStrong" numberOfLines={1}>
          {entry.title}
        </Text>
        {entry.authors.length > 0 ? (
          <Text variant="caption" color="textMuted" numberOfLines={1}>
            {formatAuthors(entry.authors)}
          </Text>
        ) : null}
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 2, flexWrap: 'wrap' }}>
          <Text variant="micro" color="textSubtle">
            {[entry.page_count ? t('reading.statsPagesCount', { count: entry.page_count }) : null, formatDate(entry.date_finished, locale)].filter(Boolean).join(' · ')}
          </Text>
          {entry.rating ? <Rating value={entry.rating} readOnly size={11} /> : null}
        </View>
      </View>
      <Ionicons name="chevron-forward" size={18} color={theme.colors.textSubtle} />
    </Pressable>
  );
}
