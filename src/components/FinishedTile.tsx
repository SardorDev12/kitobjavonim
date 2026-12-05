import Ionicons from '@/components/Ionicons';
import { Pressable, View } from 'react-native';

import { useI18n } from '@/lib/i18n';
import { useTheme } from '@/theme';
import type { LibraryEntry } from '@/types/database';

import { BookCover } from './BookCover';
import { Text } from './ui';

/** A finished book: its cover (with a small tick, unless `badge` is off) and title. */
export function FinishedTile({
  entry,
  width,
  onPress,
  badge = true,
}: {
  entry: LibraryEntry;
  width: number;
  onPress: () => void;
  badge?: boolean;
}) {
  const theme = useTheme();
  const { t } = useI18n();

  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={entry.title}
      style={({ pressed }) => [{ width }, pressed && { opacity: 0.6 }]}
    >
      <View>
        <BookCover uri={entry.cover_url} title={entry.title} width={width} radius={theme.radius.md} />
        {badge ? (
          <View
            accessibilityLabel={t('reading.statsFinishedBadge')}
            style={{
              position: 'absolute',
              top: 6,
              right: 6,
              width: 22,
              height: 22,
              borderRadius: 11,
              backgroundColor: theme.colors.success,
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <Ionicons name="checkmark" size={14} color={theme.colors.textInverted} />
          </View>
        ) : null}
      </View>
      <Text variant="caption" numberOfLines={2} style={{ marginTop: 6 }}>
        {entry.title}
      </Text>
    </Pressable>
  );
}
