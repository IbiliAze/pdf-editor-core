////////////////////////////////////////////////////////////////////////////////??CONTEXTS
import { DEG } from '../../document/domain';
//////////////////////////////////////////////////////////////////////////////////??DOMAIN
import { pictureTurnedBack } from './drawn';
import type { Picture } from './picture';
////////////////////////////////////////////////////////////////////////////////////////??

/** A page that leans further than this was not put on the glass in a hurry. It lies on its side, or is no page of text. */
const FURTHEST = 8;
const COARSE = 0.5;
const FINE = 0.05;
/** How much darker a point is than the one over it, where the top of a letter is. */
const EDGE = 40;
/** So many are enough to tell by, and with fewer than the least there is no text to go by. */
const MOST = 30_000;
const LEAST = 150;
/** The lines have to stand out by so much more than they do when the page is taken as it is. */
const CLEARER = 1.03;

/** Points where something dark begins under something light. In a line of text most of them lie at one of two heights. */
const topsIn = ({ width, height, grey }: Picture): Int32Array => {
  const found: number[] = [];
  for (let y = 1; y < height; y += 1) {
    for (let at = y * width, end = at + width; at < end; at += 1) if (grey[at - width] - grey[at] > EDGE) found.push(at);
  }
  const step = Math.max(1, Math.floor(found.length / MOST));
  return Int32Array.from(step === 1 ? found : found.filter((_, i) => i % step === 0));
};

/** How far the level lines of a picture lean, and how much more there is in a few of its rows than if it were spread over all. */
const leanAlong = (picture: Picture): { lean: number; clear: number } => {
  const { width, height } = picture;
  const tops = topsIn(picture);
  if (tops.length < LEAST) return { lean: 0, clear: 0 };

  const rows = new Int32Array(width + height * 2);
  const clearness = (degrees: number): number => {
    rows.fill(0);
    const [cos, sin] = [Math.cos(degrees * DEG), Math.sin(degrees * DEG)];
    let sum = 0;
    for (const at of tops) {
      const row = Math.round(Math.floor(at / width) * cos - (at % width) * sin + width / 2);
      // The square of what is in a row, as one more is put into it.
      sum += 2 * (rows[row] ?? 0) + 1;
      rows[row] += 1;
    }
    return sum;
  };

  const clearest = (from: number, to: number, step: number): number => {
    let best = { degrees: 0, clear: -1 };
    for (let n = 0; n <= Math.round((to - from) / step); n += 1) {
      const degrees = from + n * step;
      const clear = clearness(degrees);
      if (clear > best.clear) best = { degrees, clear };
    }
    return best.degrees;
  };

  const about = clearest(-FURTHEST, FURTHEST, COARSE);
  const evenly = tops.length ** 2 / height;
  const asItIs = { lean: 0, clear: clearness(0) / evenly };
  // At the end of what was looked at the best is most likely further on, and then nothing is known.
  if (Math.abs(about) >= FURTHEST) return asItIs;
  const lean = clearest(about - COARSE, about + COARSE, FINE);
  const clear = clearness(lean) / evenly;
  return clear > asItIs.clear * CLEARER ? { lean: Math.round(lean / FINE) * FINE, clear } : asItIs;
};

/**
 * How far the lines of a page lean, in degrees clockwise, as they do when a sheet was not put straight on the glass. The
 * engine reads nothing at four degrees that it reads whole at none. Looking along the lines of a text, the tops of its
 * letters fall together in few rows; at any other angle they are spread over all of them. The text may lie on its side.
 */
export const leanOf = (picture: Picture): number => {
  const [level, onItsSide] = [leanAlong(picture), leanAlong(pictureTurnedBack(picture, 90))];
  return onItsSide.clear > level.clear ? onItsSide.lean : level.lean;
};
