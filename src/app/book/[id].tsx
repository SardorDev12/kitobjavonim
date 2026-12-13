import Ionicons from '@/components/Ionicons';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { Platform, Pressable, StyleSheet, View } from 'react-native';

import { BookCover } from '@/components/BookCover';
import { CategoryPicker } from '@/components/CategoryPicker';
import { ListingSheet } from '@/components/ListingSheet';
import { ProgressSheet } from '@/components/ProgressSheet';
import {
  AuthorsField,
  BackHeader,
  Button,
  Card,
  Chip,
  EmptyState,
  HeaderIconButton,
  LoadingState,
  Rating,
  Screen,
  SectionHeader,
  Sheet,
  Text,
  TextField,
  Toggle,
} from '@/components/ui';
import { celebrateFinish } from '@/features/reading/celebration';
import { useBookMinutes } from '@/features/reading/readingMinutes';
import { splitMinutes } from '@/features/reading/readingMinutesCalc';
import { confirmDialog } from '@/features/dialog/dialog';
import { useAuth } from '@/features/auth/AuthProvider';
import { goToTab } from '@/features/tabs/activeTab';
import { hasContactMethod } from '@/lib/contactMethod';
import { describeError } from '@/lib/errors';
import { formatAuthors, formatDate, formatPrice, parseAuthors, readingPercent } from '@/lib/format';
import { useI18n } from '@/lib/i18n';
import { pickAndUploadBookCover, uploadDroppedBookCover } from '@/lib/images';
import { useImageDropZone } from '@/lib/useImageDropZone';
import { useBookCategories, useSetBookCategories } from '@/lib/queries/categories';
import { useHousehold } from '@/lib/queries/household';
import {
  useDeleteUserBook,
  useLibraryEntry,
  useUpdateReadingProgress,
  useUpdateUserBook,
  type UpdateUserBookInput,
} from '@/lib/queries/library';
import { useLayout, useTheme } from '@/theme';
import { READING_STATUSES, type ReadingStatus } from '@/types/database';

