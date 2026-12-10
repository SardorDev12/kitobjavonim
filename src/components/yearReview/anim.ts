/** Small animation helpers for the year-in-review story. Everything is a pure function of "seconds since the slide appeared". */

export const clamp = (x: number, a = 0, b = 1) => Math.min(b, Math.max(a, x));

/** Fast start, soft landing: 0 → 1. */
export const easeOut = (x: number) => 1 - Math.pow(1 - clamp(x), 3);

/** Overshoots a little, then settles: used for numbers and badges that "pop". */
export const easeBack = (x: number) => {
  const c1 = 1.70158;
  const c3 = c1 + 1;
  const v = clamp(x);
  return 1 + c3 * Math.pow(v - 1, 3) + c1 * Math.pow(v - 1, 2);
};

/** 0 → 1 over `dur` seconds starting at `t0`. */
export const grow = (t: number, t0: number, dur = 0.5) => easeOut((t - t0) / dur);

export const popIn = (t: number, t0: number, dur = 0.55) => Math.max(0, easeBack((t - t0) / dur));

/** An integer counting up to `to`. */
export const countTo = (t: number, t0: number, dur: number, to: number) => Math.round(to * easeOut((t - t0) / dur));

/** 1234567 → "1 234 567". */
export const spaced = (n: number) => String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
