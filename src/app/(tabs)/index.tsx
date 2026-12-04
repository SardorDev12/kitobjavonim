import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { useMemo, useState } from 'react';
import { Alert, FlatList, Platform, Pressable, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { BookCover } from '@/components/BookCover';
import { Button, Card, EmptyState, LoadingState, Sheet, Text, TextField } from '@/components/ui';
import { celebrateFinish } from '@/features/reading/celebration';
import { openAddBook } from '@/features/add/addFlow';
import { formatAuthors, formatDate } from '@/lib/format';
import { useI18n } from '@/lib/i18n';
import { selectLibrary, useLibrary, useUpdateReadingProgress, useUpdateUserBook } from '@/lib/queries/library';
import { computeReadingStats } from '@/lib/readingStats';
import { useLayout, useTheme } from '@/theme';
import type { LibraryEntry } from '@/types/database';

/**
 * Books currently being read, with progress/pace and a way to update them —
 * its own tab rather than spread across each book's own detail page, since
 * reading state is per-person (0020_reading_progress.sql) and this is the
 * one place to manage it across every in-progress book at once.
 *
 * No new query — reuses useLibrary() (already loads the whole library into
 * cache) filtered client-side, the same "small enough to hold in cache"
 * reasoning useLibrary() itself is built on.
 */
export default function ReadingTrackerScreen() {
  const theme = useTheme();
  const { maxContentWidth, isWide, pagePadding } = useLayout();
  const { t } = useI18n();
  const router = useRouter();
  const insets = useSafeAreaInsets();

  const { data: library, isPending } = useLibrary();
  const [activeEntry, setActiveEntry] = useState<LibraryEntry | null>(null);
  const [search, setSearch] = useState('');

  // date_started rather than updated_at: it's always set the moment a copy
  // enters 'reading' (changeStatus in book/[id].tsx, start()/reread() below)
  // and, unlike updated_at (which only reflects user_books changes), it
  // moves whenever a reader actually picks a book back up — so the freshest
  // date_started is a reliable "what am I reading right now" signal.
  const inProgress = useMemo(
    () =>
      (library ?? [])
        .filter((entry) => entry.reading_status === 'reading')
        .sort((a, b) => (b.date_started ?? '').localeCompare(a.date_started ?? '')),
    [library]
  );
  const [heroEntry, ...restInProgress] = inProgress;

  const stats = useMemo(() => computeReadingStats(library ?? []), [library]);

  // Books that match the search and aren't already being read — those are
  // what the in-progress list above is for. "Not found" here means "not in
  // your library yet," same as Library's own search: there's nothing to
  // start reading for a catalog book nobody owns a copy of.
  const searchResults = useMemo(() => {
    if (!search.trim()) return [];
    return selectLibrary(library ?? [], { filter: 'all', sort: 'title', search }).filter(
      (entry) => entry.reading_status !== 'reading'
    );
  }, [library, search]);
  const searching = search.trim().length > 0;

  if (isPending) {
    return (
      <View style={[styles.fill, { backgroundColor: theme.colors.background, paddingTop: insets.top }]}>
        <LoadingState />
      </View>
    );
  }

  // Title/stats icon/stat strip/search stay as a plain sibling above the
  // FlatList below, the same shape Library's own screen already uses (and
  // ships fine on real devices) — not a ScrollView + separate header prop,
  // which measured 0 height on at least one real Android device.
  return (
    <View style={[styles.fill, styles.center, { backgroundColor: theme.colors.background, paddingTop: insets.top }]}>
    <View style={[styles.fill, { width: '100%', maxWidth: maxContentWidth }]}>
      <View style={{ gap: theme.spacing.md, paddingHorizontal: pagePadding, paddingTop: theme.spacing.md }}>
        <View style={{ flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between' }}>
          <View style={{ gap: theme.spacing.xs, flex: 1 }}>
            <Text variant="display">{t('reading.title')}</Text>
          </View>
          <Pressable
            onPress={() => router.push('/reading/stats')}
            // Zero hitSlop on the right, plus a real margin there — this
            // sits at the top-right corner, right where (tabs)/_layout.tsx's
            // edge-swipe zone lives (its own right-edge strip, full height,
            // for switching tabs). Extending the tappable area rightward
            // into that zone is exactly what made this "hardly clickable":
            // react-native-gesture-handler's own touch arbitration there
            // was intermittently winning the touch before this plain
            // Pressable ever saw it.
            hitSlop={{ top: 14, bottom: 14, left: 16, right: 0 }}
            accessibilityRole="button"
            accessibilityLabel={t('reading.statsTitle')}
            style={{ padding: theme.spacing.xs, marginRight: theme.spacing.lg }}
          >
            <Ionicons name="stats-chart-outline" size={22} color={theme.colors.text} />
          </Pressable>
        </View>

        {inProgress.length > 0 ? (
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: theme.spacing.md }}>
            <StatChip icon="book-outline" count={inProgress.length} label={t('reading.statInProgress')} theme={theme} />
            {stats.finished.month > 0 ? (
              <>
                <View style={{ width: 3, height: 3, borderRadius: 2, backgroundColor: theme.colors.border }} />
                <StatChip
                  icon="checkmark-circle-outline"
                  count={stats.finished.month}
                  label={t('reading.statFinishedMonth')}
                  theme={theme}
                />
              </>
            ) : null}
          </View>
        ) : null}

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

      {searching ? (
        <FlatList
          data={searchResults}
          keyExtractor={(entry) => entry.id}
          renderItem={({ item }) => <StartReadingRow entry={item} onStarted={() => setSearch('')} />}
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={[
            searchResults.length === 0 && styles.fill,
            { paddingHorizontal: pagePadding, paddingTop: theme.spacing.lg, paddingBottom: theme.spacing['2xl'], gap: theme.spacing.md },
          ]}
          ListEmptyComponent={
            <EmptyState
              icon="search-outline"
              title={t('library.noResults')}
              body={t('library.noResultsAddBody')}
              actionLabel={t('library.noResultsAddCta')}
              onAction={() => {
                openAddBook(search.trim());
              }}
            />
          }
        />
      ) : (
        <FlatList
          // Wide screens show the other books being read as two columns under
          // the hero card; a changed numColumns needs a fresh list, hence the key.
          key={isWide ? 'columns-2' : 'columns-1'}
          data={restInProgress}
          numColumns={isWide ? 2 : 1}
          columnWrapperStyle={isWide ? { gap: theme.spacing.lg } : undefined}
          keyExtractor={(entry) => entry.id}
          renderItem={({ item }) =>
            isWide ? (
              <View style={{ flex: 1, maxWidth: '50%' }}>
                <ReadingRow entry={item} onUpdate={() => setActiveEntry(item)} />
              </View>
            ) : (
              <ReadingRow entry={item} onUpdate={() => setActiveEntry(item)} />
            )
          }
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={[
            inProgress.length === 0 && styles.fill,
            { paddingHorizontal: pagePadding, paddingTop: theme.spacing.lg, paddingBottom: theme.spacing['2xl'], gap: theme.spacing.lg },
          ]}
          ListHeaderComponent={
            heroEntry ? (
              <View style={{ gap: theme.spacing.lg }}>
                <SectionLabel icon="book" label={t('reading.continueReading')} tone="accent" theme={theme} />
                <HeroReadingCard entry={heroEntry} onUpdate={() => setActiveEntry(heroEntry)} />
                {restInProgress.length > 0 ? (
                  <SectionLabel label={t('reading.alsoReading')} tone="muted" theme={theme} />
                ) : null}
              </View>
            ) : null
          }
          ListEmptyComponent={
            inProgress.length === 0 ? (
              <EmptyState icon="book-outline" title={t('reading.empty')} body={t('reading.emptyBody')} />
            ) : null
          }
        />
      )}
    </View>

      <ProgressSheet visible={activeEntry !== null} onClose={() => setActiveEntry(null)} entry={activeEntry} />
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1, flexGrow: 1 },
  // Same web-container treatment as library.tsx's own "center" style — see
  // its comment for why this screen (a FlatList owner, not a Screen user)
  // has to apply maxContentWidth by hand.
  center: { alignItems: 'center' },
});

