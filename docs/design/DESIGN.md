# Shelfiee — design guide

The current design of the app, for anyone (human or Claude session) picking up the work.
Source of truth for colors is `src/theme/tokens.ts`; this file explains the intent and
points at screenshots and mockups. Screenshots are from the browser harness (react-native-web),
not a real phone, and some predate later tweaks — when a screenshot and the code disagree, the code wins.

## Look and feel

- **Brand:** "Forest & Gilt". Deep forest green primary (`#1F5C4A` light, `#5FB892` dark), gilt/gold accent used sparingly
  (stars, highlights, streak), a pure white page in light mode (`#FFFFFF`; fields, bars and tiles are neutral greys `#F2F2F2` / `#F6F6F6`, borders `#E7E7E7`), and in dark mode neutral greys in Chrome's dark steps: the page is `#202124`, the sidebar, tab bar and cards one step above it (`#292A2D`), tiles, selected segments and floating sheets one more (`#35363A`), and fields and tracks `#303134`. Use `theme.layer` (`card`, `floating`, `control`, `field`, `bar`) to pick the surface for a kind of element instead of `colors.surface`: in dark, bars (sidebar, tab bar), cards and round controls sit on `surfaceRaised`, and fields, floating sheets/dialogs, tiles and selected segments on `surfaceRaised2`. Mint `primary` is the only saturated green.
- **Tokens only:** never hard-code a color in a screen. Use `useTheme().colors` (`primary`, `primarySoft`, `primaryOnSoft`,
  `accent`, `accentSoft`, `surfaceRaised`, `border`, `borderStrong`, `text`, `textMuted`, `danger`...). `palette.test.ts`
  enforces WCAG contrast; keep it passing.
- **Light / dark / system** is the only theme choice. `background` and `surface` are intentionally equal.
- **Language:** Uzbek first (`uz`), with `en` and `ru`. Every user-facing string goes through `t('key')`; add the key to all three
  locale files (`src/lib/i18n/locales/`). Uzbek uses the typographic apostrophes (`o‘`, `g‘`).
- **Shapes:** round pills (radius 99) for chips and status, 16–20px radius cards with a 1px `border`, round header buttons
  (`HeaderIconButton`), full-width primary `Button`. Generous spacing; numbers use tabular figures.
- **Icons:** Ionicons from a *trimmed* font. After adding a new icon name run `python3.13 scripts/build-icon-font.py`.
- **Desktop:** content lives in a centred column (about 440–460px for focused flows such as the timer's finished screen,
  wider for lists). Never stretch a form across a wide window. Escape closes full-screen flows on web.
- **Tone:** short, warm, encouraging Uzbek copy ("Qoyil.", "Asrni qaritgan kun").

## Screens and where they live

| Screen | File | Notes |
|---|---|---|
| Reading tab | `src/app/(tabs)/index.tsx` | "Oʻqilmoqda N" tab row with the streak pill; swipeable big covers with title, progress and two pill buttons ("Mutolaa" opens the 30-minute timer, "Yangilash" opens the progress sheet, which also has "Yakunlash"); soft Kunlik maqsad card (ring, strip changes the goal); soft yearly goal card (strip opens `/reading/yearly-goal`); finished shelf with ticks; friends. |
| Yearly goal | `src/app/reading/yearly-goal.tsx` | one slot per book of this year's goal: finished covers with a tick, next slot outlined, the rest dashed. The number is kept on the device (`features/reading/yearlyGoal.ts`) |
| Focus timer (ready / running / paused) | `src/app/reading/timer.tsx` | ring made of ticks (`ProgressRing`); close X top-left, one big Pauza/Davom/Boshlash button with a tonal Tugatish beside it; paused = gold ticks + badge |
| Finished session | `src/app/reading/timer.tsx` (`DoneView`) | goal ring, 3 stat tiles, page stepper + chips, centred column — mockup in `mockups/timer-done.html` |
| Wishlist (Istaklar roʻyxati) | `src/app/(tabs)/wishlist.tsx` | a page of the Library section: a hidden pager page / hidden web tab, so the tab bar or sidebar stays; Library highlighted; Library-style header, grouped rows (wide: who-added column); Android back returns to the Library |
| Reading stats | `src/app/reading/stats.tsx` | Year share card on top; period tabs (Hafta / Oy / Yil / Hammasi) pinned while scrolling; green hero with pages, change vs the previous period and a bar chart with the value above each bar; Izchillik card (streak numbers + this month as a calendar shaded by goal); paged list of books read in the period (10 a page); library donut, categories, records |
| Year in Shelfiee (story) | `src/app/reading/year.tsx`, `src/components/yearReview/` | vibrant story slides, music, summary card picture to share |
| Kitobxonlar (readers) | `src/app/readers/` | friends, presence, co-reading invites |
| Book page | `src/app/book/[id].tsx` | round header buttons, one-row statuses, time read line |

