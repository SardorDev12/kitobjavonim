import type { ReactNode } from 'react';
import { Pressable, View } from 'react-native';

import { BookCover } from '@/components/BookCover';
import { Avatar, Text } from '@/components/ui';
import { Image } from 'expo-image';
import { formatMonthName, formatMonthShort } from '@/lib/format';
import type { useI18n } from '@/lib/i18n';
import type { YearBook, YearReview, PersonaKey } from '@/lib/yearInReview';

import { clamp, countTo, easeOut, grow, popIn, spaced } from './anim';
import { Frame } from './Frame';

type Translate = ReturnType<typeof useI18n>['t'];
type Locale = ReturnType<typeof useI18n>['locale'];

export type SlideCtx = {
  review: YearReview;
  /** Seconds since this slide appeared. */
  t: number;
  /** Layout scale: 1 at a 390 px wide story. */
  s: number;
  width: number;
  name: string;
  avatarUrl: string | null;
  locale: Locale;
  tr: Translate;
  categoryLabel: (id: string) => string;
  onShare: () => void;
  onRecord: () => void;
  onReplay: () => void;
  onClose: () => void;
};

export type SlideDef = {
  key: string;
  /** Seconds before it moves on by itself; null = stays until the reader acts. */
  duration: number | null;
  render: (ctx: SlideCtx) => ReactNode;
};

const WHITE = '#FFFFFF';
const INK = '#1B1A17';
const PERSONA_EMOJI: Record<PersonaKey, string> = { steady: '🔥', marathon: '🏔️', sprinter: '⚡', explorer: '🧭', bookworm: '📚' };

function Txt({
  children,
  size,
  s,
  color = WHITE,
  weight = '800',
  opacity = 1,
  shift = 0,
  spacing,
  align = 'center',
  lineHeight,
}: {
  children: ReactNode;
  size: number;
  s: number;
  color?: string;
  weight?: '500' | '600' | '700' | '800' | '900';
  opacity?: number;
  shift?: number;
  spacing?: number;
  align?: 'center' | 'left';
  lineHeight?: number;
}) {
  return (
    <Text
      style={{
        color,
        fontSize: size * s,
        lineHeight: (lineHeight ?? size * 1.12) * s,
        fontWeight: weight,
        textAlign: align,
        letterSpacing: spacing,
        opacity,
        transform: [{ translateY: shift * s }],
      }}
    >
      {children}
    </Text>
  );
}

const Kicker = ({ children, ctx, color = WHITE, delay = 0 }: { children: ReactNode; ctx: SlideCtx; color?: string; delay?: number }) => (
  <Txt s={ctx.s} size={14} weight="800" spacing={3} color={color} opacity={0.9 * grow(ctx.t, delay, 0.4)}>
    {children}
  </Txt>
);

function Stage({ ctx, bg, accent, accent2, children, justify = 'center' }: { ctx: SlideCtx; bg: string; accent: string; accent2: string; children: ReactNode; justify?: 'center' | 'flex-start' }) {
  return (
    <Frame bg={bg} accent={accent} accent2={accent2} t={ctx.t} scale={ctx.s}>
      <View style={{ flex: 1, alignItems: 'center', justifyContent: justify, paddingHorizontal: 28 * ctx.s, paddingTop: 70 * ctx.s, paddingBottom: 40 * ctx.s, gap: 14 * ctx.s }}>{children}</View>
    </Frame>
  );
}

function bigSize(text: string): number {
  return Math.min(150, 620 / Math.max(3, text.length));
}

function Pill({ ctx, children, delay, bg = 'rgba(255,255,255,0.22)', color = WHITE }: { ctx: SlideCtx; children: ReactNode; delay: number; bg?: string; color?: string }) {
  const a = popIn(ctx.t, delay);
  return (
    <View style={{ backgroundColor: bg, borderRadius: 99, paddingHorizontal: 16 * ctx.s, paddingVertical: 8 * ctx.s, transform: [{ scale: a }], opacity: clamp(a) }}>
      <Txt s={ctx.s} size={16} weight="700" color={color}>
        {children}
      </Txt>
    </View>
  );
}

