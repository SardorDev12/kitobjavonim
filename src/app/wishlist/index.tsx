import { useState } from 'react';
import { Alert, Platform, Pressable, StyleSheet, View } from 'react-native';

import Ionicons from '@/components/Ionicons';
import { BookCover } from '@/components/BookCover';
import { AuthorsField, BackHeader, Button, LoadingState, Screen, Sheet, Text, TextField, Toggle } from '@/components/ui';
import { useAuth } from '@/features/auth/AuthProvider';
import { openAddBook } from '@/features/add/addFlow';
import { describeError } from '@/lib/errors';
import { formatAuthors, parseAuthors } from '@/lib/format';
import { useI18n } from '@/lib/i18n';
import { useHousehold } from '@/lib/queries/household';
import { useAddWishlistItem, useDeleteWishlistItem, useUpdateWishlistItem, useWishlist } from '@/lib/queries/wishlist';
import { useLayout, useTheme } from '@/theme';
import type { WishlistEntry } from '@/types/database';

/**
 * Books wanted but not yet owned — separate from the library, which is
 * copies actually on a shelf. See 0019_wishlist.sql for why.
 *
 * Adding is a one-line field on the page itself (just a title; the author can be
 * filled in later), "Sotib oldim" on a card hands the book to the add-a-book
 * form, and editing happens in a popup — there are no separate add/edit pages.
 */
export default function WishlistScreen() {
  const theme = useTheme();
  const { t } = useI18n();
  const { isWide } = useLayout();
  const { user } = useAuth();

  const { data: items, isPending } = useWishlist();
  const { data: household } = useHousehold();
  const addItem = useAddWishlistItem();

  const [title, setTitle] = useState('');
  const [authors, setAuthors] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [editing, setEditing] = useState<WishlistEntry | null>(null);

  async function add() {
    if (!title.trim() || addItem.isPending) return;
    setError(null);
    try {
      await addItem.mutateAsync({
        title: title.trim(),
        authors: parseAuthors(authors),
        householdId: household ? household.household.id : null,
      });
      setTitle('');
      setAuthors('');
    } catch (cause) {
      setError(describeError(cause, t));
    }
  }

  if (isPending) {
    return (
      <View style={styles.fill}>
        <BackHeader size="page" />
        <Screen size="page">
          <LoadingState />
        </Screen>
      </View>
    );
  }

  const all = items ?? [];
  const mine = all.filter((item) => item.user_id === user?.id);
  const family = all.filter((item) => item.user_id !== user?.id);

  const groups = (
    <View style={{ gap: theme.spacing.lg }}>
      {all.length === 0 ? <EmptyWishlist /> : null}
      {mine.length > 0 ? (
        <Group label={household && family.length > 0 ? t('wishlist.mine') : null} isWide={isWide}>
          {mine.map((item) => (
            <WishCard key={item.id} entry={item} onEdit={() => setEditing(item)} />
          ))}
        </Group>
      ) : null}
      {family.length > 0 ? (
        <Group label={t('wishlist.family')} isWide={isWide}>
          {family.map((item) => (
            <WishCard key={item.id} entry={item} onEdit={() => setEditing(item)} />
          ))}
        </Group>
      ) : null}
    </View>
  );

  const heading = (
    <View style={{ gap: theme.spacing.xs }}>
      <Text variant="display">{t('wishlist.title')}</Text>
      {all.length > 0 && !isWide ? (
        <View style={[styles.count, { backgroundColor: theme.colors.primarySoft, borderRadius: theme.radius.pill }]}>
          <Text variant="micro" style={{ color: theme.colors.primaryOnSoft, fontWeight: '700' }}>
            {t('wishlist.countBooks', { count: all.length })}
          </Text>
        </View>
      ) : null}
    </View>
  );

  return (
    <View style={styles.fill}>
      <BackHeader size={isWide ? 'browse' : 'page'} />
      <Screen size={isWide ? 'browse' : 'page'} scroll>
        {isWide ? (
          <View style={styles.wide}>
            <View style={styles.side}>
              <View
                style={[
                  styles.sideCard,
                  { backgroundColor: theme.colors.primarySoft, borderColor: theme.colors.border, borderRadius: theme.radius.xl, padding: theme.spacing.lg, gap: theme.spacing.md },
                ]}
              >
                <View style={[styles.heart, { backgroundColor: theme.colors.surfaceRaised, borderColor: theme.colors.border }]}>
                  <Ionicons name="heart" size={22} color={theme.colors.danger} />
                </View>
                <View>
                  <Text style={{ fontSize: 44, lineHeight: 48, fontWeight: '800', letterSpacing: -1, color: theme.colors.primary }}>{all.length}</Text>
                  <Text variant="caption" color="textMuted">
                    {t('wishlist.countLabel')}
                  </Text>
                </View>
                <TextField label={t('wishlist.newWish')} value={title} onChangeText={setTitle} returnKeyType="done" onSubmitEditing={() => void add()} />
                <AuthorsField label={t('wishlist.authorOptional')} value={authors} onChangeText={setAuthors} />
                {error ? (
                  <Text variant="caption" color="danger">
                    {error}
                  </Text>
                ) : null}
                <Button title={t('wishlist.addCta')} block loading={addItem.isPending} disabled={!title.trim()} onPress={() => void add()} />
              </View>
            </View>
            <View style={styles.main}>
              {heading}
              {groups}
            </View>
          </View>
        ) : (
          <View style={{ gap: theme.spacing.lg, paddingBottom: theme.spacing.lg }}>
            {heading}
            <View style={styles.quick}>
              <TextField
                containerStyle={{ flex: 1 }}
                placeholder={t('wishlist.quickPlaceholder')}
                value={title}
                onChangeText={setTitle}
                returnKeyType="done"
                onSubmitEditing={() => void add()}
              />
              <Pressable
                onPress={() => void add()}
                disabled={!title.trim() || addItem.isPending}
                accessibilityRole="button"
                accessibilityLabel={t('wishlist.addCta')}
                style={({ pressed }) => [
                  styles.plus,
                  { backgroundColor: theme.colors.primary, borderRadius: theme.radius.lg },
                  (!title.trim() || addItem.isPending) && { opacity: 0.5 },
                  pressed && { opacity: 0.8 },
                ]}
              >
                <Ionicons name="add" size={24} color={theme.colors.textInverted} />
              </Pressable>
            </View>
            {error ? (
              <Text variant="caption" color="danger">
                {error}
              </Text>
            ) : null}
            {groups}
          </View>
        )}
      </Screen>

      <EditDialog entry={editing} onClose={() => setEditing(null)} />
    </View>
  );
}