function StatChip({
  icon,
  count,
  label,
  theme,
}: {
  icon: keyof typeof Ionicons.glyphMap;
  count: number;
  label: string;
  theme: ReturnType<typeof useTheme>;
}) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
      <Ionicons name={icon} size={14} color={theme.colors.textMuted} />
      <Text variant="caption" color="textMuted">
        <Text variant="label" style={{ fontWeight: '700' }}>
          {count}
        </Text>{' '}
        {label}
      </Text>
    </View>
  );
}

/** A small uppercase label above a group of cards — an open-book icon marks the accent-toned one. */
function SectionLabel({
  icon,
  label,
  tone,
  theme,
}: {
  icon?: keyof typeof Ionicons.glyphMap;
  label: string;
  tone: 'accent' | 'muted';
  theme: ReturnType<typeof useTheme>;
}) {
  const color = tone === 'accent' ? theme.colors.primary : theme.colors.textSubtle;
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
      {icon ? <Ionicons name={icon} size={13} color={color} /> : null}
      <Text variant="micro" style={{ color, letterSpacing: 0.6 }}>
        {label.toUpperCase()}
      </Text>
    </View>
  );
}

/** The most recently started in-progress book, enlarged with a thicker progress bar and full-width actions. */
function HeroReadingCard({ entry, onUpdate }: { entry: LibraryEntry; onUpdate: () => void }) {
  const theme = useTheme();
  const { isWide } = useLayout();
  const { t, locale } = useI18n();
  const router = useRouter();
  const updateProgress = useUpdateReadingProgress();

  const progressLabel = useMemo(() => describeProgress(entry, t), [entry, t]);
  const percent = useMemo(() => effectivePercent(entry), [entry]);
  const paceEstimate = useMemo(() => describePace(entry, t), [entry, t]);

  function finish() {
    updateProgress.mutate(
      {
        userBookId: entry.id,
        patch: { reading_status: 'finished', date_finished: entry.date_finished ?? new Date().toISOString().slice(0, 10) },
      },
      { onSuccess: () => celebrateFinish({ id: entry.id, title: entry.title, authors: entry.authors }) }
    );
  }

  return (
    <Card style={theme.shadow.card}>
      {/* A separate Pressable, not Card's own onPress — the buttons below need
          to keep working as their own tap targets, and nesting them inside a
          single Pressable that also opens the book leaves the buttons' taps
          racing the card's, same reasoning BookCard's own row never bundles
          a whole card into one pressable when it holds inner controls. */}
      <Pressable
        onPress={() => router.push(`/book/${entry.id}`)}
        accessibilityRole="button"
        style={({ pressed }) => [{ flexDirection: 'row', gap: theme.spacing.md }, pressed && { opacity: 0.6 }]}
      >
        <BookCover uri={entry.cover_url} title={entry.title} authors={entry.authors} width={84} radius={theme.radius.sm} />

        <View style={{ flex: 1, gap: 2, paddingTop: 2 }}>
          <Text variant="heading" numberOfLines={2}>
            {entry.title}
          </Text>
          {entry.authors.length > 0 ? (
            <Text variant="caption" color="textMuted" numberOfLines={1}>
              {formatAuthors(entry.authors)}
            </Text>
          ) : null}

          <Text variant="body" style={{ marginTop: 6 }}>
            {progressLabel}
          </Text>
          {entry.date_started ? (
            <Text variant="caption" color="textSubtle">
              {t('book.startedOn', { date: formatDate(entry.date_started, locale) })}
            </Text>
          ) : null}
          {paceEstimate ? (
            <Text variant="caption" color="textSubtle">
              {paceEstimate}
            </Text>
          ) : null}
        </View>
      </Pressable>

      {percent != null ? <ProgressBar percent={percent} theme={theme} size="lg" /> : null}

      <View style={{ flexDirection: 'row', gap: theme.spacing.sm, marginTop: theme.spacing.md }}>
        {/* Phones: the two buttons share the row. Wide windows: each is as wide as
            its label (minimum 120), side by side at the left, instead of two
            500 px slabs. */}
        <Button title={t('reading.updateProgress')} variant="tint" onPress={onUpdate} style={isWide ? undefined : { flex: 1 }} />
        <Button
          title={t('reading.finishBook')}
          variant="secondary"
          loading={updateProgress.isPending}
          onPress={finish}
          style={isWide ? undefined : { flex: 1 }}
        />
      </View>
    </Card>
  );
}

