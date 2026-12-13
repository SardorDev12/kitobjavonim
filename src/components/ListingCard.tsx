import Ionicons from '@/components/Ionicons';
import { memo, useCallback } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { formatAuthors, formatPrice } from '@/lib/format';
import { useI18n } from '@/lib/i18n';
import { useTheme } from '@/theme';
import type { Listing } from '@/types/database';

import { BookCover } from './BookCover';
import { Chip, Text } from './ui';
import type { PressableState } from '@/lib/hover';

/**
 * A tile in the Exchange grid.
 *
 * onPress takes the listing id rather than being pre-bound to one, and the
 * component is memoized — Discover's FlatList can render hundreds of these,
 * and a pre-bound `() => router.push(...)` recreated fresh per item on every
 * render of the list (typing in the search box, toggling a filter) would
 * give memo nothing stable to compare against, defeating it entirely.
 */
export const ListingCard = memo(function ListingCard({
  listing,
  width,
  locationLabel,
  onPress,
}: {
  listing: Listing;
  width: number;
  locationLabel?: string;
  onPress: (id: string) => void;
}) {
  const theme = useTheme();
  const { t, locale } = useI18n();

  const isSale = listing.availability_type === 'sale' || listing.availability_type === 'exchange_or_sale';
  const isExchange =
    listing.availability_type === 'exchange' || listing.availability_type === 'exchange_or_sale';

  const handlePress = useCallback(() => onPress(listing.id), [onPress, listing.id]);

  const coverWidth = Math.round(width * 0.62);
  const showPrice = isSale && listing.sale_price !== null;

  return (
    <Pressable
      onPress={handlePress}
      accessibilityRole="button"
      style={({ pressed, hovered }: PressableState) => [
        styles.card,
        {
          width,
          backgroundColor: theme.layer.card,
          borderColor: theme.colors.border,
          borderRadius: theme.radius.lg + 2,
          opacity: pressed ? 0.85 : hovered ? 0.94 : 1,
        },
      ]}
    >
      {/* The cover sits on a quiet stage so covers of different shapes line up; the swap badge marks exchange listings. */}
      <View style={[styles.stage, { backgroundColor: theme.colors.surfaceSunken, paddingVertical: theme.spacing.md }]}>
        <View style={{ borderRadius: theme.radius.sm, ...theme.shadow.card }}>
          <BookCover uri={listing.cover_url} title={listing.title} width={coverWidth} radius={theme.radius.sm} />
        </View>
        {isExchange ? (
          <View style={styles.badge}>
            <Chip readOnly tone="primary" icon="swap-horizontal" label={t('discover.type.exchange')} />
          </View>
        ) : null}
      </View>

      <View style={[styles.body, { padding: theme.spacing.md }]}>
        <Text variant="label" numberOfLines={2} style={{ fontWeight: '700' }}>
          {listing.title}
        </Text>

        {listing.authors.length > 0 ? (
          <Text variant="caption" color="textMuted" numberOfLines={1}>
            {formatAuthors(listing.authors)}
          </Text>
        ) : null}

        {/* Price is the headline, on its own line; the condition sits under it. */}
        <View style={styles.priceBlock}>
          {showPrice ? (
            <Text numberOfLines={1} style={{ fontSize: 17, lineHeight: 22, fontWeight: '800', letterSpacing: -0.2, color: theme.colors.primary }}>
              {formatPrice(listing.sale_price, locale, listing.sale_currency)}
            </Text>
          ) : null}
          {listing.condition ? <Chip readOnly label={t(`condition.${listing.condition}`)} /> : null}
          {showPrice && listing.price_negotiable ? (
            <Text variant="caption" color="textSubtle" numberOfLines={1}>
              {t('book.negotiable')}
            </Text>
          ) : null}
        </View>

        {locationLabel ? (
          <View style={styles.location}>
            <Ionicons name="location-outline" size={12} color={theme.colors.textSubtle} />
            <Text variant="caption" color="textSubtle" numberOfLines={1} style={styles.locationText}>
              {locationLabel}
            </Text>
          </View>
        ) : null}
      </View>
    </Pressable>
  );
});

const styles = StyleSheet.create({
  card: { borderWidth: 1, overflow: 'hidden' },
  stage: { alignItems: 'center', justifyContent: 'center' },
  badge: { position: 'absolute', left: 8, top: 8 },
  body: { gap: 3 },
  priceBlock: { alignItems: 'flex-start', gap: 4, marginTop: 4 },
  location: { flexDirection: 'row', alignItems: 'center', gap: 3, marginTop: 2 },
  locationText: { flex: 1 },
});