/** A labelled group of cards: one column on phones, two on wide windows. */
function Group({ label, isWide, children }: { label: string | null; isWide: boolean; children: React.ReactNode }) {
  const theme = useTheme();
  return (
    <View style={{ gap: theme.spacing.sm }}>
      {label ? (
        <Text variant="micro" color="textSubtle" style={{ letterSpacing: 0.8, marginLeft: 4 }}>
          {label.toUpperCase()}
        </Text>
      ) : null}
      <View style={[styles.cards, isWide && styles.cardsWide, { gap: theme.spacing.md }]}>{children}</View>
    </View>
  );
}

/** One wished-for book: a generated cover, title, author, and the "Sotib oldim" shortcut. */
function WishCard({ entry, onEdit }: { entry: WishlistEntry; onEdit: () => void }) {
  const theme = useTheme();
  const { t } = useI18n();
  const { user } = useAuth();
  const { isWide } = useLayout();

  const addedByOther = entry.user_id !== user?.id ? entry.added_by_name : null;

  return (
    <View
      style={[
        styles.card,
        isWide && styles.cardWide,
        { backgroundColor: theme.colors.surfaceRaised, borderColor: theme.colors.border, borderRadius: theme.radius.lg, padding: theme.spacing.md, gap: theme.spacing.md },
      ]}
    >
      <Pressable onPress={onEdit} accessibilityRole="button" accessibilityLabel={entry.title}>
        <BookCover uri={entry.cover_url} title={entry.title} authors={entry.authors} width={52} radius={theme.radius.sm} />
      </Pressable>

      <View style={styles.cardBody}>
        <Pressable onPress={onEdit} accessibilityRole="button" style={({ pressed }) => [{ gap: 2 }, pressed && { opacity: 0.6 }]}>
          <Text variant="bodyStrong" numberOfLines={2}>
            {entry.title}
          </Text>
          {entry.authors.length > 0 ? (
            <Text variant="caption" color="textMuted" numberOfLines={1}>
              {formatAuthors(entry.authors)}
            </Text>
          ) : null}
        </Pressable>

        {addedByOther ? (
          <View style={styles.who}>
            <View style={[styles.initial, { backgroundColor: theme.colors.accent }]}>
              <Text style={{ fontSize: 9, fontWeight: '800', color: theme.colors.textInverted }}>{addedByOther.slice(0, 1).toUpperCase()}</Text>
            </View>
            <Text variant="caption" color="textSubtle" numberOfLines={1}>
              {t('household.addedBy', { name: addedByOther })}
            </Text>
          </View>
        ) : null}

        <Pressable
          onPress={() => openAddBook(entry.title, { authors: entry.authors.join(', '), fromWishlist: true })}
          accessibilityRole="button"
          style={({ pressed }) => [
            styles.buy,
            { backgroundColor: theme.colors.primarySoft, borderRadius: theme.radius.md },
            pressed && { opacity: 0.7 },
          ]}
        >
          <Ionicons name="cart-outline" size={15} color={theme.colors.primaryOnSoft} />
          <Text variant="caption" style={{ color: theme.colors.primaryOnSoft, fontWeight: '700' }}>
            {t('wishlist.bought')}
          </Text>
        </Pressable>
      </View>
    </View>
  );
}