function ReadingRow({ entry, onUpdate }: { entry: LibraryEntry; onUpdate: () => void }) {
  const theme = useTheme();
  const { isWide } = useLayout();
  const { t, locale } = useI18n();
  const router = useRouter();
  const updateProgress = useUpdateReadingProgress();

  const progressLabel = useMemo(() => describeProgress(entry, t), [entry, t]);
  const percent = useMemo(() => effectivePercent(entry), [entry]);
  const paceEstimate = useMemo(() => describePace(entry, t), [entry, t]);

  function finish() {
    updateProgress.mutate(
      {
        userBookId: entry.id,
        patch: { reading_status: 'finished', date_finished: entry.date_finished ?? new Date().toISOString().slice(0, 10) },
      },
      { onSuccess: () => celebrateFinish({ id: entry.id, title: entry.title, authors: entry.authors }) }
    );
  }

  return (
    <Card style={theme.shadow.card}>
      {/* Own Pressable, not Card's onPress — see HeroReadingCard's identical comment. */}
      <Pressable
        onPress={() => router.push(`/book/${entry.id}`)}
        accessibilityRole="button"
        style={({ pressed }) => [{ flexDirection: 'row', gap: theme.spacing.md }, pressed && { opacity: 0.6 }]}
      >
        <BookCover uri={entry.cover_url} title={entry.title} width={56} radius={theme.radius.sm} />

        <View style={{ flex: 1, gap: 2 }}>
          <Text variant="bodyStrong" numberOfLines={2}>
            {entry.title}
          </Text>
          {entry.authors.length > 0 ? (
            <Text variant="caption" color="textMuted" numberOfLines={1}>
              {formatAuthors(entry.authors)}
            </Text>
          ) : null}

          <Text variant="body" style={{ marginTop: 4 }}>
            {progressLabel}
          </Text>
          {percent != null ? <ProgressBar percent={percent} theme={theme} /> : null}
          {entry.date_started ? (
            <Text variant="caption" color="textSubtle">
              {t('book.startedOn', { date: formatDate(entry.date_started, locale) })}
            </Text>
          ) : null}
          {paceEstimate ? (
            <Text variant="caption" color="textSubtle">
              {paceEstimate}
            </Text>
          ) : null}
        </View>
      </Pressable>

      <View style={{ flexDirection: 'row', gap: theme.spacing.sm, marginTop: theme.spacing.md }}>
        <Button title={t('reading.updateProgress')} variant="secondary" size="sm" onPress={onUpdate} style={isWide ? undefined : { flex: 1 }} />
        <Button
          title={t('reading.finishBook')}
          variant="secondary"
          size="sm"
          loading={updateProgress.isPending}
          onPress={finish}
          style={isWide ? undefined : { flex: 1 }}
        />
      </View>
    </Card>
  );
}