## Screenshots (`docs/design/screens/`, harness renders)

- `timer_run.png` — running timer · `goal_after.png` — daily goal after editing · `read_phone.png` — Reading tab on a phone
- `rd_friends.png` — Kitobxonlar · `st_desk.png`, `s_week.png` — Stats on desktop · `t_desk.png` — timer on desktop
- `bk_dark.png` — book page in dark mode · `fin_phone_dark.png` — finished-session screen (older layout, dark)
- `nav_all.png` — navigation overview · `yr_00.png`, `yr_03.png`, `y_summary.png`, `y_persona.png`, `z_summary.png` — year story slides

## Mockups (`docs/design/mockups/`, self-contained HTML)

- `timer-done.html` (+ `timer-done-desktop|phone|phone-dark.png`) — the redesigned finished-session screen, **implemented**.
  Note: the mockup used an orange for the streak tile; the app uses the theme `accent` (gilt) instead.
- `reading.html`, `partners1/2.html`, `profile.html`, `buttons1.html`, `wishlist.html` — earlier proposals for the Reading tab,
  Kitobxonlar, Profile, buttons and Wishlist. Treat as direction, not as spec: some were adjusted during implementation.
- `desktop-ux-proposal.html` — wider-window layout proposal.

## Working agreement

When asked to "give design", produce a mockup (HTML → screenshot for desktop, phone, phone dark) and wait for approval
before implementing. Verify visually in the browser harness when possible and say plainly what was not checked on a real device.

## Reading tab hero and status colors (light and dark)

- The book you are reading is the one deep-green card (`hero`, `onHero`, `heroAccent`, `onHeroAccent`): cover, title, percentage, bar and a single gold start button.
  "Yangilash" and "Yakunlash" are quiet text actions under the card.
- A reading status has one color everywhere: reading = green (`primarySoft`), finished = gold (`accentSoft` with `accentOnSoft` text),
  wishlist = blue (`infoSoft` with `info` text). Library filter chips carry the status dot and a count; list rows and table rows show a status chip.

## Almashuv listings

- Grid tile (`ListingCard`): a bordered card on `theme.layer.card`; the cover sits on a `surfaceSunken` stage with the swap badge in its corner for exchange listings.
  Price is bold green on its own line with the condition chip under it; a negotiable price shows "Narx kelishiladi" instead of "~".
- List row (`ListingRow`): same price treatment; the place line starts with the owner's name.

## Library grid, book page, listing page, statistics

- **Library grid tile** (`BookGridCard`): a thin gold progress bar along the bottom of a reading book's cover, a gold check on a finished one, a blue bookmark on a wishlist one,
  and one short chip under the author (`28%`, `★ 5` or "Oʻqilgan"). The old green "read" dot is gone because green now means reading. Select mode hides the badges.
- **Book page** (`app/book/[id].tsx`): facts as small pills (pages, time read), the reading status as one segmented control (sunken track, raised chosen status), a progress card with
  "Yangilash" (opens the shared `ProgressSheet`) and "Mutolaa" while reading, rating and review shown on the card when finished, and "Kutubxonadan olib tashlash" as red text at the bottom
  instead of a trash icon in the header.
- **Listing page** (`app/listing/[id].tsx`): on phones the cover sits centred on a sunken stage above the text; the price is larger.
- **Statistics**: the headline card uses the `hero` surface, and the library split uses the shared status colors (gold finished, green reading, blue wishlist).
- `ProgressSheet` lives in `src/components/ProgressSheet.tsx` and is used by the Reading tab and the book page.