function Covers({ list, ctx, width, delay = 0.5, gap = 8 }: { list: YearBook[]; ctx: SlideCtx; width: number; delay?: number; gap?: number }) {
  return (
    <View style={{ flexDirection: 'row', gap: gap * ctx.s, justifyContent: 'center' }}>
      {list.map((b, i) => {
        const a = popIn(ctx.t, delay + i * 0.09, 0.5);
        return (
          <View key={b.id + i} style={{ opacity: clamp(a), transform: [{ translateY: (1 - clamp(a)) * 40 * ctx.s }, { scale: 0.6 + 0.4 * clamp(a) }] }}>
            <BookCover uri={b.coverUrl} title={b.title} authors={b.authors} width={width * ctx.s} radius={6} />
          </View>
        );
      })}
    </View>
  );
}

// ---------------------------------------------------------------------------

const intro: SlideDef = {
  key: 'intro',
  duration: 4.5,
  render: (ctx) => {
    const { review, t, s } = ctx;
    const a = popIn(t, 0.2, 0.7);
    return (
      <Stage ctx={ctx} bg="#1F5C4A" accent="#5FB892" accent2="#E2C37C">
        <Kicker ctx={ctx}>{ctx.tr('yir.intro.kicker', { year: review.year })}</Kicker>
        <View style={{ transform: [{ scale: a }, { rotate: `${(1 - clamp(a)) * -20}deg` }], opacity: clamp(a), marginVertical: 10 * s }}>
          <View style={{ padding: 6 * s, borderRadius: 80 * s, backgroundColor: '#E2C37C' }}>
            <Avatar uri={ctx.avatarUrl} name={ctx.name} size={132 * s} />
          </View>
        </View>
        <Txt s={s} size={40} opacity={grow(t, 0.8)} shift={(1 - grow(t, 0.8)) * 24}>
          {ctx.tr('yir.intro.title', { name: ctx.name.split(' ')[0] })}
        </Txt>
        <Txt s={s} size={18} weight="600" opacity={0.9 * grow(t, 1.5)} lineHeight={24}>
          {ctx.tr('yir.intro.sub')}
        </Txt>
      </Stage>
    );
  },
};

const books: SlideDef = {
  key: 'books',
  duration: 6,
  render: (ctx) => {
    const { review, t, s } = ctx;
    const n = countTo(t, 0.3, 1.6, review.booksFinished);
    const text = String(n);
    return (
      <Stage ctx={ctx} bg="#FF6B35" accent="#FFD23F" accent2="#C2185B">
        <Kicker ctx={ctx}>{ctx.tr('yir.books.kicker')}</Kicker>
        <Txt s={s} size={bigSize(String(review.booksFinished))} weight="900" lineHeight={bigSize(String(review.booksFinished)) * 1.0}>
          {text}
        </Txt>
        <Txt s={s} size={26} weight="700" opacity={grow(t, 1.7)} lineHeight={30}>
          {ctx.tr('yir.books.unit')}
        </Txt>
        {review.previousBooks > 0 ? (
          <View style={{ alignItems: 'center', gap: 8 * s, marginTop: 6 * s }}>
            {review.booksChange != null && review.booksChange !== 0 ? (
              <Pill ctx={ctx} delay={2.3} bg="#FFD23F" color={INK}>
                {review.booksChange > 0 ? '▲ +' : '▼ '}
                {review.booksChange}%
              </Pill>
            ) : null}
            <Txt s={s} size={16} weight="600" opacity={0.9 * grow(t, 2.6)}>
              {ctx.tr('yir.books.prev', { count: review.previousBooks })}
            </Txt>
          </View>
        ) : null}
        <View style={{ marginTop: 18 * s }}>
          <Covers list={review.shelf.slice(-6)} ctx={ctx} width={46} delay={2.9} gap={6} />
        </View>
      </Stage>
    );
  },
};