/**
 * A search match not currently being read — one tap starts it, same
 * date_started-if-not-already-set rule book/[id].tsx's changeStatus uses.
 * onStarted clears the search afterward, which is "back to the tracker's
 * default page": the search UI drops away and the in-progress list (now
 * including this book) is what's showing.
 */
function StartReadingRow({ entry, onStarted }: { entry: LibraryEntry; onStarted: () => void }) {
  const theme = useTheme();
  const { t } = useI18n();
  const updateProgress = useUpdateReadingProgress();

  // Fire-and-forget, same as the in-progress list's own "Finish book"
  // button above — clearing the search happens immediately on tap rather
  // than waiting on the mutation to resolve, so "back to the tracker's
  // default page" isn't held up by (or silently stuck on) a network
  // round-trip.
  function start() {
    if (entry.reading_status === 'finished') {
      const message = t('reading.rereadBody', { title: entry.title });
      if (Platform.OS === 'web') {
        if (globalThis.confirm(message)) reread();
        return;
      }
      Alert.alert(t('reading.rereadTitle'), message, [
        { text: t('common.cancel'), style: 'cancel' },
        { text: t('reading.rereadConfirm'), onPress: reread },
      ]);
      return;
    }

    updateProgress.mutate({
      userBookId: entry.id,
      patch: { reading_status: 'reading', date_started: entry.date_started ?? new Date().toISOString().slice(0, 10) },
    });
    onStarted();
  }

  // A fresh read, not a resumed one: date_started resets to today and
  // current_page/progress_percent are cleared so the progress bar doesn't
  // start out looking nearly done. rating/review/date_finished must also go
  // — the review_requires_finished check constraint (0020_reading_progress.sql)
  // rejects any of them staying set once reading_status isn't 'finished',
  // the same rule book/[id].tsx's changeStatus already follows when leaving
  // "finished" for any other status.
  function reread() {
    updateProgress.mutate({
      userBookId: entry.id,
      patch: {
        reading_status: 'reading',
        date_started: new Date().toISOString().slice(0, 10),
        date_finished: null,
        current_page: null,
        progress_percent: null,
        rating: null,
        review: null,
      },
    });
    onStarted();
  }

  return (
    <Card>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: theme.spacing.md }}>
        <BookCover uri={entry.cover_url} title={entry.title} width={48} radius={theme.radius.sm} />

        <View style={{ flex: 1, gap: 2 }}>
          <Text variant="bodyStrong" numberOfLines={2}>
            {entry.title}
          </Text>
          {entry.authors.length > 0 ? (
            <Text variant="caption" color="textMuted" numberOfLines={1}>
              {formatAuthors(entry.authors)}
            </Text>
          ) : null}
        </View>

        <Button title={t('reading.startReading')} variant="secondary" size="sm" loading={updateProgress.isPending} onPress={start} />
      </View>
    </Card>
  );
}

