//////////////////////////////////////////////////////////////////////////////////??DOMAIN
import { isOnMany, type Change, type Note, type Part } from './change';
import type { PagePair } from './pairing';
////////////////////////////////////////////////////////////////////////////////////////??

/** Which of the two is read as the later one: `a` is the open document, `b` the other file. */
export type Later = 'a' | 'b';
/** What happened to something from the earlier one to the later one. */
export type Deed = 'in' | 'out' | 'other' | 'moved';

const earlierThan = (later: Later): Later => (later === 'a' ? 'b' : 'a');

export const deedOf = ({ kind, a, b }: Pick<Change, 'kind' | 'a' | 'b'>, later: Later): Deed => {
  if (kind === 'moved' || kind === 'shifted' || kind === 'page-moved') return 'moved';
  const [before, after] = later === 'a' ? [b, a] : [a, b];
  if (kind === 'redacted' || (before && after)) return 'other';
  return after ? 'in' : 'out';
};

/** Hebrew and Arabic run from the right, and would turn the words of the sentence around them with them. */
const LEFTWARDS = /[\u0590-\u08FF\uFB1D-\uFDFF\uFE70-\uFEFC]/;
const apart = (text: string): string => (LEFTWARDS.test(text) ? `\u2068${text}\u2069` : text);
const quote = (part: Part): string => `“${apart(part.text)}”`;
const pageOf = (part: Part): number => part.places[0].page + 1;

const listed = (names: readonly (string | number)[]): string => (names.length > 1 ? `${names.slice(0, -1).join(', ')} and ${names.at(-1)}` : `${names[0]}`);
/** So many pages are named, and more are only counted. */
const NAMED = 6;

/** What is the same on other pages, after the change itself. */
const elsewhere = (change: Change, later: Later): string => {
  const pages = [...new Set((change[later] ?? change[earlierThan(later)])?.places.map(({ page }) => page + 1))].slice(1);
  const isRepeated = isOnMany(change.kind);
  if (!isRepeated || pages.length < 2) return '';
  return pages.length > NAMED ? `, and the same on ${pages.length} more pages` : `, and the same on pages ${listed(pages)}`;
};

const PAPER = 25.4 / 72;
const sizeSaid = ({ text }: Part): string =>
  `${text
    .split('×')
    .map(side => Math.round(Number(side) * PAPER))
    .join(' × ')} mm`;

const LOOKS = {
  colour: 'has another colour',
  ground: 'has another colour behind it',
  drawn: 'is drawn in another way, as in another type',
  size: 'is set in another size',
} as const;
const DEEDS = { in: 'was put in', out: 'was taken out' } as const;

const said = (change: Change, later: Later): string => {
  const [before, after] = [change[earlierThan(later)], change[later]];
  const one = (after ?? before) as Part;
  const deed = after ? DEEDS.in : DEEDS.out;
  const row = change.line ? ` in the row “${apart(change.line)}”` : '';
  const spot = change.spot ? ` ${change.spot}` : '';
  /** From the earlier to the later one, however the two were measured. */
  const by = (change.by ?? 0) * (later === 'b' ? 1 : -1);

  switch (change.kind) {
    case 'words':
      if (before && after) return `${quote(before)} became ${quote(after)}${row}`;
      if (change.around) return `${quote(one)} ${after ? 'was put into' : 'was taken out of'} “${apart(change.around)}”`;
      return `${quote(one)} ${deed}${row}`;
    case 'moved': {
      if (!before || !after) return '';
      if (!change.isElsewhere) return `${quote(one)} was moved to another place on the page`;
      const [from, to] = [pageOf(before), pageOf(after)];
      // When pages were put in or moved, two of them may have the same number and be no pair.
      return from === to
        ? `${quote(one)} was moved from page ${from} of the earlier PDF to page ${to} of the later one`
        : `${quote(one)} was moved from page ${from} to page ${to}`;
    }
    case 'shifted':
      return `${quote(one)}${row} went into another column, further to the ${by > 0 ? 'right' : 'left'}`;
    case 'look':
      if (change.how === 'lined' || change.how === 'unlined')
        return (change.how === 'lined') === (later === 'a')
          ? `${quote(one)} was crossed out or underlined`
          : `${quote(one)} is no longer crossed out or underlined`;
      return `${quote(one)} ${LOOKS[change.how ?? 'drawn']}`;
    case 'type':
      if (change.how === 'size') return 'The words of this page are set in another size';
      return 'The words of this page are set in another type, so another type of single words is not listed';
    case 'picture':
      if (change.isAsPicture) return `The page looks different${spot}`;
      return before && after ? `A picture or drawing looks different${spot}` : `A picture or drawing ${deed}${spot}`;
    case 'redacted':
      return change.a?.text
        ? `${quote(change.a)} stands beside a redacted place in the open PDF, and the other PDF has something else there`
        : 'This place is redacted in the open PDF and was not compared';
    case 'numbers':
      return `The page numbers have changed, from ${quote(before as Part)} to ${quote(after as Part)} on this page, because pages before it were put in or taken out`;
    case 'page':
      return `This page ${deed}`;
    case 'page-moved':
      return `This page was moved: it was page ${pageOf(before as Part)} and is page ${pageOf(after as Part)}`;
    case 'size':
      return `The page has another size: ${sizeSaid(before as Part)} became ${sizeSaid(after as Part)}`;
    case 'turned':
      return Math.abs(by) === 180
        ? 'The page was turned upside down'
        : `The page was turned by ${((by % 360) + 360) % 360 === 90 ? 'a quarter to the right' : 'a quarter to the left'}`;
  }
};

/** A change in words, without its page. */
export const describe = (change: Change, later: Later): string => said(change, later) + elsewhere(change, later);

/** The page that a change is on, as it is said before it. */
export const pageSaid = (pair: Pick<PagePair, 'a' | 'b'>, later: Later): string => {
  const page = pair[later];
  return page === null ? `Page ${(pair[earlierThan(later)] as number) + 1} of the earlier PDF` : `Page ${page + 1}`;
};

/** What the two pages of a pair are called together. */
export const pairName = ({ a, b }: Pick<PagePair, 'a' | 'b'>, later: Later): string => {
  const [before, after] = later === 'a' ? [b, a] : [a, b];
  if (before === null || after === null || before === after) return pageSaid({ a, b }, later);
  return `Page ${after + 1}, page ${before + 1} before`;
};

/** Which of the two documents is meant, for whoever reads of the earlier and the later one. */
export const sideSaid = (side: Later, later: Later): string => (side === later ? 'the later PDF' : 'the earlier PDF');

/** What there is to know of a pair of pages that is no change. */
export const noteSaid = ({ kind, side, isDrawnOn }: Note, later: Later): string => {
  const which = side ? ` in ${sideSaid(side, later)}` : '';
  switch (kind) {
    case 'no-text':
      return `This page has no text that can be read${which}, as with a scan. It was compared as a picture only.`;
    case 'garbled':
      return `The text of this page cannot be read${which}, because its font does not say which letters it has. The page was compared as a picture only.`;
    case 'unlike':
      return 'The two pages look different nearly everywhere, so single places are not listed. Look at them side by side.';
    case 'undrawn':
      return `This page could not be drawn${which}, so only its words were compared.`;
    case 'run-on':
      return `No page of the other PDF belongs beside this one. Its text is in the other PDF as well, on other pages.${isDrawnOn ? ' What else is drawn on it was not compared.' : ''}`;
  }
};