const pages: SlideDef = {
  key: 'pages',
  duration: 6.5,
  render: (ctx) => {
    const { review, t, s } = ctx;
    const n = countTo(t, 0.3, 1.8, review.pagesRead);
    const sheets = 44;
    const filled = Math.floor(sheets * grow(t, 1.8, 2.0));
    return (
      <Stage ctx={ctx} bg="#7B2FF7" accent="#F9C74F" accent2="#00C2A8">
        <Kicker ctx={ctx}>{ctx.tr('yir.pages.kicker')}</Kicker>
        <Txt s={s} size={bigSize(spaced(review.pagesRead))} weight="900" lineHeight={bigSize(spaced(review.pagesRead))}>
          {spaced(n)}
        </Txt>
        <Txt s={s} size={26} weight="700" opacity={grow(t, 1.9)} lineHeight={30}>
          {ctx.tr('yir.pages.unit')}
        </Txt>
        <View style={{ marginTop: 14 * s, alignItems: 'center', justifyContent: 'flex-end', height: 120 * s }}>
          {Array.from({ length: sheets }, (_, i) =>
            i < filled ? (
              <View key={i} style={{ width: (150 - (i % 5) * 4) * s, height: 2.2 * s, backgroundColor: i % 2 ? '#F9C74F' : '#FFFFFF', marginTop: 0.8 * s, borderRadius: 1 }} />
            ) : null
          )}
        </View>
        {review.stackCm > 0 ? (
          <Txt s={s} size={17} weight="700" opacity={0.95 * grow(t, 3.4)} lineHeight={22}>
            {ctx.tr('yir.pages.stack', { cm: String(review.stackCm).replace('.', ',') })}
          </Txt>
        ) : null}
        <Txt s={s} size={15} weight="600" opacity={0.85 * grow(t, 4.0)}>
          {ctx.tr('yir.pages.perDay', { count: review.avgPagesPerDay })}
        </Txt>
      </Stage>
    );
  },
};

const time: SlideDef = {
  key: 'time',
  duration: 6,
  render: (ctx) => {
    const { review, t, s } = ctx;
    const hours = review.minutes >= 60;
    const value = hours ? review.minutes / 60 : review.minutes;
    const decimals = hours && value < 10;
    const target = decimals ? Math.round(value * 10) / 10 : Math.round(value);
    const current = target * easeOut((t - 0.3) / 1.6);
    const n = decimals ? current.toFixed(1).replace('.', ',') : String(Math.round(current));
    return (
      <Stage ctx={ctx} bg="#00A6A6" accent="#FFE66D" accent2="#2E86DE">
        <Kicker ctx={ctx}>{ctx.tr('yir.time.kicker')}</Kicker>
        <Txt s={s} size={bigSize(n)} weight="900" lineHeight={bigSize(n)}>
          {n}
        </Txt>
        <Txt s={s} size={26} weight="700" opacity={grow(t, 1.7)} lineHeight={30}>
          {hours ? ctx.tr('yir.time.hours') : ctx.tr('yir.time.minutes')}
        </Txt>
        {review.films > 0 ? (
          <Pill ctx={ctx} delay={2.4} bg="#FFE66D" color={INK}>
            🎬 {ctx.tr('yir.time.films', { count: review.films })}
          </Pill>
        ) : null}
        <Txt s={s} size={14} weight="600" opacity={0.8 * grow(t, 3.0)}>
          {ctx.tr('yir.time.note')}
        </Txt>
      </Stage>
    );
  },
};

