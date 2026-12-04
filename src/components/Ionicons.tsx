import createIconSet from '@expo/vector-icons/createIconSet';

import { ioniconsGlyphs } from './ioniconsGlyphs';

/**
 * The app's icons: Ionicons, but with a font holding only the ~80 icons the app
 * uses (21 KB instead of 381 KB — see scripts/build-icon-font.py). It is the same
 * component the stock Ionicons is, built from a smaller font, so usage is
 * unchanged: `<Ionicons name="book-outline" size={22} color={...} />`.
 *
 * An icon name that isn't in the trimmed font is a type error. Run
 * `python3 scripts/build-icon-font.py` after using a new icon.
 */
// eslint-disable-next-line @typescript-eslint/no-require-imports
const Ionicons = createIconSet(ioniconsGlyphs, 'ionicons-subset', require('../../assets/fonts/ionicons-subset.ttf'));

export default Ionicons;
