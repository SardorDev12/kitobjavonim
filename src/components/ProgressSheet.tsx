import { useState } from 'react';
import { View } from 'react-native';

import { Button, Sheet, Text, TextField } from '@/components/ui';
import { confirmDialog } from '@/features/dialog/dialog';
import { celebrateFinish } from '@/features/reading/celebration';
import { useI18n } from '@/lib/i18n';
import { useUpdateReadingProgress, useUpdateUserBook } from '@/lib/queries/library';
import { useTheme } from '@/theme';
import type { LibraryEntry } from '@/types/database';

/** The "update my page" sheet, shared by the Reading tab and the book page. */
export function ProgressSheet({ visible, onClose, entry }: { visible: boolean; onClose: () => void; entry: LibraryEntry | null }) {
  const theme = useTheme();
  const { t } = useI18n();
  const updateProgress = useUpdateReadingProgress();
  const updateUserBook = useUpdateUserBook();

  // Closes the sheet first so the confirmation is not hidden behind it, then asks:
  // finishing dates the book, so it is not done on a stray tap.
  function finish(book: LibraryEntry) {
    onClose();
    void confirmDialog({
      icon: 'checkmark-circle-outline',
      title: t('reading.finishBook'),
      message: t('reading.finishConfirm', { title: book.title }),
      confirmLabel: t('reading.finishConfirmYes'),
      cancelLabel: t('common.cancel'),
    }).then((ok) => {
      if (!ok) return;
      updateProgress.mutate(
        {
          userBookId: book.id,
          patch: { reading_status: 'finished', date_finished: book.date_finished ?? new Date().toISOString().slice(0, 10) },
        },
        { onSuccess: () => celebrateFinish({ id: book.id, title: book.title, authors: book.authors }) }
      );
    });
  }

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
          onFinish={entry.reading_status === 'finished' ? undefined : () => finish(entry)}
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
  onFinish,
  saving,
  theme,
  t,
}: {
  entry: LibraryEntry;
  onSave: (input: { totalPages: number | null; currentPage: number | null }) => void;
  /** Marks the book finished; absent when it already is. */
  onFinish?: () => void;
  saving: boolean;
  theme: ReturnType<typeof useTheme>;
  t: ReturnType<typeof useI18n>['t'];
}) {
  const knownTotal = entry.page_count;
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
        label={t('book.nowOnPage')}
        hint={enteredTotal > 0 ? t('book.currentPageHint', { total: enteredTotal }) : undefined}
        value={page}
        onChangeText={setPage}
        keyboardType="number-pad"
        inputMode="numeric"
        maxLength={enteredTotal > 0 ? String(enteredTotal).length : undefined}
      />

      <View style={{ gap: theme.spacing.sm }}>
        <Button title={t('common.save')} fullWidth loading={saving} disabled={!canSave} onPress={save} />
        {onFinish ? <Button title={t('reading.actionFinish')} variant="tint" icon="checkmark" fullWidth onPress={onFinish} /> : null}
      </View>
    </View>
  );
}