/** The copy's own page count, if known. */
function effectiveTotal(entry: LibraryEntry): number | null {
  return entry.page_count;
}

/** Progress as a 0-100 whole number, page-based when a total is known, else the legacy percent field. */
function effectivePercent(entry: LibraryEntry): number | null {
  const total = effectiveTotal(entry);
  if (total && entry.current_page) return Math.round((entry.current_page / total) * 100);
  return entry.progress_percent;
}

function describeProgress(entry: LibraryEntry, t: ReturnType<typeof useI18n>['t']): string {
  const total = effectiveTotal(entry);
  if (total && entry.current_page) {
    const percent = Math.round((entry.current_page / total) * 100);
    return t('book.progressPageOf', { page: entry.current_page, total, percent });
  }
  if (entry.progress_percent != null) return t('book.progressPercent', { percent: entry.progress_percent });
  return t('book.progressEmpty');
}

function describePace(entry: LibraryEntry, t: ReturnType<typeof useI18n>['t']): string | null {
  const total = effectiveTotal(entry);
  if (!total || !entry.current_page) return null;

  const pagesLeft = Math.max(0, total - entry.current_page);
  return pagesLeft > 0 ? t('book.pagesLeft', { count: pagesLeft }) : null;
}

/**
 * A fill bar showing progress toward the effective total — full once the reader
 * hits the last page. The hero card uses the thicker `lg` size with a trailing
 * percent pill; compact rows use the default thin bar.
 */
function ProgressBar({
  percent,
  theme,
  size = 'sm',
}: {
  percent: number;
  theme: ReturnType<typeof useTheme>;
  size?: 'sm' | 'lg';
}) {
  const clamped = Math.max(0, Math.min(100, percent));
  const height = size === 'lg' ? 8 : 6;
  const track = (
    <View
      style={{
        flex: 1,
        height,
        borderRadius: height / 2,
        backgroundColor: theme.colors.surfaceSunken,
        overflow: 'hidden',
      }}
    >
      <View style={{ height: '100%', width: `${clamped}%`, borderRadius: height / 2, backgroundColor: theme.colors.primary }} />
    </View>
  );

  if (size !== 'lg') {
    return <View style={{ marginTop: 6 }}>{track}</View>;
  }

  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: theme.spacing.sm, marginTop: theme.spacing.sm }}>
      {track}
      <View
        style={{
          backgroundColor: theme.colors.primarySoft,
          paddingHorizontal: theme.spacing.sm,
          paddingVertical: 3,
          borderRadius: theme.radius.pill,
        }}
      >
        <Text variant="caption" style={{ color: theme.colors.primaryOnSoft, fontWeight: '700' }}>
          {clamped}%
        </Text>
      </View>
    </View>
  );
}

