import { StyleSheet, View } from 'react-native';

import { Card, Text } from '@/components/ui';
import { lastDays, splitMinutes } from '@/features/reading/readingMinutesCalc';
import { useMinutesLog } from '@/features/reading/readingMinutes';
import { formatWeekdayNarrow } from '@/lib/format';
import { useI18n } from '@/lib/i18n';
import { useTheme } from '@/theme';

const BAR_AREA = 90;

/** The last seven days of timed reading as bars, with the week's total. */
export function ReadingTimeCard() {
  const theme = useTheme();
  const { t, locale } = useI18n();
  const log = useMinutesLog();

  const days = lastDays(log, 7);
  const total = days.reduce((sum, day) => sum + day.minutes, 0);
  const peak = Math.max(30, ...days.map((day) => day.minutes));
  const { hours, minutes } = splitMinutes(total);

  return (
    <Card>
      <View style={styles.head}>
        <Text variant="bodyStrong">{t('reading.timer.week')}</Text>
        <Text variant="caption" color="textMuted">
          {hours > 0 ? t('reading.timer.hoursMinutes', { hours, minutes }) : t('reading.timer.minutesShort', { count: minutes })}
        </Text>
      </View>
      <View style={[styles.bars, { height: BAR_AREA + 22, marginTop: theme.spacing.md }]}>
        {days.map((day, index) => {
          const isToday = index === days.length - 1;
          const height = day.minutes > 0 ? Math.max(6, (day.minutes / peak) * BAR_AREA) : 4;
          return (
            <View key={index} style={styles.col}>
              <View
                style={{
                  width: '100%',
                  height,
                  borderTopLeftRadius: 5,
                  borderTopRightRadius: 5,
                  backgroundColor: day.minutes > 0 ? (isToday ? theme.colors.accent : theme.colors.primary) : theme.colors.surfaceSunken,
                }}
              />
              <Text variant="micro" color="textSubtle" style={{ marginTop: 6 }}>
                {formatWeekdayNarrow(day.date, locale)}
              </Text>
            </View>
          );
        })}
      </View>
    </Card>
  );
}

const styles = StyleSheet.create({
  head: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between' },
  bars: { flexDirection: 'row', alignItems: 'flex-end', gap: 8 },
  col: { flex: 1, alignItems: 'center', justifyContent: 'flex-end' },
});