function EmptyWishlist() {
  const theme = useTheme();
  const { t } = useI18n();
  const card = { width: 70, height: 105, position: 'absolute' as const, borderRadius: theme.radius.sm };

  return (
    <View style={styles.empty}>
      <View style={{ width: 150, height: 130, marginBottom: theme.spacing.sm }}>
        <View style={[card, { left: 4, top: 18, backgroundColor: '#4A4F57', transform: [{ rotate: '-9deg' }] }]} />
        <View style={[card, { right: 4, top: 18, backgroundColor: '#7A2635', transform: [{ rotate: '9deg' }] }]} />
        <View style={[card, { left: 40, top: 0, backgroundColor: '#1F5C4A' }]} />
        <View style={{ position: 'absolute', right: -2, top: -8 }}>
          <Ionicons name="heart" size={30} color={theme.colors.danger} />
        </View>
      </View>
      <Text variant="heading" style={{ textAlign: 'center' }}>
        {t('wishlist.empty')}
      </Text>
      <Text variant="body" color="textMuted" style={{ textAlign: 'center' }}>
        {t('wishlist.emptyBody')}
      </Text>
    </View>
  );
}

/** Edit a wish — name, author, family sharing, remove — in a centred popup. */
function EditDialog({ entry, onClose }: { entry: WishlistEntry | null; onClose: () => void }) {
  return (
    <Sheet visible={entry !== null} onClose={onClose}>
      {entry ? <EditForm key={entry.id} entry={entry} onClose={onClose} /> : null}
    </Sheet>
  );
}

function EditForm({ entry, onClose }: { entry: WishlistEntry; onClose: () => void }) {
  const theme = useTheme();
  const { t } = useI18n();
  const { data: household } = useHousehold();
  const updateItem = useUpdateWishlistItem();
  const deleteItem = useDeleteWishlistItem();

  const [title, setTitle] = useState(entry.title);
  const [authors, setAuthors] = useState(entry.authors.join(', '));
  const [shareItem, setShareItem] = useState(Boolean(entry.household_id));
  const [titleError, setTitleError] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function save() {
    if (!title.trim()) {
      setTitleError(t('manual.titleRequired'));
      return;
    }
    setError(null);
    try {
      await updateItem.mutateAsync({
        id: entry.id,
        title: title.trim(),
        authors: parseAuthors(authors),
        householdId: household && shareItem ? household.household.id : null,
      });
      onClose();
    } catch (cause) {
      setError(describeError(cause, t));
    }
  }

  async function remove() {
    setError(null);
    try {
      await deleteItem.mutateAsync(entry.id);
      onClose();
    } catch (cause) {
      setError(describeError(cause, t));
    }
  }

  function confirmRemove() {
    const message = t('wishlist.removeConfirm', { title: entry.title });
    if (Platform.OS === 'web') {
      if (globalThis.confirm(message)) void remove();
      return;
    }
    Alert.alert('', message, [
      { text: t('common.cancel'), style: 'cancel' },
      { text: t('common.delete'), style: 'destructive', onPress: () => void remove() },
    ]);
  }

  return (
    <View style={{ gap: theme.spacing.md }}>
      <Text variant="heading">{t('wishlist.editTitle')}</Text>
      <TextField
        label={t('manual.bookTitle')}
        value={title}
        onChangeText={(value) => {
          setTitle(value);
          if (titleError) setTitleError(null);
        }}
        error={titleError}
      />
      <AuthorsField label={t('manual.authors')} hint={t('manual.authorsHint')} value={authors} onChangeText={setAuthors} />
      {household ? <Toggle label={t('household.share')} hint={household.household.name} value={shareItem} onChange={setShareItem} /> : null}
      {error ? (
        <Text variant="caption" color="danger">
          {error}
        </Text>
      ) : null}
      <Button title={t('common.save')} block loading={updateItem.isPending} onPress={() => void save()} />
      <Button title={t('wishlist.remove')} variant="danger" block loading={deleteItem.isPending} onPress={confirmRemove} />
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  count: { alignSelf: 'flex-start', paddingHorizontal: 10, paddingVertical: 3 },
  quick: { flexDirection: 'row', alignItems: 'flex-start', gap: 8 },
  plus: { width: 48, height: 48, alignItems: 'center', justifyContent: 'center' },
  wide: { flexDirection: 'row', alignItems: 'flex-start', gap: 28, paddingTop: 16 },
  side: { width: 300 },
  sideCard: { borderWidth: 1 },
  heart: { width: 46, height: 46, borderRadius: 23, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  main: { flex: 1, gap: 20 },
  cards: { flexDirection: 'column' },
  cardsWide: { flexDirection: 'row', flexWrap: 'wrap' },
  card: { flexDirection: 'row', alignItems: 'center', borderWidth: 1 },
  cardWide: { width: '48.5%' },
  cardBody: { flex: 1, gap: 4, alignItems: 'flex-start' },
  who: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  initial: { width: 16, height: 16, borderRadius: 8, alignItems: 'center', justifyContent: 'center' },
  buy: { flexDirection: 'row', alignItems: 'center', gap: 6, height: 30, paddingHorizontal: 12, marginTop: 4 },
  empty: { alignItems: 'center', paddingVertical: 48, paddingHorizontal: 24, gap: 8 },
});
