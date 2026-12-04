import { Ionicons } from '@expo/vector-icons';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useState } from 'react';
import { Alert, Platform, Pressable, StyleSheet, View } from 'react-native';

import { BookCover } from '@/components/BookCover';
import { AuthorsField, BackHeader, Button, Screen, Text, TextField } from '@/components/ui';
import { useAuth } from '@/features/auth/AuthProvider';
import { useAddFlow } from '@/features/add/addFlow';
import { setPendingBook } from '@/features/add/pendingBook';
import { emptyCandidate, type BookCandidate } from '@/lib/books/metadata';
import { describeError } from '@/lib/errors';
import { parseAuthors } from '@/lib/format';
import { useI18n } from '@/lib/i18n';
import { pickAndUploadBookCover, uploadDroppedBookCover } from '@/lib/images';
import { scanCoverText } from '@/lib/ocr';
import { findWishlistMatch, useWishlist } from '@/lib/queries/wishlist';
import { useImageDropZone } from '@/lib/useImageDropZone';
import { useLayout, useTheme } from '@/theme';

/**
 * Manual entry.
 *
 * Not a fallback screen — for books published in Uzbekistan, and for many
 * Uzbek- and Russian-language editions, the online catalogues simply have no
 * record, so this is a routine path. It is kept as short as it can be: only the
 * title is required, and everything else can be filled in later from the book's
 * own detail screen.
 */
export default function ManualEntryScreen() {
  const theme = useTheme();
  const { isWide } = useLayout();
  const { t } = useI18n();
  const router = useRouter();
  // Set when this screen is shown inside the add-a-book dialog (wide web).
  const flow = useAddFlow();
  const params = useLocalSearchParams<{ title?: string }>();
  const { user } = useAuth();
  const { data: wishlist } = useWishlist();

  const [title, setTitle] = useState(flow?.params.title ?? params.title ?? '');
  const [authors, setAuthors] = useState('');
  const [pages, setPages] = useState('');
  const [titleError, setTitleError] = useState<string | null>(null);
  const [coverUrl, setCoverUrl] = useState<string | null>(null);
  const [coverUploading, setCoverUploading] = useState(false);
  const [coverError, setCoverError] = useState<string | null>(null);
  const [scanning, setScanning] = useState(false);
  const [scanMessage, setScanMessage] = useState<string | null>(null);

  async function pickCover() {
    if (!user || coverUploading) return;

    setCoverUploading(true);
    setCoverError(null);
    setScanMessage(null);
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
    setScanMessage(null);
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

  // Overwrites title/authors with whatever the current cover reads as — the
  // user pressed "scan" for this exact cover, so that result should win over
  // whatever was there before, not defer to it.
  async function scanCover() {
    if (!coverUrl || scanning) return;

    setScanning(true);
    setScanMessage(null);
    try {
      const result = await scanCoverText(coverUrl);
      const filledTitle = !!result?.title;
      const filledAuthors = (result?.authors.length ?? 0) > 0;

      if (filledTitle) setTitle(result!.title!);
      if (filledAuthors) setAuthors(result!.authors.join(', '));

      setScanMessage(filledTitle || filledAuthors ? t('manual.scanFilled') : t('manual.scanEmpty'));
    } catch (cause) {
      // Surfaces the Edge Function's own message (e.g. a Gemini quota/model
      // error) when there is one, rather than a generic failure notice that
      // looks identical whether the service is down or just misconfigured —
      // routed through describeError so a plain connectivity failure still
      // gets the app's normal friendly wording instead of the raw "Failed to
      // fetch"/"Network request failed" a browser or RN's fetch throws.
      // describeError's own fallback (no message at all on the thrown value)
      // is the generic error copy; manual.scanFailed says the same thing
      // more usefully here, since it also points at what to do next.
      const description = describeError(cause, t);
      setScanMessage(description === t('error.generic') ? t('manual.scanFailed') : description);
    } finally {
      setScanning(false);
    }
  }

  function proceed(candidate: BookCandidate) {
    setPendingBook(candidate);
    // replace, not push — same reasoning as scan.tsx's identical call: this
    // form shouldn't linger in the stack underneath configure.tsx, or a
    // successful save's own router.replace(`/book/${id}`) only swaps out
    // configure.tsx and leaves this form as what "back" lands on next.
    if (flow) flow.go('configure');
    else router.replace('/add/configure');
  }

  function next() {
    if (!title.trim()) {
      setTitleError(t('manual.titleRequired'));
      return;
    }

    const parsedPages = Number(pages);

    const candidate: BookCandidate = {
      ...emptyCandidate(),
      title: title.trim(),
      authors: parseAuthors(authors),
      page_count: Number.isFinite(parsedPages) && parsedPages > 0 ? parsedPages : null,
      cover_url: coverUrl,
    };

    // Even when the user skips or dismisses this, add/configure.tsx clears
    // the matching wishlist entry unconditionally once the book is actually
    // saved — this prompt is just an earlier, optional heads-up.
    const match = findWishlistMatch(wishlist, candidate.title, candidate.authors);
    if (!match) {
      proceed(candidate);
      return;
    }

    const message = t('wishlist.matchBody', { title: match.title });
    if (Platform.OS === 'web') {
      if (globalThis.confirm(message)) proceed(candidate);
      return;
    }
    Alert.alert(t('wishlist.matchTitle'), message, [
      { text: t('common.cancel'), style: 'cancel' },
      { text: t('wishlist.matchContinue'), onPress: () => proceed(candidate) },
    ]);
  }

  return (
    <View style={styles.fill}>
      {flow ? null : <BackHeader size="form" label={t('tabs.add')} />}
      <Screen size="form"
        scroll
        footer={<Button title={t('common.next')} fullWidth onPress={next} disabled={!title.trim()} />}
      >
        <View style={[styles.container, { gap: theme.spacing.lg, paddingTop: theme.spacing.md }]}>
        {/* In the dialog, its own header already says this. */}
        {flow ? null : <Text variant="display">{t('manual.title')}</Text>}

        {/* The drop target is this outer View, not the Pressable inside it —
            react-native-web's Pressable wires its own pointer/hover handling
            onto the same node, and that combination doesn't reliably deliver
            native HTML5 drag events. A plain View ref does. */}
        <View
          ref={coverDropRef}
          style={[
            // A dashed border that's always visible on web (not just while
            // actively dragging) is what makes this read as a drop target in
            // the first place — a hover-only highlight has nothing to hover
            // over until the user already knows dropping is possible here.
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
          style={({ pressed }) => [styles.coverRow, { opacity: pressed || coverUploading ? 0.7 : 1 }]}
        >
          <BookCover uri={coverUrl} title={title || t('manual.bookTitle')} width={80} radius={theme.radius.sm} />
          <View style={styles.coverAction}>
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

        {coverUrl ? (
          <View style={{ gap: 4 }}>
            <Button
              title={scanning ? t('manual.scanning') : t('manual.scanCover')}
              variant="secondary"
              size="sm"
              icon="text-outline"
              loading={scanning}
              onPress={scanCover}
            />
            {scanMessage ? (
              <Text variant="caption" color="textSubtle">
                {scanMessage}
              </Text>
            ) : null}
          </View>
        ) : null}

        <TextField
          label={t('manual.bookTitle')}
          value={title}
          onChangeText={(value) => {
            setTitle(value);
            if (titleError) setTitleError(null);
          }}
          error={titleError}
          autoFocus={!params.title}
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
        </View>
      </Screen>
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  container: { width: '100%', alignSelf: 'center' },
  coverRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  coverAction: { flexDirection: 'row', alignItems: 'center', gap: 6 },
});
