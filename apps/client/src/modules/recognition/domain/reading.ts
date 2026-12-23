////////////////////////////////////////////////////////////////////////////////??CONTEXTS
import { framePoint, intoFrame, type Line, type Page } from '../../document/domain';
//////////////////////////////////////////////////////////////////////////////////??DOMAIN
import type { Drawn } from './drawn';
import { isMisreadingOf } from './misread';
import type { MeasuredLine, SeenLine } from './picture';
import { frameOn, packed, type Hold, type RecognisedPage } from './recognised';
////////////////////////////////////////////////////////////////////////////////////////??

/** Below this, out of 100, the engine is wrong about a word more often than it is right. */
const UNSURE = 70;
/** And below this on average, most of a page is likely to be wrong: it was read upside down, or in another language. */
export const POOR = 60;

const mean = (values: readonly number[]): number => (values.length ? values.reduce((sum, value) => sum + value, 0) / values.length : 0);
const surenessOf = (lines: readonly { words: readonly { sure: number }[] }[]): number[] => lines.flatMap(({ words }) => words.map(({ sure }) => sure));

/** How many words the engine is sure of. */
export const sureOf = (lines: readonly SeenLine[]): number => surenessOf(lines).filter(sure => sure >= UNSURE).length;

/**
 * Whether the lines most likely stand on their head. The engine reads those that lie on their side, but of these it makes
 * nonsense, and knows that much.
 */
export const mayBeUpsideDown = (lines: readonly SeenLine[]): boolean => lines.length > 0 && mean(surenessOf(lines)) < POOR;

/** From points of the picture to those of the page. */
export const onPage = ({ words, baseline, top, bottom, size, opens }: MeasuredLine, place: Pick<Drawn, 'scale' | 'left' | 'top'>): MeasuredLine => {
  const across = (x: number): number => x * place.scale + place.left;
  const down = (y: number): number => y * place.scale + place.top;
  return {
    words: words.map(({ left, right, ...word }) => ({ ...word, left: across(left), right: across(right) })),
    baseline: down(baseline),
    top: down(top),
    bottom: down(bottom),
    size: size * place.scale,
    opens,
  };
};

/** What a line of the page says between two places on it, and whether it is known for certain that its letters are there. */
const saidBetween = ({ spans }: Line, from: number, to: number): { text: string; isCertain: boolean } => {
  let text = '';
  let isCertain = true;
  let before: readonly [number, number] | undefined;
  for (const { str, x, width, edges } of spans)
    for (let i = 0; i < str.length; i += 1) {
      const [left, right] = edges?.[i] ?? [x, x + width];
      const middle = (left + right) / 2;
      if (!str[i].trim() || middle < from || middle > to) continue;
      text += str[i];
      // Letters that share one place were laid over a picture, by whoever read that one.
      isCertain &&= !!edges && !(before?.[0] === left && before[1] === right);
      before = [left, right];
    }
  return { text, isCertain };
};

/** Type is about as large as other type when neither is twice the other. */
const isAsLarge = (a: number, b: number): boolean => Math.max(a, b) < 2 * Math.min(a, b);

/**
 * Without the words that the page has as text already, such as a number that was stamped on a scan: they would be found
 * twice. That has to say the same in the same place. A word that is found twice does no harm, and one that is left out
 * because CONFIDENTIAL is written across it is found by nobody. `hold` is what the lines were level in.
 */
export const withoutOwnText = (lines: readonly MeasuredLine[], own: readonly Line[], page: Page, hold: Hold): MeasuredLine[] => {
  if (!own.length) return [...lines];
  const { du, dv, ...frame } = frameOn(page, hold);
  const left: MeasuredLine[] = [];
  let opens = false;
  for (const line of lines) {
    opens ||= line.opens;
    const words = line.words.filter(word => {
      const [start, end] = [word.left, word.right].map(x => framePoint(frame, x + du, (line.top + line.bottom) / 2 + dv));
      return !own.some(other => {
        const [from, to] = [intoFrame(other.angle, start), intoFrame(other.angle, end)];
        const height = (from.v + to.v) / 2;
        if (height < other.top || height > other.top + other.height || !isAsLarge(line.size, other.fontHeight)) return false;
        const { text, isCertain } = saidBetween(other, from.u, to.u);
        // Where that was read off a picture too, nobody knows which of the two is wrong.
        return !!text && (isCertain ? isMisreadingOf(word.text, text) : word.text === text);
      });
    });
    if (!words.length) continue;
    left.push({ ...line, words, opens });
    opens = false;
  }
  return left;
};

/** What is kept of a page: its words, where they are, and how sure the engine was of them. */
export const recognisedPage = (runs: readonly (Hold & { lines: readonly MeasuredLine[] })[]): RecognisedPage => {
  const sureness = runs.flatMap(({ lines }) => surenessOf(lines));
  return {
    sure: Math.round(mean(sureness)),
    unsure: sureness.filter(sure => sure < UNSURE).length,
    runs: runs.flatMap(({ turn, lean, lines }) => (lines.length ? [{ turn, lean, ...packed(lines) }] : [])),
  };
};

/** How many words there are in what was recognised. */
export const wordsIn = ({ runs }: Pick<RecognisedPage, 'runs'>): number => runs.reduce((sum, { text }) => sum + text.split(/\s+/).length, 0);
