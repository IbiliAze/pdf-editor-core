////////////////////////////////////////////////////////////////////////////////??CONTEXTS
import { MM, PAGE_SIZES } from '../../document/domain';
////////////////////////////////////////////////////////////////////////////////////////??

/** How many pages go on one side of a sheet, or a booklet, which is folded in the middle. */
export type SheetLayout = 2 | 4 | 6 | 9 | 'booklet';

export interface Sheets {
  layout: SheetLayout;
  paper: string;
  /** A thin line around every page. */
  frames: boolean;
}

declare module '../../workspace/application/contracts' {
  interface ExportOptions {
    /** Lays the pages on sheets of paper. They stay as they are when it is not given. */
    sheets?: Sheets;
  }
}

interface Size {
  w: number;
  h: number;
}

/** A page on a sheet: which one, and where, from the top left of the sheet. */
interface Placed extends Size {
  page: number;
  x: number;
  y: number;
}

/** One side of a sheet of paper. */
export interface Side {
  width: number;
  height: number;
  pages: Placed[];
}

/** No printer reaches the edge of its paper. A booklet goes without: the pages have margins of their own. */
const MARGIN = 6 * MM;
const GAP = 4 * MM;

/** Across and down. For some there are two ways, and which one makes the pages larger is up to their shape. */
const GRIDS: Record<Exclude<SheetLayout, 'booklet'>, [columns: number, rows: number][]> = {
  2: [
    [2, 1],
    [1, 2],
  ],
  4: [[2, 2]],
  6: [
    [2, 3],
    [3, 2],
  ],
  9: [[3, 3]],
};

/** A sheet that is folded has four pages. */
export const PAGES_PER_LEAFLET = 4;

/**
 * Which pages lie side by side when a booklet is printed on both sides, folded and stapled: the last beside the first, the
 * second beside the last but one, and so on inwards. Blank ones make it up to four a sheet, and those are at its end.
 */
export const bookletSides = (count: number): [left: number | null, right: number | null][] => {
  const total = Math.ceil(count / PAGES_PER_LEAFLET) * PAGES_PER_LEAFLET;
  const page = (index: number) => (index < count ? index : null);
  return Array.from({ length: total / 2 }, (_, side) => {
    const outer = page(total - 1 - side);
    const inner = page(side);
    // On the front of a sheet the later page is on the left, and on its back on the right.
    return side % 2 === 0 ? [outer, inner] : [inner, outer];
  });
};

const paperOf = (paper: string): Size => {
  const [w, h] = PAGE_SIZES[paper] ?? PAGE_SIZES.A4;
  return { w, h };
};
const sideways = ({ w, h }: Size): Size => ({ w: h, h: w });

const largest = (page: Size, room: Size): number => Math.min(room.w / page.w, room.h / page.h);

/** A page in the middle of a cell, as large as it can be there. */
const centred = (page: number, size: Size, cell: Size & { x: number; y: number }): Placed => {
  const scale = largest(size, cell);
  const [w, h] = [size.w * scale, size.h * scale];
  return { page, x: cell.x + (cell.w - w) / 2, y: cell.y + (cell.h - h) / 2, w, h };
};

const booklet = (sizes: readonly Size[], paper: Size): Side[] => {
  const sheet = sideways(paper);
  const half = { w: sheet.w / 2, h: sheet.h, y: 0 };
  return bookletSides(sizes.length).map(halves => ({
    width: sheet.w,
    height: sheet.h,
    pages: halves.flatMap((index, i) => (index === null ? [] : [centred(index, sizes[index], { ...half, x: i * half.w })])),
  }));
};

/** Every sheet is turned the same way, whichever makes the pages largest over all of them. */
const grid = (sizes: readonly Size[], layout: Exclude<SheetLayout, 'booklet'>, paper: Size): Side[] => {
  const ways = [paper, sideways(paper)].flatMap(sheet =>
    GRIDS[layout].map(([columns, rows]) => {
      const cell = { w: (sheet.w - 2 * MARGIN - (columns - 1) * GAP) / columns, h: (sheet.h - 2 * MARGIN - (rows - 1) * GAP) / rows };
      return { sheet, columns, cell, size: sizes.reduce((sum, page) => sum + largest(page, cell), 0) };
    }),
  );
  const { sheet, columns, cell } = ways.reduce((best, way) => (way.size > best.size ? way : best));
  return Array.from({ length: Math.ceil(sizes.length / layout) }, (_, side) => ({
    width: sheet.w,
    height: sheet.h,
    pages: sizes.slice(side * layout, (side + 1) * layout).map((size, i) =>
      centred(side * layout + i, size, {
        ...cell,
        x: MARGIN + (i % columns) * (cell.w + GAP),
        y: MARGIN + Math.floor(i / columns) * (cell.h + GAP),
      }),
    ),
  }));
};

/** Lays pages of these sizes on sheets of paper, a side at a time. */
export const sheetsOf = (sizes: readonly Size[], { layout, paper }: Sheets): Side[] =>
  layout === 'booklet' ? booklet(sizes, paperOf(paper)) : grid(sizes, layout, paperOf(paper));