const months: SlideDef = {
  key: 'months',
  duration: 7,
  render: (ctx) => {
    const { review, t, s, locale } = ctx;
    const useBooks = review.months.some((m) => m.books > 0);
    const values = review.months.map((m) => (useBooks ? m.books : m.pages));
    const max = Math.max(1, ...values);
    const barArea = 250 * s;
    const gap = 5 * s;
    const barW = (ctx.width - 56 * s - gap * 11) / 12;
    const best = review.bestMonth;
    return (
      <Stage ctx={ctx} bg="#E91E63" accent="#FFC107" accent2="#7C4DFF">
        <Kicker ctx={ctx}>{ctx.tr('yir.months.kicker')}</Kicker>
        <View style={{ flexDirection: 'row', alignItems: 'flex-end', height: barArea + 26 * s, gap, marginTop: 10 * s }}>
          {review.months.map((m, i) => {
            const h = Math.max(6 * s, (values[i] / max) * barArea * grow(t, 0.3 + i * 0.09, 0.7));
            const isBest = best?.month === m.month;
            return (
              <View key={i} style={{ alignItems: 'center', justifyContent: 'flex-end', width: barW }}>
                <View style={{ width: barW, height: values[i] > 0 ? h : 6 * s, borderRadius: 6 * s, backgroundColor: isBest ? '#FFE66D' : 'rgba(255,255,255,0.7)', opacity: values[i] > 0 ? 1 : 0.35 }} />
                <Text style={{ color: WHITE, fontSize: 9 * s, marginTop: 6 * s, fontWeight: isBest ? '800' : '600', opacity: isBest ? 1 : 0.8 }} numberOfLines={1}>
                  {formatMonthShort(new Date(2000, i, 1), locale).slice(0, 3)}
                </Text>
              </View>
            );
          })}
        </View>
        {best ? (
          <View style={{ alignItems: 'center', gap: 6 * s, marginTop: 10 * s, opacity: grow(t, 1.8), transform: [{ translateY: (1 - grow(t, 1.8)) * 20 * s }] }}>
            <Txt s={s} size={26} lineHeight={30}>
              {ctx.tr('yir.months.best', { month: formatMonthName(new Date(2000, best.month, 1), locale) })}
            </Txt>
            <Txt s={s} size={18} weight="700" opacity={0.92}>
              {best.books > 0 ? ctx.tr('yir.months.bestSub', { count: best.books }) : ctx.tr('yir.months.bestPages', { count: best.pages })}
            </Txt>
          </View>
        ) : null}
      </Stage>
    );
  },
};

