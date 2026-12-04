import { Ionicons } from '@expo/vector-icons';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useRouter } from 'expo-router';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Alert, BackHandler, FlatList, type NativeScrollEvent, type NativeSyntheticEvent, Platform, Pressable, RefreshControl, StyleSheet, View } from 'react-native';
import DraggableFlatList, { type RenderItemParams } from 'react-native-draggable-flatlist';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { BookCard } from '@/components/BookCard';
import { BookCompactRow, COMPACT_FIELDS, type CompactField } from '@/components/BookCompactRow';
import { BookGridCard } from '@/components/BookGridCard';
import { GALLERY_TILE_WIDTH, GALLERY_TILE_WIDTH_WIDE } from '@/components/BookCover';
import { BookTableHeader, BookTableRow } from '@/components/BookTableRow';
import { PullToRefreshIndicator } from '@/components/PullToRefreshIndicator';
import { Chip, Divider, EmptyState, ListRow, LoadingState, Sheet, Text, TextField } from '@/components/ui';
import { useAuth } from '@/features/auth/AuthProvider';
import { setPendingAddQuery } from '@/features/add/pendingAddQuery';
import { goToTab, TAB_ROUTES, useActiveTabIndex } from '@/features/tabs/activeTab';
import { resumedRecently } from '@/features/tabs/resumeWindow';
import { useI18n } from '@/lib/i18n';
import { useKeyboardHeight } from '@/lib/useKeyboardHeight';
import { useHousehold } from '@/lib/queries/household';
import {
  selectLibrary,
  useBulkDeleteUserBooks,
  useBulkShareWithHousehold,
  useLibrary,
  type LibraryFilter,
  type LibrarySort,
} from '@/lib/queries/library';
import { usePersistedState } from '@/lib/usePersistedState';
import { usePullToRefresh } from '@/lib/usePullToRefresh';
import { useLayout, useTheme } from '@/theme';
import type { LibraryEntry } from '@/types/database';

const SORTS: LibrarySort[] = ['recent', 'title', 'author', 'finished'];
const ALL_FILTERS: LibraryFilter[] = ['all', 'want_to_read', 'reading', 'finished', 'exchange', 'sale'];
type ViewMode = 'list' | 'gallery' | 'compact';
// The view button opens a menu of these; its own icon shows the current one.
const VIEW_MODES: ViewMode[] = ['list', 'gallery', 'compact'];
const VIEW_MODE_ICONS: Record<ViewMode, keyof typeof Ionicons.glyphMap> = {
  list: 'list-outline',
  gallery: 'grid-outline',
  compact: 'menu-outline',
};
const VIEW_MODE_LABELS = {
  list: 'library.viewOption.list',
  gallery: 'library.viewOption.gallery',
  compact: 'library.viewOption.compact',
} as const;
const VIEW_MODE_STORAGE_KEY = 'settings.libraryViewMode';
const COMPACT_FIELD_STORAGE_KEY = 'settings.libraryCompactField';

// 'all' is pinned outside the draggable row (see the header below) — these
// are the ones the user can reorder.
const REORDERABLE_FILTERS: LibraryFilter[] = ['want_to_read', 'reading', 'finished', 'exchange', 'sale'];
const FILTER_ORDER_STORAGE_KEY = 'settings.libraryFilterOrder';
const SCROLL_STORAGE_KEY = 'settings.libraryScroll';

/**
 * Drops anything no longer a real filter and appends any filter missing from
 * a stored order (e.g. one added in a later release after the user last
 * reordered) — same "don't trust old local storage blindly" spirit as
 * theme/index.tsx's own mode validation.
 */
function sanitizeFilterOrder(stored: unknown): LibraryFilter[] {
  if (!Array.isArray(stored)) return REORDERABLE_FILTERS;
  const known = new Set<LibraryFilter>(REORDERABLE_FILTERS);
  const kept = stored.filter((value): value is LibraryFilter => known.has(value));
  const missing = REORDERABLE_FILTERS.filter((filter) => !kept.includes(filter));
  return [...kept, ...missing];
}

