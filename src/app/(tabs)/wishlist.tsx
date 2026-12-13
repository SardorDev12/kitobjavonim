import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import Ionicons from '@/components/Ionicons';
import { BookCover } from '@/components/BookCover';
import { AuthorsField, Button, LoadingState, Screen, Sheet, Text, TextField, Toggle } from '@/components/ui';
import { useAuth } from '@/features/auth/AuthProvider';
import { confirmDialog } from '@/features/dialog/dialog';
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
  const insets = useSafeAreaInsets();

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

  // A page of the Library section: it sits inside the tabs, so the tab bar (phone)
  // or sidebar (wide web) stays, and it has no back arrow of its own.
  const topPadding = isWide ? theme.spacing.xl : insets.top + theme.spacing.md;

  if (isPending) {
    return (
      <Screen size="page">
        <View style={{ paddingTop: topPadding }}>
          <LoadingState />
        </View>
      </Screen>
    );
  }

  const all = items ?? [];
  const mine = all.filter((item) => item.user_id === user?.id);
  const family = all.filter((item) => item.user_id !== user?.id);

  const groups = (
    <View style={{ gap: theme.spacing.lg }}>
      {all.length === 0 ? <EmptyWishlist /> : null}
      {mine.length > 0 ? (
        <Group label={household && family.length > 0 ? t('wishlist.mine') : null}>
          {mine.map((item) => (
            <WishRow key={item.id} entry={item} onEdit={() => setEditing(item)} />
          ))}
        </Group>
      ) : null}
      {family.length > 0 ? (
        <Group label={t('wishlist.family')}>
          {family.map((item) => (
            <WishRow key={item.id} entry={item} onEdit={() => setEditing(item)} />
          ))}
        </Group>
      ) : null}
    </View>
  );

  // Same title block as the Library: the big title with the count under it.
  const heading = (
    <View style={{ gap: 2 }}>
      <Text variant="display">{t('wishlist.title')}</Text>
      <Text variant="caption" color="textMuted">
        {t('wishlist.countBooks', { count: all.length })}
      </Text>
    </View>
  );

  return (
    <View style={styles.fill}>
      <Screen size="page" scroll scrollTopKey="wishlist">
        <View style={{ gap: theme.spacing.lg, paddingTop: topPadding, paddingBottom: theme.spacing.lg }}>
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
      </Screen>

      <EditDialog entry={editing} onClose={() => setEditing(null)} />
    </View>
  );
}

/** A labelled group of rows in one card, like the Library list. */
function Group({ label, children }: { label: string | null; children: React.ReactNode }) {
  const theme = useTheme();
  const rows = (Array.isArray(children) ? children : [children]).filter(Boolean) as React.ReactNode[];
  return (
    <View style={{ gap: theme.spacing.sm }}>
      {label ? (
        <Text variant="micro" color="textSubtle" style={{ letterSpacing: 0.8, marginLeft: 6 }}>
          {label.toUpperCase()}
        </Text>
      ) : null}
      <View
        style={{
          borderWidth: 1,
          borderColor: theme.colors.border,
          backgroundColor: theme.layer.card,
          borderRadius: theme.radius.lg + 4,
          overflow: 'hidden',
        }}
      >
        {rows.map((row, index) => (
          <View key={index} style={index > 0 ? { borderTopWidth: 1, borderTopColor: theme.colors.border } : undefined}>
            {row}
          </View>
        ))}
      </View>
    </View>
  );
}

/** One wished-for book: a generated cover, title, author, who added it, and the "Sotib oldim" shortcut. */
function WishRow({ entry, onEdit }: { entry: WishlistEntry; onEdit: () => void }) {
  const theme = useTheme();
  const { t } = useI18n();
  const { user } = useAuth();
  const { isWide } = useLayout();

  const addedByOther = entry.user_id !== user?.id ? entry.added_by_name : null;

  const whoLine = addedByOther ? (
    <View style={styles.who}>
      <View style={[styles.initial, { backgroundColor: theme.colors.accent }]}>
        <Text style={{ fontSize: 9, fontWeight: '800', color: theme.colors.textInverted }}>{addedByOther.slice(0, 1).toUpperCase()}</Text>
      </View>
      <Text variant="caption" color="textSubtle" numberOfLines={1}>
        {t('household.addedBy', { name: addedByOther })}
      </Text>
    </View>
  ) : null;

  const buyButton = (
    <Pressable
      onPress={() => openAddBook(entry.title, { authors: entry.authors.join(', '), fromWishlist: true })}
      accessibilityRole="button"
      style={({ pressed }) => [
        styles.buy,
        { backgroundColor: theme.colors.primarySoft, borderRadius: theme.radius.pill },
        !isWide && { marginTop: 4 },
        pressed && { opacity: 0.7 },
      ]}
    >
      <Ionicons name="cart-outline" size={15} color={theme.colors.primaryOnSoft} />
      <Text variant="caption" style={{ color: theme.colors.primaryOnSoft, fontWeight: '700' }}>
        {t('wishlist.bought')}
      </Text>
    </Pressable>
  );

  return (
    <View style={[styles.row, { paddingHorizontal: theme.spacing.lg, paddingVertical: theme.spacing.md, gap: theme.spacing.md }]}>
      <Pressable onPress={onEdit} accessibilityRole="button" accessibilityLabel={entry.title}>
        <BookCover uri={entry.cover_url} title={entry.title} authors={entry.authors} width={44} radius={theme.radius.sm} />
      </Pressable>

      <View style={styles.rowBody}>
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

        {addedByOther && !isWide ? whoLine : null}
        {isWide ? null : buyButton}
      </View>

      {/* Wide screens: who added it and the buy action become their own columns, like the Library table. */}
      {isWide ? <View style={styles.whoColumn}>{addedByOther ? whoLine : null}</View> : null}
      {isWide ? buyButton : null}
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
    void confirmDialog({
      icon: 'trash-outline',
      tone: 'danger',
      message: t('wishlist.removeConfirm', { title: entry.title }),
      confirmLabel: t('common.delete'),
      cancelLabel: t('common.cancel'),
    }).then((ok) => {
      if (ok) void remove();
    });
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
  quick: { flexDirection: 'row', alignItems: 'flex-start', gap: 8 },
  plus: { width: 48, height: 48, alignItems: 'center', justifyContent: 'center' },
  row: { flexDirection: 'row', alignItems: 'center' },
  rowBody: { flex: 1, gap: 4, alignItems: 'flex-start' },
  who: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  initial: { width: 16, height: 16, borderRadius: 8, alignItems: 'center', justifyContent: 'center' },
  buy: { flexDirection: 'row', alignItems: 'center', gap: 6, height: 30, paddingHorizontal: 12 },
  whoColumn: { width: 190 },
  empty: { alignItems: 'center', paddingVertical: 48, paddingHorizontal: 24, gap: 8 },
});