const days: SlideDef = {
  key: 'days',
  duration: 7,
  render: (ctx) => {
    const { review, t, s } = ctx;
    const n = countTo(t, 0.3, 1.5, review.activeDays);
    const weeks = 53;
    const gap = 2 * s;
    const cell = Math.floor((ctx.width - 56 * s - gap * (weeks - 1)) / weeks);
    const offset = (new Date(review.year, 0, 1).getDay() + 6) % 7;
    const active = new Set(review.activeDates);
    const reveal = grow(t, 0.4, 2.4);
    const cols: ReactNode[] = [];
    for (let w = 0; w < weeks; w++) {
      const col: ReactNode[] = [];
      for (let d = 0; d < 7; d++) {
        const dayOfYear = w * 7 + d - offset;
        if (dayOfYear < 0 || dayOfYear > 365) {
          col.push(<View key={d} style={{ width: cell, height: cell }} />);
          continue;
        }
        const date = new Date(review.year, 0, 1 + dayOfYear);
        if (date.getFullYear() !== review.year) {
          col.push(<View key={d} style={{ width: cell, height: cell }} />);
          continue;
        }
        const key = `${review.year}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
        const on = active.has(key) && w / weeks < reveal;
        col.push(<View key={d} style={{ width: cell, height: cell, borderRadius: 2 * s, backgroundColor: on ? '#FFE66D' : 'rgba(255,255,255,0.2)' }} />);
      }
      cols.push(
        <View key={w} style={{ gap }}>
          {col}
        </View>
      );
    }
    return (
      <Stage ctx={ctx} bg="#FF8F00" accent="#FFE082" accent2="#D84315">
        <Kicker ctx={ctx}>{ctx.tr('yir.days.kicker')}</Kicker>
        <Txt s={s} size={bigSize(String(review.activeDays))} weight="900" lineHeight={bigSize(String(review.activeDays))}>
          {n}
        </Txt>
        <Txt s={s} size={26} weight="700" opacity={grow(t, 1.6)} lineHeight={30}>
          {ctx.tr('yir.days.active')}
        </Txt>
        <View style={{ flexDirection: 'row', gap, marginTop: 16 * s }}>{cols}</View>
        {review.longestStreak > 1 ? (
          <Pill ctx={ctx} delay={3.0} bg="rgba(0,0,0,0.25)">
            🔥 {ctx.tr('yir.days.streak', { count: review.longestStreak })}
          </Pill>
        ) : null}
      </Stage>
    );
  },
};

const genres: SlideDef = {
  key: 'genres',
  duration: 6.5,
  render: (ctx) => {
    const { review, t, s } = ctx;
    const medals = ['🥇', '🥈', '🥉'];
    const top = review.categories[0]?.percent ?? 1;
    return (
      <Stage ctx={ctx} bg="#2E86DE" accent="#00D2D3" accent2="#5F27CD">
        <Kicker ctx={ctx}>{ctx.tr('yir.genres.kicker')}</Kicker>
        <Txt s={s} size={32} opacity={grow(t, 0.2)} lineHeight={36}>
          {ctx.tr('yir.genres.title')}
        </Txt>
        <View style={{ width: '100%', gap: 22 * s, marginTop: 18 * s }}>
          {review.categories.map((c, i) => {
            const a = grow(t, 0.7 + i * 0.35, 0.9);
            return (
              <View key={c.id} style={{ gap: 8 * s, opacity: clamp(a * 2) }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 * s }}>
                  <Text style={{ fontSize: 26 * s }}>{medals[i]}</Text>
                  <Text style={{ flex: 1, color: WHITE, fontSize: 22 * s, fontWeight: '800' }} numberOfLines={1}>
                    {ctx.categoryLabel(c.id)}
                  </Text>
                  <Text style={{ color: WHITE, fontSize: 22 * s, fontWeight: '900' }}>{Math.round(c.percent * clamp(a))}%</Text>
                </View>
                <View style={{ height: 16 * s, borderRadius: 8 * s, backgroundColor: 'rgba(255,255,255,0.22)', overflow: 'hidden' }}>
                  <View style={{ height: '100%', width: `${Math.max(4, (c.percent / top) * 100 * a)}%`, borderRadius: 8 * s, backgroundColor: i === 0 ? '#FFE66D' : WHITE }} />
                </View>
              </View>
            );
          })}
        </View>
      </Stage>
    );
  },
};

const author: SlideDef = {
  key: 'author',
  duration: 6,
  render: (ctx) => {
    const { review, t, s } = ctx;
    const a = review.topAuthor!;
    return (
      <Stage ctx={ctx} bg="#E84855" accent="#FFC857" accent2="#3D348B">
        <Kicker ctx={ctx}>{ctx.tr('yir.author.kicker')}</Kicker>
        <Txt s={s} size={20} weight="700" opacity={0.92 * grow(t, 0.3)} lineHeight={26}>
          {ctx.tr('yir.author.title')}
        </Txt>
        <View style={{ marginVertical: 14 * s }}>
          <Covers list={a.list.slice(0, 3)} ctx={ctx} width={92} delay={0.7} gap={10} />
        </View>
        <Txt s={s} size={a.name.length > 18 ? 34 : 44} opacity={grow(t, 1.6)} shift={(1 - grow(t, 1.6)) * 24} lineHeight={a.name.length > 18 ? 38 : 48}>
          {a.name}
        </Txt>
        <Pill ctx={ctx} delay={2.2} bg="#FFC857" color={INK}>
          {ctx.tr('yir.author.count', { count: a.books })}
        </Pill>
      </Stage>
    );
  },
};

function BookTile({ ctx, label, book, pages, delay }: { ctx: SlideCtx; label: string; book: YearBook; pages: number; delay: number }) {
  const a = popIn(ctx.t, delay);
  return (
    <View style={{ flex: 1, alignItems: 'center', gap: 8 * ctx.s, opacity: clamp(a), transform: [{ translateY: (1 - clamp(a)) * 40 * ctx.s }] }}>
      <Txt s={ctx.s} size={15} weight="800" spacing={1}>
        {label.toUpperCase()}
      </Txt>
      <BookCover uri={book.coverUrl} title={book.title} authors={book.authors} width={118 * ctx.s} radius={8} />
      <Txt s={ctx.s} size={22} weight="900">
        {ctx.tr('yir.records.pages', { count: pages })}
      </Txt>
    </View>
  );
}

const records: SlideDef = {
  key: 'records',
  duration: 7,
  render: (ctx) => {
    const { review, t, s } = ctx;
    const both = review.longest && review.shortest && review.longest.id !== review.shortest.id;
    return (
      <Stage ctx={ctx} bg="#12B76A" accent="#A3E635" accent2="#0E7490">
        <Kicker ctx={ctx}>{ctx.tr('yir.records.kicker')}</Kicker>
        <View style={{ flexDirection: 'row', width: '100%', gap: 14 * s, marginTop: 10 * s }}>
          {both ? (
            <>
              <BookTile ctx={ctx} label={ctx.tr('yir.records.longest')} book={review.longest!} pages={review.longest!.pages} delay={0.4} />
              <BookTile ctx={ctx} label={ctx.tr('yir.records.shortest')} book={review.shortest!} pages={review.shortest!.pages} delay={0.9} />
            </>
          ) : review.longest ? (
            <BookTile ctx={ctx} label={ctx.tr('yir.records.longest')} book={review.longest} pages={review.longest.pages} delay={0.4} />
          ) : null}
        </View>
        {review.fastest ? (
          <View style={{ marginTop: 18 * s, opacity: grow(t, 2.0), transform: [{ translateY: (1 - grow(t, 2.0)) * 20 * s }] }}>
            <Txt s={s} size={19} weight="700" lineHeight={25}>
              ⚡ {ctx.tr('yir.records.fastest', { title: review.fastest.title, count: review.fastest.days })}
            </Txt>
          </View>
        ) : null}
      </Stage>
    );
  },
};

const best: SlideDef = {
  key: 'best',
  duration: 6,
  render: (ctx) => {
    const { review, t, s } = ctx;
    const b = review.bestRead!;
    const a = popIn(t, 0.5, 0.8);
    return (
      <Stage ctx={ctx} bg="#FFC93C" accent="#FF6B35" accent2="#FFFFFF">
        <Kicker ctx={ctx} color={INK}>
          {ctx.tr('yir.best.kicker')}
        </Kicker>
        <View style={{ marginVertical: 12 * s, transform: [{ scale: 0.7 + 0.3 * clamp(a) }, { rotate: `${(1 - clamp(a)) * 8}deg` }], opacity: clamp(a) }}>
          <BookCover uri={b.coverUrl} title={b.title} authors={b.authors} width={190 * s} radius={10} />
        </View>
        <Txt s={s} size={26} color={INK} opacity={grow(t, 1.3)} lineHeight={30}>
          {b.title}
        </Txt>
        <Text style={{ fontSize: 34 * s, letterSpacing: 4, color: '#C2185B', opacity: grow(t, 1.9) }}>{'★'.repeat(b.rating)}</Text>
        <Txt s={s} size={16} weight="700" color={INK} opacity={0.8 * grow(t, 2.4)}>
          {ctx.tr('yir.best.sub')}
        </Txt>
      </Stage>
    );
  },
};

const journey: SlideDef = {
  key: 'journey',
  duration: 6.5,
  render: (ctx) => {
    const { review, t, s } = ctx;
    const first = review.first!;
    const last = review.last!;
    const tile = (label: string, b: YearBook, delay: number) => {
      const a = popIn(t, delay);
      return (
        <View style={{ flex: 1, alignItems: 'center', gap: 10 * s, opacity: clamp(a), transform: [{ translateY: (1 - clamp(a)) * 36 * s }] }}>
          <Txt s={s} size={16} weight="800" lineHeight={20}>
            {label}
          </Txt>
          <BookCover uri={b.coverUrl} title={b.title} authors={b.authors} width={120 * s} radius={8} />
          <Txt s={s} size={17} weight="800" lineHeight={21}>
            {b.title}
          </Txt>
        </View>
      );
    };
    return (
      <Stage ctx={ctx} bg="#5E548E" accent="#9F86C0" accent2="#E0B1CB">
        <Kicker ctx={ctx}>{ctx.tr('yir.journey.kicker')}</Kicker>
        <View style={{ flexDirection: 'row', width: '100%', gap: 14 * s, marginTop: 14 * s }}>
          {tile(ctx.tr('yir.journey.first'), first, 0.4)}
          {tile(ctx.tr('yir.journey.last'), last, 1.1)}
        </View>
      </Stage>
    );
  },
};

function Confetti({ t, s }: { t: number; s: number }) {
  const colors = ['#FFE66D', '#FF6B35', '#5FB892', '#FFFFFF', '#8CC6FF', '#FF9E80'];
  return (
    <View pointerEvents="none" style={{ position: 'absolute', inset: 0 }}>
      {Array.from({ length: 40 }, (_, i) => {
        const r = (n: number) => {
          const x = Math.sin(i * 97.13 + n * 31.7) * 43758.5453;
          return x - Math.floor(x);
        };
        const tt = t - 0.2 - r(5) * 0.5;
        if (tt < 0 || tt > 3.4) return null;
        const y = -40 + (180 + r(2) * 340) * tt * s + 0.5 * 160 * tt * tt * s;
        const x = r(1) * 100;
        return (
          <View
            key={i}
            style={{
              position: 'absolute',
              left: `${x}%`,
              top: y,
              width: 9 * s,
              height: 14 * s,
              backgroundColor: colors[i % colors.length],
              opacity: clamp(1 - (tt - 2.6) / 0.8),
              transform: [{ translateX: Math.sin(tt * 4 + r(3) * 6) * 26 * s }, { rotate: `${r(4) * 360 + tt * 280}deg` }],
            }}
          />
        );
      })}
    </View>
  );
}

const persona: SlideDef = {
  key: 'persona',
  duration: 7,
  render: (ctx) => {
    const { review, t, s } = ctx;
    const a = popIn(t, 0.4, 0.9);
    const key = review.persona;
    return (
      <Stage ctx={ctx} bg="#0F3D2E" accent="#12B76A" accent2="#E2C37C">
        <Kicker ctx={ctx} color="#E2C37C">
          {ctx.tr('yir.persona.kicker')}
        </Kicker>
        <Text style={{ fontSize: 110 * s, lineHeight: 140 * s, textAlign: 'center', transform: [{ scale: a }, { rotate: `${(1 - clamp(a)) * -30}deg` }], opacity: clamp(a), marginVertical: 10 * s }}>{PERSONA_EMOJI[key]}</Text>
        <Txt s={s} size={42} color="#E2C37C" opacity={grow(t, 1.2)} shift={(1 - grow(t, 1.2)) * 24} lineHeight={46}>
          {ctx.tr(`yir.persona.${key}`)}
        </Txt>
        <Txt s={s} size={19} weight="600" opacity={0.95 * grow(t, 1.9)} lineHeight={26}>
          {ctx.tr(`yir.persona.${key}.desc`)}
        </Txt>
        <Confetti t={t} s={s} />
      </Stage>
    );
  },
};

function StatTile({ ctx, value, label, delay }: { ctx: SlideCtx; value: string; label: string; delay: number }) {
  const a = popIn(ctx.t, delay, 0.5);
  return (
    <View style={{ width: '48%', backgroundColor: 'rgba(255,255,255,0.16)', borderRadius: 20 * ctx.s, paddingVertical: 16 * ctx.s, alignItems: 'center', opacity: clamp(a), transform: [{ scale: 0.8 + 0.2 * clamp(a) }] }}>
      <Txt s={ctx.s} size={38} weight="900" lineHeight={42}>
        {value}
      </Txt>
      <Txt s={ctx.s} size={14} weight="700" opacity={0.9}>
        {label.toUpperCase()}
      </Txt>
    </View>
  );
}

const summary: SlideDef = {
  key: 'summary',
  duration: null,
  render: (ctx) => {
    const { review, t, s } = ctx;
    const hours = review.minutes >= 60 ? String(Math.round(review.minutes / 60)) : null;
    return (
      <Stage ctx={ctx} bg="#1F5C4A" accent="#5FB892" accent2="#E2C37C" justify="center">
        <Txt s={s} size={30} opacity={grow(t, 0.1)} lineHeight={34}>
          {ctx.tr('yir.summary.title', { year: review.year })}
        </Txt>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 * s, width: '100%', justifyContent: 'space-between', marginTop: 8 * s }}>
          <StatTile ctx={ctx} value={String(review.booksFinished)} label={ctx.tr('yir.summary.books')} delay={0.3} />
          <StatTile ctx={ctx} value={spaced(review.pagesRead)} label={ctx.tr('yir.summary.pages')} delay={0.45} />
          <StatTile ctx={ctx} value={hours ?? String(review.activeDays)} label={hours ? ctx.tr('yir.summary.hours') : ctx.tr('yir.summary.days')} delay={0.6} />
          <StatTile ctx={ctx} value={PERSONA_EMOJI[review.persona]} label={ctx.tr(`yir.persona.${review.persona}`)} delay={0.75} />
        </View>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 * s, marginTop: 14 * s, opacity: grow(t, 1.0) }}>
          <Image source={require('@/assets/images/icon.png')} style={{ width: 52 * s, height: 52 * s, borderRadius: 14 * s }} />
          <Txt s={s} size={26} lineHeight={30}>
            Shelfiee
          </Txt>
        </View>
        <View style={{ width: '100%', gap: 10 * s, marginTop: 10 * s, opacity: grow(t, 1.3) }}>
          <View style={{ flexDirection: 'row' }}>
            <ActionButton ctx={ctx} label={ctx.tr('yir.share')} primary onPress={ctx.onShare} />
          </View>
          <View style={{ flexDirection: 'row', gap: 10 * s }}>
            <ActionButton ctx={ctx} label={`🎬 ${ctx.tr('yir.record')}`} onPress={ctx.onRecord} />
            <ActionButton ctx={ctx} label={ctx.tr('yir.replay')} onPress={ctx.onReplay} />
          </View>
        </View>
        <ActionButton ctx={ctx} label={ctx.tr('yir.close')} quiet onPress={ctx.onClose} />
      </Stage>
    );
  },
};

function ActionButton({ ctx, label, onPress, primary, quiet }: { ctx: SlideCtx; label: string; onPress: () => void; primary?: boolean; quiet?: boolean }) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      style={({ pressed }) => [
        {
          flex: quiet ? undefined : 1,
          height: 50 * ctx.s,
          borderRadius: 25 * ctx.s,
          alignItems: 'center',
          justifyContent: 'center',
          paddingHorizontal: 22 * ctx.s,
          backgroundColor: primary ? '#E2C37C' : quiet ? 'transparent' : 'rgba(255,255,255,0.2)',
        },
        pressed && { opacity: 0.7 },
      ]}
    >
      <Txt s={ctx.s} size={17} weight="800" color={primary ? INK : WHITE}>
        {label}
      </Txt>
    </Pressable>
  );
}

/** The slides that have something to show for this year, in story order. */
export function buildSlides(review: YearReview): SlideDef[] {
  const list: SlideDef[] = [intro, books, pages];
  if (review.minutes > 0) list.push(time);
  if (review.bestMonth) list.push(months);
  if (review.activeDays > 0) list.push(days);
  if (review.categories.length > 0) list.push(genres);
  if (review.topAuthor) list.push(author);
  if (review.longest || review.fastest) list.push(records);
  if (review.bestRead) list.push(best);
  if (review.first && review.last) list.push(journey);
  list.push(persona, summary);
  return list;
}