function ProgressSheet({ visible, onClose, entry }: { visible: boolean; onClose: () => void; entry: LibraryEntry | null }) {
  const theme = useTheme();
  const { t } = useI18n();
  const updateProgress = useUpdateReadingProgress();
  const updateUserBook = useUpdateUserBook();

  return (
    <Sheet visible={visible} onClose={onClose} title={t('reading.updateProgress')}>
      {entry ? (
        <ProgressSheetForm
          key={`${entry.id}-${entry.updated_at}`}
          entry={entry}
          onSave={async ({ totalPages, currentPage }) => {
            // Nothing changed (the page field was left empty and the total
            // was already known): close without a pointless save.
            if (totalPages == null && (currentPage ?? null) === (entry.current_page ?? null)) {
              onClose();
              return;
            }

            // A newly-entered total goes on the copy itself (user_books.page_count)
            // — shared with the household, unlike current_page below, which is
            // this reader's own reading_progress row.
            await Promise.all([
              updateProgress.mutateAsync({ userBookId: entry.id, patch: { current_page: currentPage, progress_percent: null } }),
              totalPages != null ? updateUserBook.mutateAsync({ id: entry.id, patch: { page_count: totalPages } }) : Promise.resolve(),
            ]);
            onClose();
          }}
          saving={updateProgress.isPending || updateUserBook.isPending}
          theme={theme}
          t={t}
        />
      ) : null}
    </Sheet>
  );
}

/**
 * Progress only — no reading-status chips. Status changes now live on the
 * row itself (the "Finish book" button). Always page-based: when the copy's
 * own page_count isn't known yet, asks for it once (reusing book.pages — no
 * new copy) alongside the current page, saving both together.
 */
function ProgressSheetForm({
  entry,
  onSave,
  saving,
  theme,
  t,
}: {
  entry: LibraryEntry;
  onSave: (input: { totalPages: number | null; currentPage: number | null }) => void;
  saving: boolean;
  theme: ReturnType<typeof useTheme>;
  t: ReturnType<typeof useI18n>['t'];
}) {
  const knownTotal = effectiveTotal(entry);
  const [totalPagesInput, setTotalPagesInput] = useState('');
  const savedPage = entry.current_page ?? 0;
  // The page being typed in — empty means "leave the saved page as it is".
  const [page, setPage] = useState('');

  const enteredTotal = knownTotal ?? (Number.isFinite(Number(totalPagesInput)) ? Number(totalPagesInput) : 0);
  const canSave = enteredTotal > 0;

  function save() {
    if (enteredTotal <= 0) return;
    const parsedPage = page.trim() === '' ? savedPage : Number(page);
    const clamped = Number.isFinite(parsedPage) ? Math.min(Math.max(parsedPage, 0), enteredTotal) : 0;
    onSave({
      totalPages: knownTotal ? null : enteredTotal,
      currentPage: clamped > 0 ? clamped : null,
    });
  }

  return (
    <View style={{ gap: theme.spacing.lg }}>
      {!knownTotal ? (
        <TextField
          label={t('book.pages')}
          value={totalPagesInput}
          onChangeText={setTotalPagesInput}
          keyboardType="number-pad"
          inputMode="numeric"
        />
      ) : null}

      {/* The saved page is shown for reference; the field below takes the
          new current page as an absolute number — not an amount to add — and
          accepts a lower page too, so a wrong entry is fixed by typing the
          right page again. */}
      <View style={{ gap: theme.spacing.xs }}>
        <Text variant="label" color="textMuted">
          {t('book.currentPage')}
        </Text>
        <Text variant="bodyStrong">{savedPage}</Text>
      </View>

      <TextField
        label={t('book.readToday')}
        hint={enteredTotal > 0 ? t('book.currentPageHint', { total: enteredTotal }) : undefined}
        value={page}
        onChangeText={setPage}
        keyboardType="number-pad"
        inputMode="numeric"
        maxLength={enteredTotal > 0 ? String(enteredTotal).length : undefined}
      />

      <Button title={t('common.save')} fullWidth loading={saving} disabled={!canSave} onPress={save} />
    </View>
  );
}

