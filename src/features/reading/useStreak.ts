import { useMemo } from 'react';

import { useMinutesLog } from '@/features/reading/readingMinutes';
import { computeStreak, type Streak } from '@/lib/readingStats';
import { useReadingActivity } from '@/lib/queries/readingActivity';

/**
 * The reading streak, in days. A day counts when the reader read with the timer
 * or updated their progress, whichever happened. One place for every screen that
 * shows it (Reading tab, timer, Stats), so they always agree.
 */
export function useStreak(): Streak {
  const log = useMinutesLog();
  const { data: activityDates } = useReadingActivity();

  return useMemo(() => {
    const timerDays = Object.entries(log)
      .filter(([, minutes]) => minutes > 0)
      .map(([day]) => day);
    return computeStreak([...timerDays, ...(activityDates ?? [])]);
  }, [log, activityDates]);
}
