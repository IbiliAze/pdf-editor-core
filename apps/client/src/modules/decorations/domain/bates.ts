////////////////////////////////////////////////////////////////////////////////??CONTEXTS
import { parsePageRange, type BatesNumbers, type DocDecorations, type NumberPosition, type PageRange, type Rect } from '../../document/domain';
//////////////////////////////////////////////////////////////////////////////////??DOMAIN
import { numberSlot, type DecorationSlot } from './layout';
////////////////////////////////////////////////////////////////////////////////////////??

/** The fewest and the most digits a number is written with. */
export const DIGITS = { min: 4, max: 10 } as const;
/** The highest that a count can start at: ten digits. */
export const HIGHEST_FIRST = 9_999_999_999;

const pagesOf = ({ pages }: { pages: PageRange }, total: number): number[] => parsePageRange(pages, total);

const written = ({ prefix, digits, first, suffix }: BatesNumbers, nth: number): string => `${prefix}${String(first + nth).padStart(digits, '0')}${suffix}`;

/**
 * The number of a page of the whole document, or nothing when it gets none. It is counted over the pages that get one,
 * so that no number is missing between two of them.
 */
export const batesAt = (bates: BatesNumbers, index: number, total: number): string | null => {
  const nth = pagesOf(bates, total).indexOf(index);
  return nth < 0 ? null : written(bates, nth);
};

export interface BatesRun {
  first: string;
  last: string;
  /** How many pages get one. */
  pages: number;
  /** The last of them has more digits than were asked for. */
  outgrown: boolean;
}

/** From which number to which they go, or nothing when no page gets one. */
export const batesRun = (bates: BatesNumbers, total: number): BatesRun | null => {
  const { length: pages } = pagesOf(bates, total);
  if (!pages) return null;
  const last = pages - 1;
  return { first: written(bates, 0), last: written(bates, last), pages, outgrown: String(bates.first + last).length > bates.digits };
};

/** What stands on a page: in which pages, where, and how high it is. */
interface Standing {
  name: string;
  pages: PageRange;
  slot: DecorationSlot;
  size: number;
}

/** Any page will do: what is compared is the distance from its edges. */
const PAGE: Rect = { x: 0, y: 0, w: 600, h: 800 };
const slotOf = (position: NumberPosition, { margin, size }: { margin: number; size: number }): DecorationSlot => numberSlot(position, PAGE, margin, size);

/** Everything but the Bates number that has a place of its own at the edge of a page. */
const standing = ({ pageNumbers, header, footer }: DocDecorations): Standing[] => {
  const bands = [
    { name: 'header', band: header, positions: ['tl', 'tc', 'tr'] },
    { name: 'footer', band: footer, positions: ['bl', 'bc', 'br'] },
  ] as const;
  return [
    ...(pageNumbers?.template.trim()
      ? [{ name: 'page numbers', pages: pageNumbers.pages, slot: slotOf(pageNumbers.position, pageNumbers), size: pageNumbers.size }]
      : []),
    ...bands.flatMap(({ name, band, positions }) =>
      band
        ? [band.left, band.center, band.right].flatMap((words, i) =>
            words.trim() ? [{ name, pages: band.pages, slot: slotOf(positions[i], band), size: band.size }] : [],
          )
        : [],
    ),
  ];
};

/** What the Bates number would be written over, or beside, on at least one page. */
export const sharesPlaceWith = (decorations: DocDecorations, total: number): string[] => {
  const { bates } = decorations;
  if (!bates) return [];
  const own = slotOf(bates.position, bates);
  const ownPages = new Set(pagesOf(bates, total));
  return standing(decorations)
    .filter(({ slot, size }) => slot.align === own.align && slot.y < own.y + bates.size * 1.2 && own.y < slot.y + size * 1.2)
    .filter(other => pagesOf(other, total).some(index => ownPages.has(index)))
    .map(({ name }) => name);
};
