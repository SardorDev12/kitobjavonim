import { Ionicons } from '@expo/vector-icons';
import { useQuery } from '@tanstack/react-query';
import { useRouter } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { Alert, FlatList, Platform, Pressable, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { BookCover } from '@/components/BookCover';
import { Button, EmptyState, LoadingState, Text, TextField } from '@/components/ui';
import { useAddFlow } from '@/features/add/addFlow';
import { usePendingAddQuery } from '@/features/add/pendingAddQuery';
import { setPendingBook } from '@/features/add/pendingBook';
import { searchBooks, type BookCandidate } from '@/lib/books/metadata';
import { formatAuthors } from '@/lib/format';
import { useI18n } from '@/lib/i18n';
import { queryKeys } from '@/lib/queries/keys';
import { findWishlistMatch, useWishlist } from '@/lib/queries/wishlist';
import { useKeyboardHeight } from '@/lib/useKeyboardHeight';
import { useLayout, useTheme } from '@/theme';

export default function AddScreen() {
  const theme = useTheme();
  const { maxContentWidth } = useLayout();
  const { t } = useI18n();
  const router = useRouter();
  // Set when this screen is shown inside the add-a-book dialog (wide web).
  const flow = useAddFlow();
  const embedded = flow !== null;
  const insets = useSafeAreaInsets();
  // This screen doesn't use the shared Screen component (it owns a
  // FlatList, not a ScrollView), so it needs its own keyboard-height
  // padding — without it, the "Qo'shish" manual-entry button rendered as
  // the empty/footer state stays wherever the FlatList's un-shrunk (under
  // edge-to-edge) layout put it, which the keyboard then just draws over.
  const keyboardHeight = useKeyboardHeight();
  const [input, setInput] = useState('');
  const [query, setQuery] = useState('');

  // Carried over from Library's/Reading's "not found, add it" empty states —
  // this screen is mounted once, directly inside the tabs pager, and never
  // re-navigated to, so a prop/param can't deliver a later search on top of
  // an already-mounted screen the way it could under the old <Tabs>
  // navigator. usePendingAddQuery() fires once per setPendingAddQuery() call
  // instead, including one already pending when this screen first mounts.
  usePendingAddQuery((q) => setInput(q));

  // Debounced so typing a title does not fire a request per keystroke — the
  // providers are free but rate-limited, and this is the hottest screen.
  useEffect(() => {
    const timer = setTimeout(() => setQuery(input.trim()), 400);
    return () => clearTimeout(timer);
  }, [input]);

  const { data, isFetching } = useQuery({
    queryKey: queryKeys.search.books(query),
    enabled: query.length >= 2,
    staleTime: 1000 * 60 * 10,
    queryFn: ({ signal }) => searchBooks(query, signal),
  });

  const results = useMemo(() => data ?? [], [data]);

  const { data: wishlist } = useWishlist();

  function proceed(candidate: BookCandidate) {
    setPendingBook(candidate);
    if (flow) flow.go('configure');
    else router.push('/add/configure');
  }

  // Even when the user skips or dismisses this, add/configure.tsx clears the
  // matching wishlist entry unconditionally once the book is actually saved
  // — this prompt is just an earlier, optional heads-up.
  function choose(candidate: BookCandidate) {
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

  function enterManually() {
    setPendingBook(null);
    if (flow) flow.go('manual', { title: query || undefined });
    else router.push({ pathname: '/add/manual', params: query ? { title: query } : undefined });
  }

  return (
    <View style={[styles.fill, !embedded && styles.center, { backgroundColor: theme.colors.background, paddingTop: embedded ? 0 : insets.top }]}>
    <View style={[styles.fill, !embedded && { width: '100%', maxWidth: maxContentWidth }]}>
      <View style={[styles.header, { paddingHorizontal: embedded ? 20 : theme.spacing.lg, paddingTop: theme.spacing.md }]}>
        {/* In the dialog, its own header already says "Add a book". */}
        {embedded ? null : <Text variant="display">{t('add.title')}</Text>}
        {embedded ? null : (
          <Text variant="body" color="textMuted">
            {t('add.subtitle')}
          </Text>
        )}

        <TextField
          // In the sheet the keyboard opens straight away: searching is the whole point.
          autoFocus={embedded}
          placeholder={t('add.searchPlaceholder')}
          value={input}
          onChangeText={setInput}
          autoCapitalize="none"
          autoCorrect={false}
          returnKeyType="search"
          trailing={
            input ? (
              <Pressable onPress={() => setInput('')} hitSlop={8} accessibilityLabel={t('common.clear')}>
                <Ionicons name="close-circle" size={18} color={theme.colors.textSubtle} />
              </Pressable>
            ) : (
              <Ionicons name="search" size={18} color={theme.colors.textSubtle} />
            )
          }
        />
      </View>

      <FlatList
        data={results}
        keyExtractor={(item) => item.key}
        // The sheet can be dragged down to close while this is at the top.
        onScroll={embedded ? (event) => void (flow!.listAtTop.current = event.nativeEvent.contentOffset.y <= 1) : undefined}
        scrollEventThrottle={16}
        // "handled" still lets the *first* tap on a result get eaten as a
        // keyboard-dismiss instead of reaching the row's onPress — the
        // search box is virtually always focused with the keyboard up
        // right when someone taps a result here, unlike most other lists.
        // "always" skips that negotiation entirely so the very first tap
        // opens the book.
        keyboardShouldPersistTaps="always"
        contentContainerStyle={[
          results.length === 0 && styles.fill,
          {
            paddingTop: theme.spacing.md,
            // The empty state (icon/title/body/button) vertically centers
            // itself within this flexGrow:1 box (EmptyState's own
            // flex:1 + justifyContent:'center'), so this padding directly
            // sets how tall a box it's centering within. The extra 2xl on
            // top of keyboardHeight is deliberate breathing room for a
            // *populated* list's last row, not for centering math — added
            // there too, it shrinks the empty state's box by that much
            // more than the keyboard actually requires, biasing the icon
            // upward and leaving dead space above the keyboard that has
            // nothing to do with the keyboard itself. Only the real
            // keyboard height should count when there's nothing to list.
            paddingBottom: (results.length === 0 ? 0 : theme.spacing['2xl']) + keyboardHeight,
          },
        ]}
        renderItem={({ item }) => <CandidateRow candidate={item} onPress={() => choose(item)} />}
        ListFooterComponent={
          results.length > 0 ? (
            <View style={{ padding: theme.spacing.lg, alignItems: 'center' }}>
              <Button
                title={t('add.manual')}
                variant="ghost"
                onPress={enterManually}
                // alignItems: 'center' above has no effect on its own — Button
                // sets alignSelf: 'flex-start' internally, which wins over a
                // parent's alignItems for that child.
                style={{ alignSelf: 'center' }}
              />
            </View>
          ) : null
        }
        ListEmptyComponent={
          isFetching ? (
            <LoadingState label={t('add.searching')} />
          ) : query.length >= 2 ? (
            <EmptyState
              icon="search-outline"
              title={t('add.noResults', { query })}
              body={t('add.noResultsBody')}
              actionLabel={t('add.manual')}
              onAction={enterManually}
            />
          ) : embedded ? (
            // In the sheet the idle state is just this: the way to add a book you
            // can't find, as a button in the middle of the free space.
            <View style={styles.centerButton}>
              <Button title={t('add.manual')} size="lg" onPress={enterManually} style={{ alignSelf: 'center' }} />
            </View>
          ) : (
            <EmptyState
              icon="book-outline"
              title={t('add.title')}
              body={t('add.subtitle')}
              actionLabel={t('add.manual')}
              onAction={enterManually}
            />
          )
        }
      />
    </View>
    </View>
  );
}

function CandidateRow({ candidate, onPress }: { candidate: BookCandidate; onPress: () => void }) {
  const theme = useTheme();

  const meta = [candidate.publisher, candidate.publication_year?.toString()].filter(Boolean).join(' · ');

  return (
    <Pressable
      // Plain onPress, not onPressIn: onPressIn fired the instant a finger
      // touched down, which fixed one bug (the first tap on a result being
      // eaten by the keyboard-dismiss race) but caused a worse one — it also
      // fired at the *start* of a scroll drag, opening whatever row the
      // gesture happened to begin on instead of letting the list scroll.
      // keyboardShouldPersistTaps="always" above is what actually needs to
      // carry the keyboard-dismiss fix; onPress still won't fire unless the
      // touch ends where it started, so a scroll drag no longer opens a book.
      onPress={onPress}
      accessibilityRole="button"
      style={({ pressed }) => [
        styles.row,
        {
          paddingHorizontal: theme.spacing.lg,
          paddingVertical: theme.spacing.md,
          gap: theme.spacing.md,
          backgroundColor: pressed ? theme.colors.surfaceSunken : 'transparent',
        },
      ]}
    >
      <BookCover uri={candidate.cover_url} title={candidate.title} width={48} />

      <View style={styles.rowBody}>
        <Text variant="bodyStrong" numberOfLines={2}>
          {candidate.title}
        </Text>
        {candidate.authors.length > 0 ? (
          <Text variant="caption" color="textMuted" numberOfLines={1}>
            {formatAuthors(candidate.authors)}
          </Text>
        ) : null}
        {meta ? (
          <Text variant="caption" color="textSubtle" numberOfLines={1}>
            {meta}
          </Text>
        ) : null}
      </View>

      <Ionicons name="chevron-forward" size={18} color={theme.colors.textSubtle} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1, flexGrow: 1 },
  // Same web-container treatment as library.tsx/index.tsx/discover.tsx's
  // "center" style.
  center: { alignItems: 'center' },
  header: { gap: 12 },
  centerButton: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  row: { flexDirection: 'row', alignItems: 'center' },
  rowBody: { flex: 1, gap: 2 },
});