export default function LibraryScreen() {
  const theme = useTheme();
  const { maxContentWidth, isWide, pagePadding } = useLayout();
  const { t } = useI18n();
  const router = useRouter();
  const insets = useSafeAreaInsets();

  const { data, isPending, isError, refetch, isRefetching } = useLibrary();
  const { user } = useAuth();
  const { data: household } = useHousehold();
  const { pullDistance, handlers: pullHandlers } = usePullToRefresh(refetch, isRefetching);
  const bulkDelete = useBulkDeleteUserBooks();
  const bulkShare = useBulkShareWithHousehold();
  // The "not found, add it" empty state's button is the whole point of
  // searching here with nothing in your library yet — without this, the
  // keyboard that's necessarily still open (it's what you just searched
  // with) covers it, same problem add.tsx's catalog search has and fixes.
  const keyboardHeight = useKeyboardHeight();

  const [search, setSearch] = useState('');
  // The filter and sort come back after a refresh or restart.
  const [filter, setFilter, filterLoaded] = usePersistedState<LibraryFilter>('settings.libraryFilter', 'all', (stored) =>
    ALL_FILTERS.includes(stored as LibraryFilter) ? (stored as LibraryFilter) : null
  );
  const [sort, setSort, sortLoaded] = usePersistedState<LibrarySort>('settings.librarySort', 'recent', (stored) =>
    SORTS.includes(stored as LibrarySort) ? (stored as LibrarySort) : null
  );
  const [viewMode, setViewModeState] = useState<ViewMode>('list');
  const [viewModeLoaded, setViewModeLoaded] = useState(false);
  const [compactField, setCompactFieldState] = useState<CompactField>('pages');
  const [viewMenuOpen, setViewMenuOpen] = useState(false);
  const [filterOrder, setFilterOrder] = useState<LibraryFilter[]>(REORDERABLE_FILTERS);

  // Multiselect — entered via the header button or a long-press on any card.
  // selectedIds stays scoped to whatever's currently visible; leaving the
  // set holding an id that scrolls out of the filtered list is harmless
  // (still a valid book, still gets acted on), so filter/search changes
  // don't need to prune it.
  const [selectMode, setSelectMode] = useState(false);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [selectionActionsOpen, setSelectionActionsOpen] = useState(false);

  // Stable across renders so memo on BookCard/BookGridCard has something to
  // compare — see their own comments for why that matters in a virtualized
  // list. handleCardPress/handleCardLongPress intentionally depend on
  // selectMode (their identity changing on that one transition re-renders
  // every row to swap in/out the checkbox anyway) but not on selectedIds —
  // toggleSelected below reads/writes it through the setState updater form,
  // so selecting one row never invalidates every other row's memo.
  const openBook = useCallback((id: string) => router.push(`/book/${id}`), [router]);

  const toggleSelected = useCallback((id: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }, []);

  const enterSelectMode = useCallback((id: string) => {
    setSelectMode(true);
    setSelectedIds(new Set([id]));
  }, []);

  const exitSelectMode = useCallback(() => {
    setSelectMode(false);
    setSelectedIds(new Set());
    setSelectionActionsOpen(false);
  }, []);

  // Android's back button leaves selection mode first instead of leaving the
  // app. Every tab stays mounted in the pager, so only listen while this one
  // is actually on screen.
  const onLibraryTab = useActiveTabIndex() === TAB_ROUTES.indexOf('library');
  useEffect(() => {
    if (!selectMode || !onLibraryTab) return;
    const subscription = BackHandler.addEventListener('hardwareBackPress', () => {
      exitSelectMode();
      return true;
    });
    return () => subscription.remove();
  }, [selectMode, onLibraryTab, exitSelectMode]);

  const handleCardPress = useCallback(
    (id: string) => (selectMode ? toggleSelected(id) : openBook(id)),
    [selectMode, toggleSelected, openBook]
  );

  const handleCardLongPress = useCallback(
    (id: string) => {
      if (!selectMode) enterSelectMode(id);
    },
    [selectMode, enterSelectMode]
  );

  useEffect(() => {
    let cancelled = false;
    AsyncStorage.getItem(FILTER_ORDER_STORAGE_KEY)
      .then((stored) => {
        if (cancelled || !stored) return;
        try {
          setFilterOrder(sanitizeFilterOrder(JSON.parse(stored)));
        } catch {
          // Malformed storage — keep the default order.
        }
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, []);

  // Remembered across restarts, same "don't trust old local storage blindly"
  // rule as the filter order above: anything unrecognised is ignored.
  useEffect(() => {
    let cancelled = false;
    Promise.all([AsyncStorage.getItem(VIEW_MODE_STORAGE_KEY), AsyncStorage.getItem(COMPACT_FIELD_STORAGE_KEY)])
      .then(([storedMode, storedField]) => {
        if (cancelled) return;
        if (VIEW_MODES.includes(storedMode as ViewMode)) setViewModeState(storedMode as ViewMode);
        if (COMPACT_FIELDS.includes(storedField as CompactField)) setCompactFieldState(storedField as CompactField);
      })
      .catch(() => {})
      .finally(() => {
        if (!cancelled) setViewModeLoaded(true);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  function setViewMode(next: ViewMode) {
    setViewModeState(next);
    AsyncStorage.setItem(VIEW_MODE_STORAGE_KEY, next).catch(() => {});
  }

  function setCompactField(next: CompactField) {
    setCompactFieldState(next);
    AsyncStorage.setItem(COMPACT_FIELD_STORAGE_KEY, next).catch(() => {});
  }

  function reorderFilters(next: LibraryFilter[]) {
    setFilterOrder(next);
    AsyncStorage.setItem(FILTER_ORDER_STORAGE_KEY, JSON.stringify(next)).catch(() => {});
  }

  // Tiles stay a fixed, small size on every screen — a wider window just
  // fits more columns of it, rather than a fixed column count rendering
  // visibly larger tiles.
  const gutter = theme.spacing.md;
  const horizontalPadding = isWide ? pagePadding : theme.spacing.lg;
  const tileWidth = isWide ? GALLERY_TILE_WIDTH_WIDE : GALLERY_TILE_WIDTH;
  // On wide screens the list view is a table (cover, title, status, shelf,
  // rating, date in columns) instead of phone-style cards.
  const useTable = isWide && viewMode === 'list';
  const [listWidth, setListWidth] = useState(0);
  const galleryColumns =
    listWidth > 0
      ? Math.max(2, Math.floor((listWidth - horizontalPadding * 2 + gutter) / (tileWidth + gutter)))
      : 0;
  // Widened past the base gutter to close the slack Math.floor leaves
  // behind, so a full row's tiles reach the row's actual right edge exactly
  // (the same effect as justifyContent: 'space-between', without its
  // downside: applied as a real justifyContent, it would also stretch a
  // partial last row's one or two tiles apart to fill the leftover width,
  // which reads as a missing tile rather than intentional spacing. A fixed
  // gap keeps a partial row's spacing identical to a full row's while still
  // packing it to the left.)
  const galleryRowGap =
    galleryColumns > 1
      ? Math.max(gutter, (listWidth - horizontalPadding * 2 - galleryColumns * tileWidth) / (galleryColumns - 1))
      : gutter;

  // Scroll position: saved (debounced) as the list moves and put back after a
  // refresh or restart. It's only restored when the view, filter and sort are
  // the same as when it was saved — an offset in a different list means
  // nothing — and only once the list is long enough to scroll that far.
  const listRef = useRef<FlatList<LibraryEntry>>(null);
  const listHeightRef = useRef(0);
  const scrollOffsetRef = useRef(0);
  const scrollSaveTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const pendingRestoreRef = useRef<number | null>(null);
  const restoreSettledRef = useRef(false);
  const [storedScroll, setStoredScroll] = useState<{ offset: number; signature: string } | null | undefined>(undefined);
  const scrollSignature = `${viewMode}|${filter}|${sort}`;

  useEffect(() => {
    // The saved position only counts if the user was here within the last five
    // minutes (features/tabs/resumeWindow.ts); after longer away, start at the top.
    Promise.all([AsyncStorage.getItem(SCROLL_STORAGE_KEY), resumedRecently])
      .then(([raw, recent]) => {
        try {
          const parsed = recent && raw ? JSON.parse(raw) : null;
          setStoredScroll(
            parsed && typeof parsed.offset === 'number' && typeof parsed.signature === 'string' ? parsed : null
          );
        } catch {
          setStoredScroll(null);
        }
      })
      .catch(() => setStoredScroll(null));
  }, []);

  const settleRestore = useCallback(() => {
    pendingRestoreRef.current = null;
    restoreSettledRef.current = true;
  }, []);

  const tryRestoreScroll = useCallback(
    (contentHeight: number) => {
      const target = pendingRestoreRef.current;
      if (target === null) return;
      const maxOffset = Math.max(0, contentHeight - listHeightRef.current);
      listRef.current?.scrollToOffset({ offset: Math.min(target, maxOffset), animated: false });
      if (maxOffset >= target) settleRestore();
    },
    [settleRestore]
  );

  const entries = useMemo(
    () => selectLibrary(data ?? [], { filter, sort, search }),
    [data, filter, sort, search]
  );

  useEffect(() => {
    if (restoreSettledRef.current || pendingRestoreRef.current !== null) return;
    if (!(filterLoaded && sortLoaded && viewModeLoaded) || storedScroll === undefined || entries.length === 0) return;
    if (!storedScroll || storedScroll.signature !== scrollSignature || storedScroll.offset <= 0) {
      settleRestore();
      return;
    }
    pendingRestoreRef.current = storedScroll.offset;
    // Give up after a few seconds so a list that never gets long enough
    // can't hold the restore open for good.
    setTimeout(settleRestore, 5000);
  }, [filterLoaded, sortLoaded, viewModeLoaded, storedScroll, entries.length, scrollSignature, settleRestore]);

  const handleScroll = useCallback(
    (event: NativeSyntheticEvent<NativeScrollEvent>) => {
      pullHandlers.onScroll?.(event as never);
      scrollOffsetRef.current = event.nativeEvent.contentOffset.y;
      if (!restoreSettledRef.current) return;
      if (scrollSaveTimer.current) clearTimeout(scrollSaveTimer.current);
      scrollSaveTimer.current = setTimeout(() => {
        AsyncStorage.setItem(
          SCROLL_STORAGE_KEY,
          JSON.stringify({ offset: scrollOffsetRef.current, signature: scrollSignature })
        ).catch(() => {});
      }, 400);
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [scrollSignature]
  );

  const isFiltered = filter !== 'all' || search.trim().length > 0;
  const total = data?.length ?? 0;

  function selectAllVisible() {
    setSelectedIds(new Set(entries.map((entry) => entry.id)));
  }

  // Turns the header's select-all button into "deselect all" once there's
  // nothing visible left to add.
  const allVisibleSelected = entries.length > 0 && entries.every((entry) => selectedIds.has(entry.id));

  // Sharing is only ever the copy's own creator's call to make (0015's RLS
  // — book/[id].tsx's own household-share toggle is disabled the same way
  // for the same reason), so a household member's shared-with-you book in
  // the selection is silently left out of the share action rather than
  // sent as a request RLS would just reject.
  const selectedOwnedIds = useMemo(
    () => entries.filter((entry) => selectedIds.has(entry.id) && entry.user_id === user?.id).map((entry) => entry.id),
    [entries, selectedIds, user?.id]
  );

  function handleBulkShare() {
    if (!household || selectedOwnedIds.length === 0) return;
    setSelectionActionsOpen(false);
    bulkShare.mutate(
      { ids: selectedOwnedIds, householdId: household.household.id },
      { onSuccess: exitSelectMode }
    );
  }

  function confirmBulkDelete() {
    const ids = Array.from(selectedIds);
    if (ids.length === 0) return;
    setSelectionActionsOpen(false);

    const message = t('library.deleteSelectedConfirm', { count: ids.length });
    const remove = () => bulkDelete.mutate(ids, { onSuccess: exitSelectMode });

    // React Native's Alert is a no-op on web, same reasoning as
    // book/[id].tsx's own confirmDelete().
    if (Platform.OS === 'web') {
      if (globalThis.confirm(`${message}\n\n${t('common.confirmDelete')}`)) remove();
      return;
    }

    Alert.alert(t('library.deleteSelected'), `${message}\n\n${t('common.confirmDelete')}`, [
      { text: t('common.cancel'), style: 'cancel' },
      { text: t('common.delete'), style: 'destructive', onPress: remove },
    ]);
  }

  if (isPending) {
    return (
      <View style={[styles.fill, { backgroundColor: theme.colors.background, paddingTop: insets.top }]}>
        <LoadingState />
      </View>
    );
  }

  if (isError && total === 0) {
    return (
      <View style={[styles.fill, { backgroundColor: theme.colors.background, paddingTop: insets.top }]}>
        <EmptyState
          tone="error"
          title={t('error.loadFailed')}
          body={t('error.network')}
          actionLabel={t('common.retry')}
          onAction={() => refetch()}
        />
      </View>
    );
  }

  return (
    <View style={[styles.fill, styles.center, { backgroundColor: theme.colors.background, paddingTop: insets.top }]}>
    <View style={[styles.fill, { width: '100%', maxWidth: maxContentWidth }]}>
      <View style={[styles.header, { paddingHorizontal: horizontalPadding, paddingTop: theme.spacing.md }]}>
        {selectMode ? (
          <View style={styles.selectBar}>
            <Pressable
              onPress={exitSelectMode}
              hitSlop={8}
              accessibilityRole="button"
              accessibilityLabel={t('common.cancel')}
            >
              <Ionicons name="close" size={24} color={theme.colors.text} />
            </Pressable>
            <Text
              variant="title"
              style={styles.selectCount}
              accessibilityLabel={t('library.selectedCount', { count: selectedIds.size })}
            >
              {selectedIds.size}
            </Text>

            <Pressable
              onPress={allVisibleSelected ? () => setSelectedIds(new Set()) : selectAllVisible}
              hitSlop={8}
              accessibilityRole="button"
              accessibilityLabel={allVisibleSelected ? t('library.deselectAll') : t('library.selectAll')}
            >
              <Ionicons
                name={allVisibleSelected ? 'checkbox' : 'checkbox-outline'}
                size={24}
                color={allVisibleSelected ? theme.colors.primary : theme.colors.text}
              />
            </Pressable>
            <Pressable
              onPress={() => setSelectionActionsOpen(true)}
              hitSlop={8}
              accessibilityRole="button"
              accessibilityLabel={t('common.more')}
            >
              <Ionicons name="ellipsis-horizontal" size={22} color={theme.colors.text} />
            </Pressable>
          </View>
        ) : (
          <View style={styles.titleRow}>
            <View style={styles.titleText}>
              <Text variant="display">{t('library.title')}</Text>
              <Text variant="caption" color="textMuted">
                {/* While a filter or search is on: shown / total. */}
                {isFiltered ? `${entries.length} / ` : ''}
                {t('library.bookCount', { count: total })}
              </Text>
            </View>

            <View style={styles.headerActions}>
              <Pressable
                onPress={() => setViewMenuOpen(true)}
                hitSlop={8}
                accessibilityRole="button"
                accessibilityLabel={t('library.viewAndSort')}
                style={({ pressed }) => [
                  styles.iconButton,
                  {
                    backgroundColor: theme.colors.surface,
                    borderColor: theme.colors.border,
                    borderRadius: theme.radius.md,
                    opacity: pressed ? 0.7 : 1,
                  },
                ]}
              >
                <Ionicons name="options-outline" size={18} color={theme.colors.textMuted} />
              </Pressable>

              {total > 0 ? (
                <Pressable
                  onPress={() => setSelectMode(true)}
                  hitSlop={8}
                  accessibilityRole="button"
                  accessibilityLabel={t('library.select')}
                  style={({ pressed }) => [
                    styles.iconButton,
                    {
                      backgroundColor: theme.colors.surface,
                      borderColor: theme.colors.border,
                      borderRadius: theme.radius.md,
                      opacity: pressed ? 0.7 : 1,
                    },
                  ]}
                >
                  <Ionicons name="checkmark-circle-outline" size={18} color={theme.colors.textMuted} />
                </Pressable>
              ) : null}
            </View>
          </View>
        )}

        <View style={isWide ? { maxWidth: 420 } : undefined}>
        <TextField
          placeholder={t('library.searchPlaceholder')}
          value={search}
          onChangeText={setSearch}
          autoCapitalize="none"
          autoCorrect={false}
          returnKeyType="search"
          trailing={
            search ? (
              <Pressable onPress={() => setSearch('')} hitSlop={8} accessibilityLabel={t('common.clear')}>
                <Ionicons name="close-circle" size={18} color={theme.colors.textSubtle} />
              </Pressable>
            ) : (
              <Ionicons name="search" size={18} color={theme.colors.textSubtle} />
            )
          }
        />
        </View>
      </View>

      <View
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          paddingVertical: theme.spacing.md,
          paddingLeft: horizontalPadding,
          gap: theme.spacing.sm,
        }}
      >
        <Chip label={t('library.filter.all')} selected={filter === 'all'} onPress={() => setFilter('all')} />
        <DraggableFlatList
          horizontal
          data={filterOrder}
          keyExtractor={(item) => item}
          showsHorizontalScrollIndicator={false}
          style={{ flexShrink: 1 }}
          contentContainerStyle={{ gap: theme.spacing.sm, paddingRight: theme.spacing.lg }}
          onDragEnd={({ data }) => reorderFilters(data)}
          renderItem={({ item, drag, isActive }: RenderItemParams<LibraryFilter>) => (
            <Pressable onLongPress={drag} disabled={isActive} onPress={() => setFilter(item)}>
              <Chip label={t(`library.filter.${item}`)} selected={filter === item} />
            </Pressable>
          )}
        />
      </View>

      <View
        style={styles.fill}
        onLayout={(event) => {
          setListWidth(event.nativeEvent.layout.width);
          listHeightRef.current = event.nativeEvent.layout.height;
        }}
      >
      <PullToRefreshIndicator pullDistance={pullDistance} refreshing={isRefetching} />
      <FlatList
        ref={listRef}
        onContentSizeChange={(_w, h) => tryRestoreScroll(h)}
        onScrollBeginDrag={settleRestore}
        key={viewMode === 'gallery' ? `gallery-${galleryColumns}` : 'list'}
        data={entries}
        ListHeaderComponent={useTable && entries.length > 0 ? <BookTableHeader sort={sort} onSort={setSort} /> : null}
        keyExtractor={(entry) => entry.id}
        numColumns={viewMode === 'gallery' ? Math.max(galleryColumns, 1) : 1}
        // galleryRowGap (not the base gutter) — see its own comment above
        // for why: a full row's tiles reach the row's right edge exactly
        // (reading the same as space-between), while a partial row keeps
        // that identical spacing and stays packed to the left instead of
        // stretching to fill the leftover width.
        columnWrapperStyle={viewMode === 'gallery' && galleryColumns > 1 ? { gap: galleryRowGap } : undefined}
        // Missing entirely before — unlike add.tsx's catalog search (which
        // has this), tapping a result here while the search box above still
        // has the keyboard up ate the first tap as a keyboard-dismiss
        // instead of opening the book, same symptom, same fix.
        keyboardShouldPersistTaps="always"
        renderItem={({ item }) =>
          viewMode === 'gallery' ? (
            galleryColumns > 0 ? (
              <BookGridCard
                entry={item}
                width={tileWidth}
                onPress={handleCardPress}
                onLongPress={handleCardLongPress}
                selectable={selectMode}
                selected={selectedIds.has(item.id)}
              />
            ) : null
          ) : viewMode === 'compact' ? (
            <BookCompactRow
              entry={item}
              field={compactField}
              onPress={handleCardPress}
              onLongPress={handleCardLongPress}
              selectable={selectMode}
              selected={selectedIds.has(item.id)}
            />
          ) : useTable ? (
            <BookTableRow
              entry={item}
              onPress={handleCardPress}
              onLongPress={handleCardLongPress}
              selectable={selectMode}
              selected={selectedIds.has(item.id)}
            />
          ) : (
            <BookCard
              entry={item}
              onPress={handleCardPress}
              onLongPress={handleCardLongPress}
              selectable={selectMode}
              selected={selectedIds.has(item.id)}
            />
          )
        }
        contentContainerStyle={[
          entries.length === 0 && styles.fill,
          viewMode === 'gallery' && { paddingHorizontal: horizontalPadding },
          {
            paddingBottom: theme.spacing['2xl'] + keyboardHeight,
            gap: viewMode === 'gallery' ? theme.spacing.xl : 0,
          },
        ]}
        scrollEventThrottle={16}
        {...pullHandlers}
        onScroll={handleScroll}
        refreshControl={
          <RefreshControl
            refreshing={isRefetching}
            onRefresh={refetch}
            tintColor={theme.colors.primary}
          />
        }
        ListEmptyComponent={
          search.trim().length > 0 ? (
            // A text search that turns up nothing in the user's own library
            // most likely means they don't own that book yet — offer the
            // fastest path to adding it, with the same query carried over.
            <EmptyState
              icon="search-outline"
              title={t('library.noResults')}
              body={t('library.noResultsAddBody')}
              actionLabel={t('library.noResultsAddCta')}
              onAction={() => {
                setPendingAddQuery(search.trim());
                goToTab('add');
              }}
            />
          ) : isFiltered ? (
            <EmptyState
              icon="search-outline"
              title={t('library.noResults')}
              body={t('library.noResultsBody')}
              actionLabel={t('common.clear')}
              onAction={() => {
                setSearch('');
                setFilter('all');
              }}
            />
          ) : (
            <EmptyState
              title={t('library.empty.title')}
              body={t('library.empty.body')}
              actionLabel={t('library.empty.cta')}
              onAction={() => goToTab('add')}
            />
          )
        }
      />
      </View>
    </View>

      {/* A large "select all" batch (see BULK_ACTION_CHUNK_SIZE in
          lib/queries/library.ts) can take several chunked round trips —
          without this, the screen looks frozen/unresponsive for however
          long that takes, since the actions sheet already closed the
          moment the action was confirmed. */}
      {bulkDelete.isPending || bulkShare.isPending ? (
        <View
          pointerEvents="auto"
          style={[
            StyleSheet.absoluteFill,
            { backgroundColor: 'rgba(0,0,0,0.25)', alignItems: 'center', justifyContent: 'center' },
          ]}
        >
          <View
            style={{
              flexDirection: 'row',
              alignItems: 'center',
              gap: theme.spacing.sm,
              backgroundColor: theme.colors.surface,
              borderRadius: theme.radius.lg,
              paddingVertical: theme.spacing.lg,
              paddingHorizontal: theme.spacing.xl,
            }}
          >
            <ActivityIndicator color={theme.colors.primary} />
            <Text variant="body">{t(bulkDelete.isPending ? 'library.deleting' : 'library.sharing')}</Text>
          </View>
        </View>
      ) : null}

      <Sheet visible={selectionActionsOpen} onClose={() => setSelectionActionsOpen(false)}>
        {household ? (
          <>
            <ListRow
              icon="people-outline"
              label={t('library.shareWithFamily')}
              disabled={selectedOwnedIds.length === 0 || bulkShare.isPending}
              onPress={handleBulkShare}
            />
            <Divider inset={theme.spacing.lg} />
          </>
        ) : null}
        <ListRow
          icon="trash-outline"
          label={t('library.deleteSelected')}
          destructive
          disabled={bulkDelete.isPending}
          onPress={confirmBulkDelete}
        />
      </Sheet>

      <Sheet visible={viewMenuOpen} onClose={() => setViewMenuOpen(false)} title={t('library.viewAndSort')}>
        <MenuSection label={t('library.viewTitle')} theme={theme} />
        {VIEW_MODES.map((option) => (
          <Pressable
            key={option}
            onPress={() => {
              setViewMode(option);
              // Compact has one more choice (its extra field), so stay open for it.
              if (option !== 'compact') setViewMenuOpen(false);
            }}
            style={({ pressed }) => [
              styles.sortOption,
              { paddingVertical: theme.spacing.md },
              pressed && { backgroundColor: theme.colors.surfaceSunken },
            ]}
          >
            <View style={styles.viewOptionLabel}>
              <Ionicons
                name={VIEW_MODE_ICONS[option]}
                size={20}
                color={viewMode === option ? theme.colors.primary : theme.colors.textMuted}
              />
              <Text variant={viewMode === option ? 'bodyStrong' : 'body'} color={viewMode === option ? 'primary' : 'text'}>
                {t(VIEW_MODE_LABELS[option])}
              </Text>
            </View>
            {viewMode === option ? <Ionicons name="checkmark" size={20} color={theme.colors.primary} /> : null}
          </Pressable>
        ))}

        {viewMode === 'compact' ? (
          <>
            <MenuSection label={t('library.compactField')} hint={t('library.compactFieldHint')} theme={theme} />
            {COMPACT_FIELDS.map((option) => (
              <Pressable
                key={option}
                onPress={() => {
                  setCompactField(option);
                  setViewMenuOpen(false);
                }}
                style={({ pressed }) => [
                  styles.sortOption,
                  { paddingVertical: theme.spacing.md },
                  pressed && { backgroundColor: theme.colors.surfaceSunken },
                ]}
              >
                <Text variant={compactField === option ? 'bodyStrong' : 'body'} color={compactField === option ? 'primary' : 'text'}>
                  {t(`library.field.${option}`)}
                </Text>
                {compactField === option ? <Ionicons name="checkmark" size={20} color={theme.colors.primary} /> : null}
              </Pressable>
            ))}
          </>
        ) : null}

        <MenuSection label={t('common.sort')} theme={theme} />
        {SORTS.map((option) => (
          <Pressable
            key={option}
            onPress={() => {
              setSort(option);
              setViewMenuOpen(false);
            }}
            style={({ pressed }) => [
              styles.sortOption,
              { paddingVertical: theme.spacing.md },
              pressed && { backgroundColor: theme.colors.surfaceSunken },
            ]}
          >
            <Text variant={sort === option ? 'bodyStrong' : 'body'} color={sort === option ? 'primary' : 'text'}>
              {t(`library.sort.${option}`)}
            </Text>
            {sort === option ? <Ionicons name="checkmark" size={20} color={theme.colors.primary} /> : null}
          </Pressable>
        ))}
      </Sheet>
    </View>
  );
}

function MenuSection({ label, hint, theme }: { label: string; hint?: string; theme: ReturnType<typeof useTheme> }) {
  return (
    <View style={{ paddingTop: theme.spacing.md, paddingBottom: theme.spacing.xs, gap: 2 }}>
      <Text variant="caption" color="textMuted" style={{ fontWeight: '700', letterSpacing: 0.6, textTransform: 'uppercase' }}>
        {label}
      </Text>
      {hint ? (
        <Text variant="caption" color="textSubtle">
          {hint}
        </Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1, flexGrow: 1 },
  // Centers the maxWidth-capped content box below (see maxContentWidth,
  // same treatment Screen.tsx gives every screen that uses it) — this
  // screen owns a FlatList instead of Screen's ScrollView (see that
  // component's own docstring for why), so it has to apply the same
  // web-container treatment by hand.
  center: { alignItems: 'center' },
  header: { gap: 12 },
  titleRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 12 },
  titleText: { flex: 1, gap: 2 },
  // marginRight keeps the header's right-hand icons (and their tap area) clear
  // of the tab-swipe edge strip in (tabs)/_layout.tsx, which would otherwise
  // swallow taps on the outermost icon.
  selectBar: { flexDirection: 'row', alignItems: 'center', gap: 16, minHeight: 40, marginRight: 8 },
  selectCount: { flex: 1, fontVariant: ['tabular-nums'] },
  headerActions: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 4, marginRight: 8 },
  iconButton: {
    width: 34,
    height: 34,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
  },
  viewOptionLabel: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  sortOption: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
});
