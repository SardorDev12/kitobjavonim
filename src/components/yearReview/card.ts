import { formatMonthName } from '@/lib/format';
import type { useI18n } from '@/lib/i18n';
import type { PersonaKey, YearReview } from '@/lib/yearInReview';

type Translate = ReturnType<typeof useI18n>['t'];
type Locale = ReturnType<typeof useI18n>['locale'];

export const PERSONA_EMOJI: Record<PersonaKey, string> = { steady: '🔥', marathon: '🏔️', sprinter: '⚡', explorer: '🧭', bookworm: '📚' };

export type ShareCardData = {
  title: string;
  name: string;
  tiles: { value: string; label: string }[];
  chips: string[];
  brand: string;
  url: string;
};

/** 3951 → "3 951". */
const spaced = (n: number) => String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, ' ');

/**
 * What the shareable picture of the year says — one source for both ways of
 * drawing it (the React Native view captured on phones, the canvas on the web).
 */
export function buildShareCard(input: {
  review: YearReview;
  name: string;
  tr: Translate;
  locale: Locale;
  categoryLabel: (id: string) => string;
}): ShareCardData {
  const { review, tr, locale } = input;
  const hours = review.minutes >= 60 ? String(Math.round(review.minutes / 60)) : null;
  const chips: string[] = [];
  if (review.bestMonth) chips.push(`📅 ${formatMonthName(new Date(2000, review.bestMonth.month, 1), locale)}`);
  if (review.categories[0]) chips.push(`📖 ${input.categoryLabel(review.categories[0].id)}`);
  if (review.longestStreak > 1) chips.push(`🔥 ${review.longestStreak}`);
  return {
    title: tr('yir.summary.title', { year: review.year }),
    name: input.name,
    tiles: [
      { value: String(review.booksFinished), label: tr('yir.summary.books') },
      { value: spaced(review.pagesRead), label: tr('yir.summary.pages') },
      { value: hours ?? String(review.activeDays), label: hours ? tr('yir.summary.hours') : tr('yir.summary.days') },
      { value: PERSONA_EMOJI[review.persona], label: tr(`yir.persona.${review.persona}`) },
    ],
    chips,
    brand: 'Shelfiee',
    url: 'shelfiee.uz',
  };
}