export default function BookDetailScreen() {
  const theme = useTheme();
  const { isWide } = useLayout();
  const { t, locale } = useI18n();
  const router = useRouter();
  const { id } = useLocalSearchParams<{ id: string }>();
  const { user, profile } = useAuth();

  const { data: entry, isPending, isError } = useLibraryEntry(id);
  const { data: household } = useHousehold();
  const updateBook = useUpdateUserBook();
  const updateProgress = useUpdateReadingProgress();
  const deleteBook = useDeleteUserBook();
  const { data: categories } = useBookCategories(entry?.id);
  const setCategories = useSetBookCategories();
  const bookMinutes = useBookMinutes(entry?.id);
  const bookTime = splitMinutes(bookMinutes);

  const [editBookOpen, setEditBookOpen] = useState(false);

  const [reviewOpen, setReviewOpen] = useState(false);
  const [progressOpen, setProgressOpen] = useState(false);
  const [listingOpen, setListingOpen] = useState(false);

  // Free-text "where is this book" note — same reasoning as districtName in
  // onboarding.tsx/profile.tsx: entry loads async, so a plain useState
  // initializer would run before it resolves. Re-synced whenever the
  // server value changes, but only while the field still matches what it
  // last synced to — otherwise a background refetch racing the explicit
  // Save button below (which saves, then invalidates, then refetches)
  // could land *after* this screen remounts and clobber a value that
  // already saved, with a stale one read moments earlier from cache.
  //
  // Saved automatically once typing pauses (see the autosave effect below),
  // and straight away when the field loses focus or the screen closes. A
  // stray tap into the field changes nothing, so nothing is saved, and a
  // value is only saved after a pause, never half-way through a word.
  const [shelfNote, setShelfNote] = useState('');
  const lastSyncedShelfNoteRef = useRef<string | null>(null);
  useEffect(() => {
    if (!entry) return;
    const serverValue = entry.shelf_note ?? '';
    // Captured *before* the ref below is overwritten, not read from the ref
    // inside the updater — setShelfNote's updater function only actually
    // runs during React's next render pass, by which point the plain
    // synchronous write on the next line has already happened. Reading
    // `.current` from inside the updater was comparing the field's old text
    // against the *new* server value instead of the *previous* one, so the
    // "does this still match what we last synced" check was never true
    // once the ref had been written at all — including the very first
    // time a book that already had a location loaded, which always left
    // the field blank no matter what the server actually had.
    const previouslySynced = lastSyncedShelfNoteRef.current;
    lastSyncedShelfNoteRef.current = serverValue;
    setShelfNote((current) => (previouslySynced === null || current === previouslySynced ? serverValue : current));
  }, [entry]);

  // Autosave for the location. `pendingNoteRef` always holds the value still
  // waiting to be saved (null when there's none), so the blur handler and the
  // unmount cleanup can flush exactly that, not a stale closure value.
  const pendingNoteRef = useRef<string | null>(null);
  const entryIdRef = useRef<string | null>(null);
  entryIdRef.current = entry?.id ?? null;
  const savedNoteRef = useRef<string>('');
  savedNoteRef.current = entry?.shelf_note ?? '';
  const [noteSavedAt, setNoteSavedAt] = useState(0);

  function flushShelfNote() {
    const value = pendingNoteRef.current;
    const id = entryIdRef.current;
    pendingNoteRef.current = null;
    if (value === null || !id || value === savedNoteRef.current) return;
    updateBook.mutate(
      { id, patch: { shelf_note: value || null } },
      { onSuccess: () => setNoteSavedAt(Date.now()) }
    );
  }

  useEffect(() => {
    if (!entry) return;
    const trimmed = shelfNote.trim();
    if (trimmed === (entry.shelf_note ?? '')) {
      pendingNoteRef.current = null;
      return;
    }
    pendingNoteRef.current = trimmed;
    const timer = setTimeout(flushShelfNote, 900);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [shelfNote, entry?.shelf_note]);

  // Closing the screen within the pause still saves what was typed.
  useEffect(() => () => flushShelfNote(), []); // eslint-disable-line react-hooks/exhaustive-deps

  // A page loaded directly (a deep link, or a browser refresh — both routine
  // on web) has no in-app navigation history to pop, so router.back() alone
  // would silently do nothing and leave the back button dead. Falling back to
  // the library root guarantees it always goes somewhere.
  function goBack() {
    if (router.canGoBack()) router.back();
    else router.replace('/(tabs)');
  }

  const header = (
    <BackHeader
      size="detail"
      onBack={goBack}
      right={
        entry ? (
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: theme.spacing.sm }}>
            {isWide ? (
              <Button title={t('common.edit')} variant="secondary" size="sm" onPress={() => setEditBookOpen(true)} />
            ) : (
              <HeaderIconButton icon="pencil-outline" label={t('common.edit')} onPress={() => setEditBookOpen(true)} />
            )}
          </View>
        ) : null
      }
    />
  );

  if (isPending) {
    return (
      <View style={styles.fill}>
        {header}
        <Screen size="detail">
          <LoadingState />
        </Screen>
      </View>
    );
  }

  if (isError || !entry) {
    return (
      <View style={styles.fill}>
        {header}
        <Screen size="detail">
          <EmptyState tone="error" title={t('error.notFound')} />
        </Screen>
      </View>
    );
  }

  const isListed = entry.availability_type !== 'private';

  function patch(changes: Parameters<typeof updateBook.mutate>[0]['patch']) {
    updateBook.mutate({ id: entry!.id, patch: changes });
  }

  function patchAsync(changes: Parameters<typeof updateBook.mutate>[0]['patch']) {
    return updateBook.mutateAsync({ id: entry!.id, patch: changes });
  }

  // The signed-in user's own reading state on this copy — status, progress,
  // rating/review/notes — separate from patch()/patchAsync() above, which
  // only ever touch physical-copy fields (shelf, listing, condition,
  // household sharing). See 0020_reading_progress.sql: a shared copy's
  // reading state is per-person, so this always writes to the *viewer's
  // own* reading_progress row, never entry.user_id's.
  function patchProgress(changes: Parameters<typeof updateProgress.mutate>[0]['patch'], onSuccess?: () => void) {
    updateProgress.mutate({ userBookId: entry!.id, patch: changes }, { onSuccess });
  }

  function changeStatus(status: ReadingStatus) {
    // Leaving "finished" would strand a rating and review on a book the user is
    // no longer marking as read, and the DB constraint rejects that pairing, so
    // the review is cleared alongside the status.
    if (status !== 'finished' && entry!.reading_status === 'finished') {
      patchProgress({ reading_status: status, rating: null, review: null, date_finished: null });
      return;
    }

    if (status === 'finished' && !entry!.date_finished) {
      patchProgress(
        { reading_status: status, date_finished: new Date().toISOString().slice(0, 10) },
        () => celebrateFinish({ id: entry!.id, title: entry!.title, authors: entry!.authors })
      );
      return;
    }

    if (status === 'reading' && !entry!.date_started) {
      patchProgress({ reading_status: status, date_started: new Date().toISOString().slice(0, 10) });
      return;
    }

    // Backing out to "want to read" abandons whatever progress existed —
    // same spirit as clearing rating/review/date_finished above when
    // leaving "finished".
    if (status === 'want_to_read' && (entry!.reading_status === 'reading' || entry!.reading_status === 'finished')) {
      patchProgress({ reading_status: status, date_started: null, current_page: null, progress_percent: null });
      return;
    }

    patchProgress({ reading_status: status });
  }

  function confirmDelete() {
    const title = t('book.deleteBook');
    const message = t('book.deleteConfirm', { title: entry!.title });

    const remove = async () => {
      await deleteBook.mutateAsync(entry!.id);
      router.replace('/(tabs)');
      goToTab('library');
    };

    void confirmDialog({
      icon: 'trash-outline',
      tone: 'danger',
      title,
      message: `${message}\n\n${t('common.confirmDelete')}`,
      confirmLabel: t('common.delete'),
      cancelLabel: t('common.cancel'),
    }).then((ok) => {
      if (ok) void remove();
    });
  }

  const identity = (
    <>
        {/* ---------------------------------------------------------------- */}
        <View style={[styles.hero, { gap: theme.spacing.lg }, isWide && { flexDirection: 'column' }]}>
          <BookCover
            uri={entry.cover_url}
            title={entry.title}
            authors={entry.authors}
            width={isWide ? 200 : 110}
            radius={theme.radius.md}
          />

          <View style={styles.heroText}>
            <Text variant="title">{entry.title}</Text>
            {entry.subtitle ? (
              <Text variant="body" color="textMuted">
                {entry.subtitle}
              </Text>
            ) : null}
            {entry.authors.length > 0 ? (
              <Text variant="body" color="textMuted">
                {formatAuthors(entry.authors)}
              </Text>
            ) : null}

            {/* Facts as small pills: the total pages (a one-tap way to add them when
                missing) and the time spent in timed sessions on this book (this device only). */}
            <View style={styles.facts}>
              <Pressable
                onPress={() => setEditBookOpen(true)}
                hitSlop={8}
                accessibilityRole="button"
                style={[styles.fact, { backgroundColor: entry.page_count ? theme.colors.surfaceSunken : theme.colors.primarySoft }]}
              >
                <Ionicons
                  name="document-text-outline"
                  size={14}
                  color={entry.page_count ? theme.colors.textMuted : theme.colors.primaryOnSoft}
                />
                <Text variant="caption" style={{ color: entry.page_count ? theme.colors.textMuted : theme.colors.primaryOnSoft, fontWeight: '600' }}>
                  {entry.page_count ? t('reading.statsPagesCount', { count: entry.page_count }) : t('book.addPageCount')}
                </Text>
              </Pressable>
              {bookMinutes > 0 ? (
                <View style={[styles.fact, { backgroundColor: theme.colors.surfaceSunken }]}>
                  <Ionicons name="timer-outline" size={14} color={theme.colors.textMuted} />
                  <Text variant="caption" style={{ color: theme.colors.textMuted, fontWeight: '600' }}>
                    {t('reading.timer.bookTime', {
                      time: bookTime.hours > 0 ? t('reading.timer.hoursMinutes', { hours: bookTime.hours, minutes: bookTime.minutes }) : t('reading.timer.minutesShort', { count: bookTime.minutes }),
                    })}
                  </Text>
                </View>
              ) : null}
            </View>

            <Text variant="caption" color="textSubtle" style={{ marginTop: 4 }}>
              {t('book.addedOn', { date: formatDate(entry.date_added, locale) })}
            </Text>
            {entry.user_id !== user?.id && entry.added_by_name ? (
              <Text variant="caption" color="textSubtle">
                {t('household.addedBy', { name: entry.added_by_name })}
              </Text>
            ) : null}
          </View>
        </View>

        {/* Reading status --------------------------------------------------- */}
        <View style={{ gap: theme.spacing.sm }}>
          <Text variant="label" color="textMuted">
            {t('book.readingStatusLabel')}
          </Text>
          {/* One segmented control: the track is sunken, the chosen status is raised. */}
          <View style={[styles.statusRow, { backgroundColor: theme.colors.surfaceSunken, borderRadius: theme.radius.lg }]}>
            {READING_STATUSES.map((option) => {
              const selected = entry.reading_status === option;
              return (
                <Pressable
                  key={option}
                  onPress={() => changeStatus(option)}
                  accessibilityRole="button"
                  accessibilityState={{ selected }}
                  style={({ pressed }) => [
                    styles.statusButton,
                    { borderRadius: theme.radius.md },
                    selected && { backgroundColor: theme.scheme === 'dark' ? theme.colors.surfaceRaised2 : theme.colors.surfaceRaised, ...theme.shadow.card },
                    pressed && { opacity: 0.7 },
                  ]}
                >
                  <Text variant="label" numberOfLines={1} style={{ color: selected ? theme.colors.text : theme.colors.textMuted, fontWeight: selected ? '700' : '600' }}>
                    {t(`status.${option}`)}
                  </Text>
                </Pressable>
              );
            })}
          </View>
          {entry.date_finished ? (
            <Text variant="caption" color="textSubtle">
              {t('book.finishedOn', { date: formatDate(entry.date_finished, locale) })}
            </Text>
          ) : null}
        </View>
    </>
  );

  const percent = readingPercent(entry);

  const details = (
    <>
        {/* Reading: where I am, and the two things to do about it. */}
        {entry.reading_status === 'reading' ? (
          <Card>
            {percent != null ? (
              <View style={{ gap: theme.spacing.sm }}>
                <View style={{ flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between' }}>
                  <Text style={{ fontSize: 32, lineHeight: 38, fontWeight: '800', letterSpacing: -0.5, color: theme.colors.primary }}>{percent}%</Text>
                  {entry.page_count && entry.current_page ? (
                    <Text variant="caption" color="textMuted">
                      {t('reading.pageOfTotal', { page: entry.current_page, total: entry.page_count })}
                    </Text>
                  ) : null}
                </View>
                <View style={{ height: 8, borderRadius: 4, backgroundColor: theme.colors.surfaceSunken, overflow: 'hidden' }}>
                  <View style={{ height: '100%', width: `${percent}%`, borderRadius: 4, backgroundColor: theme.colors.primary }} />
                </View>
              </View>
            ) : (
              <Text variant="body" color="textMuted">
                {t('book.progressEmpty')}
              </Text>
            )}
            <View style={{ flexDirection: 'row', gap: theme.spacing.sm, marginTop: theme.spacing.md }}>
              <View style={{ flex: 1 }}>
                <Button title={t('reading.actionUpdate')} variant="tint" size="sm" block onPress={() => setProgressOpen(true)} />
              </View>
              <View style={{ flex: 1 }}>
                <Button
                  title={t('reading.actionRead')}
                  size="sm"
                  icon="timer-outline"
                  block
                  onPress={() => router.push({ pathname: '/reading/timer', params: { entryId: entry.id } })}
                />
              </View>
            </View>
          </Card>
        ) : null}

        {/* Review — only once there's something to review; see changeStatus()
            above for why leaving "finished" always clears rating/review too. */}
        {entry.reading_status === 'finished' ? (
          <Card>
            <SectionHeader
              title={t('book.review')}
              action={
                <Pressable onPress={() => setReviewOpen(true)} hitSlop={8}>
                  <Text variant="label" color="primary">
                    {t('book.writeReview')}
                  </Text>
                </Pressable>
              }
            />
            {entry.rating ? <Rating value={entry.rating} readOnly size={22} /> : null}
            {entry.review ? (
              <Text variant="body" style={{ marginTop: theme.spacing.sm }}>
                {entry.review}
              </Text>
            ) : null}
          </Card>
        ) : null}

        {/* Location --------------------------------------------------------- */}
        <View style={{ gap: theme.spacing.sm }}>
          <TextField
            label={t('book.location')}
            placeholder={t('book.locationPlaceholder')}
            value={shelfNote}
            onChangeText={setShelfNote}
            onBlur={flushShelfNote}
            maxLength={200}
            labelAccessory={
              // On the label's own row, so the field never moves while saving.
              <Text variant="caption" color="textSubtle">
                {updateBook.isPending
                  ? t('common.saving')
                  : shelfNote.trim() === (entry.shelf_note ?? '') && noteSavedAt > 0
                    ? t('common.saved')
                    : ''}
              </Text>
            }
          />
        </View>

        {/* Household sharing -------------------------------------------------
            Only the copy's own creator may un-share it (0015's RLS: a
            non-creator's UPDATE only passes WITH CHECK while household_id
            stays set to a household they're in — setting it to null fails).
            Disabling the toggle for anyone else avoids a confusing failed
            attempt rather than relying on the error message alone. */}
        {household ? (
          <Toggle
            label={t('household.share')}
            hint={t('household.shareHint', { name: household.household.name })}
            value={Boolean(entry.household_id)}
            disabled={entry.user_id !== user?.id}
            onChange={(value) => patch({ household_id: value ? household.household.id : null })}
          />
        ) : null}

        {/* Listing ---------------------------------------------------------- */}
        <Card>
          <SectionHeader
            title={t('book.listing')}
            action={
              <Pressable onPress={() => setListingOpen(true)} hitSlop={8}>
                <Text variant="label" color="primary">
                  {isListed ? t('common.edit') : t('common.add')}
                </Text>
              </Pressable>
            }
          />

          {isListed ? (
            <View style={{ gap: theme.spacing.sm }}>
              <View style={styles.chips}>
                <Chip readOnly tone="warning" label={t(`availability.${entry.availability_type}`)} />
                {entry.condition ? <Chip readOnly label={t(`condition.${entry.condition}`)} /> : null}
              </View>

              {entry.sale_price !== null ? (
                <Text variant="bodyStrong" color="primary">
                  {formatPrice(entry.sale_price, locale, entry.sale_currency)}
                  {entry.price_negotiable ? ` · ${t('book.negotiable')}` : ''}
                </Text>
              ) : null}

              {entry.exchange_preferences ? (
                <Text variant="body" color="textMuted">
                  {t('discover.wants')}: {entry.exchange_preferences}
                </Text>
              ) : null}

              <Button
                title={t('book.removeListing')}
                variant="ghost"
                size="sm"
                onPress={() => patch({ availability_type: 'private' })}
              />
            </View>
          ) : (
            <Text variant="caption" color="textSubtle">
              {t('book.notListed')}
            </Text>
          )}
        </Card>

        {/* Categories -------------------------------------------------------
            Saved straight away rather than behind a Save button: these are one
            tap each, and they are what makes this book findable under a category
            filter on the Exchange screen. */}
        <Card>
          <CategoryPicker
            label={t('book.categories')}
            selected={categories ?? []}
            onChange={(next) =>
              setCategories.mutate({
                userBookId: entry.id,
                categoryIds: next,
                previous: categories ?? [],
              })
            }
          />
        </Card>

        {/* Removing the copy: plain red text, away from the main actions. */}
        <Pressable
          onPress={confirmDelete}
          accessibilityRole="button"
          style={({ pressed }) => [styles.remove, pressed && { opacity: 0.6 }]}
        >
          <Text variant="bodyStrong" style={{ color: theme.colors.danger }}>
            {t('book.deleteBook')}
          </Text>
        </Pressable>
    </>
  );

  return (
    <View style={styles.fill}>
      {header}

      <Screen scroll size="detail">
      {/* Phones: one stack. Wide windows: the book's identity (cover, title,
          status) in a column of its own that stays in view, and the detail
          cards beside it. The same two blocks are used for both. */}
      <View
        style={
          isWide
            ? { flexDirection: 'row', alignItems: 'flex-start', gap: theme.spacing['2xl'], paddingTop: theme.spacing.md, paddingBottom: theme.spacing.xl }
            : { gap: theme.spacing.xl, paddingBottom: theme.spacing.xl }
        }
      >
        {isWide ? (
          <View
            style={[
              { width: 300, gap: theme.spacing.xl },
              // Sticky is a web-only style; tablets simply scroll it with the page.
              Platform.OS === 'web' ? ({ position: 'sticky', top: theme.spacing.lg } as object) : null,
            ]}
          >
            {identity}
          </View>
        ) : (
          identity
        )}
        {isWide ? <View style={{ flex: 1, minWidth: 0, gap: theme.spacing.xl }}>{details}</View> : details}
      </View>

      {/* Both sheets seed their form state from the entry on mount, so they are
          keyed to it — otherwise reopening one after a save would show the
          values from before the edit. */}
      <ReviewSheet
        key={`review-${entry.updated_at}`}
        visible={reviewOpen}
        onClose={() => setReviewOpen(false)}
        initialRating={entry.rating}
        initialReview={entry.review}
        onSave={(rating, review) =>
          patchProgress({
            rating,
            review,
            reading_status: 'finished',
            date_finished: entry.date_finished ?? new Date().toISOString().slice(0, 10),
          })
        }
      />

      <ProgressSheet visible={progressOpen} onClose={() => setProgressOpen(false)} entry={entry} />

      <ListingSheet
        key={`listing-${entry.updated_at}`}
        visible={listingOpen}
        onClose={() => setListingOpen(false)}
        entry={entry}
        canList={hasContactMethod(profile)}
        onOpenProfile={() => {
          setListingOpen(false);
          router.push('/settings/profile');
        }}
        onSave={patchAsync}
      />

      <EditBookSheet
        key={`book-${entry.id}-${entry.updated_at}`}
        visible={editBookOpen}
        onClose={() => setEditBookOpen(false)}
        entry={entry}
        onSave={(patchValues) =>
          updateBook.mutate({
            id: entry.id,
            patch: patchValues,
            previousCoverUrl: entry.cover_url,
          })
        }
      />

      </Screen>

    </View>
  );
}

// -----------------------------------------------------------------------------

function EditBookSheet({
  visible,
  onClose,
  entry,
  onSave,
}: {
  visible: boolean;
  onClose: () => void;
  entry: {
    title: string;
    authors: string[];
    page_count: number | null;
    cover_url: string | null;
  };
  onSave: (patch: UpdateUserBookInput['patch']) => void;
}) {
  const theme = useTheme();
  const { isWide } = useLayout();
  const { t } = useI18n();
  const { user } = useAuth();

  const [title, setTitle] = useState(entry.title);
  const [authors, setAuthors] = useState(entry.authors.join(', '));
  const [pages, setPages] = useState(entry.page_count?.toString() ?? '');
  const [coverUrl, setCoverUrl] = useState(entry.cover_url);
  const [coverUploading, setCoverUploading] = useState(false);
  const [coverError, setCoverError] = useState<string | null>(null);
  const [titleError, setTitleError] = useState<string | null>(null);

  async function pickCover() {
    if (!user || coverUploading) return;
    setCoverUploading(true);
    setCoverError(null);
    try {
      const url = await pickAndUploadBookCover(user.id, t);
      if (url) setCoverUrl(url);
    } catch (cause) {
      setCoverError(describeError(cause, t));
    } finally {
      setCoverUploading(false);
    }
  }

  async function dropCover(file: File) {
    if (!user || coverUploading) return;
    setCoverUploading(true);
    setCoverError(null);
    try {
      const url = await uploadDroppedBookCover(user.id, file);
      if (url) setCoverUrl(url);
      else setCoverError(t('manual.coverNotImage'));
    } catch (cause) {
      setCoverError(describeError(cause, t));
    } finally {
      setCoverUploading(false);
    }
  }

  const { ref: coverDropRef, isDragOver: coverDragOver } = useImageDropZone(dropCover, !coverUploading);

  function save() {
    if (!title.trim()) {
      setTitleError(t('manual.titleRequired'));
      return;
    }

    const parsedPages = Number(pages);

    onSave({
      title: title.trim(),
      authors: parseAuthors(authors),
      page_count: Number.isFinite(parsedPages) && parsedPages > 0 ? parsedPages : null,
      cover_url: coverUrl,
    });

    onClose();
  }

  return (
    <Sheet visible={visible} onClose={onClose} title={t('book.editDetails')}>
      <View style={{ gap: theme.spacing.lg }}>
        {/* The drop target is this outer View, not the Pressable inside it —
            react-native-web's Pressable wires its own pointer/hover handling
            onto the same node, and that combination doesn't reliably deliver
            native HTML5 drag events. A plain View ref does. */}
        <View
          ref={coverDropRef}
          style={[
            // Always-visible on web, not just on drag-over — a hover-only
            // highlight has nothing to hover over until the user already
            // knows dropping is possible here.
            Platform.OS === 'web' && {
              borderRadius: theme.radius.md,
              borderWidth: 1,
              borderStyle: 'dashed',
              borderColor: coverDragOver ? theme.colors.primary : theme.colors.borderStrong,
              padding: theme.spacing.sm,
            },
          ]}
        >
        <Pressable
          onPress={pickCover}
          disabled={coverUploading}
          accessibilityRole="button"
          accessibilityLabel={t('manual.cover')}
          style={({ pressed }) => [styles.editCoverRow, { opacity: pressed || coverUploading ? 0.7 : 1 }]}
        >
          <BookCover uri={coverUrl} title={title || entry.title} width={80} radius={theme.radius.sm} />
          <View style={styles.editCoverAction}>
            <Ionicons
              name={coverUploading ? 'cloud-upload-outline' : 'camera-outline'}
              size={16}
              color={theme.colors.primary}
            />
            <Text variant="label" color="primary">
              {coverUploading
                ? t('common.saving')
                : coverUrl
                  ? t('manual.changeCover')
                  : Platform.OS === 'web' && isWide
                    ? t('manual.addCoverWeb')
                    : t('manual.addCover')}
            </Text>
          </View>
        </Pressable>
        </View>

        {coverError ? (
          <Text variant="caption" color="danger">
            {coverError}
          </Text>
        ) : null}

        <TextField
          label={t('manual.bookTitle')}
          value={title}
          onChangeText={(value) => {
            setTitle(value);
            if (titleError) setTitleError(null);
          }}
          error={titleError}
        />

        <AuthorsField
          label={t('manual.authors')}
          hint={t('manual.authorsHint')}
          value={authors}
          onChangeText={setAuthors}
        />

        <TextField
          label={t('manual.pages')}
          value={pages}
          onChangeText={setPages}
          keyboardType="number-pad"
          inputMode="numeric"
          maxLength={5}
        />

        <Button title={t('common.save')} fullWidth onPress={save} />
      </View>
    </Sheet>
  );
}

// -----------------------------------------------------------------------------

function ReviewSheet({
  visible,
  onClose,
  initialRating,
  initialReview,
  onSave,
}: {
  visible: boolean;
  onClose: () => void;
  initialRating: number | null;
  initialReview: string | null;
  onSave: (rating: number | null, review: string | null) => void;
}) {
  const theme = useTheme();
  const { t } = useI18n();

  const [rating, setRating] = useState(initialRating);
  const [review, setReview] = useState(initialReview ?? '');

  return (
    <Sheet visible={visible} onClose={onClose} title={t('book.review')}>
      <View style={{ gap: theme.spacing.lg }}>
        <View style={{ gap: theme.spacing.sm }}>
          <Text variant="label" color="textMuted">
            {t('book.rating')}
          </Text>
          <Rating value={rating} onChange={setRating} />
        </View>

        <TextField
          label={t('book.review')}
          hint={t('book.reviewPrivate')}
          value={review}
          onChangeText={setReview}
          placeholder={t('book.reviewPlaceholder')}
          multiline
        />

        <Button
          title={t('common.save')}
          fullWidth
          onPress={() => {
            onSave(rating, review.trim() || null);
            onClose();
          }}
        />
      </View>
    </Sheet>
  );
}


const styles = StyleSheet.create({
  fill: { flex: 1 },
  hero: { flexDirection: 'row', alignItems: 'flex-start', paddingTop: 8 },
  heroText: { flex: 1, gap: 4 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  statusRow: { flexDirection: 'row', gap: 2, padding: 3 },
  facts: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 6 },
  fact: { flexDirection: 'row', alignItems: 'center', gap: 5, paddingHorizontal: 10, paddingVertical: 4, borderRadius: 999 },
  remove: { alignItems: 'center', paddingVertical: 14 },
  statusButton: { flex: 1, minWidth: 0, paddingVertical: 10, paddingHorizontal: 6, alignItems: 'center', justifyContent: 'center' },
  editCoverRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  editCoverAction: { flexDirection: 'row', alignItems: 'center', gap: 6 },
});
