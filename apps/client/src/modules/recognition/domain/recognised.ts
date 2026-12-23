////////////////////////////////////////////////////////////////////////////////??CONTEXTS
import {
  DEG,
  framePoint,
  rotatePointForPage,
  totalRotation,
  unrotatedSize,
  type DocumentParts,
  type FontSpec,
  type Line,
  type Page,
  type Span,
  type TextBlock,
} from '../../document/domain';
//////////////////////////////////////////////////////////////////////////////////??DOMAIN
import type { PlacedLine } from './picture';
////////////////////////////////////////////////////////////////////////////////////////??

/** What was recognised on one page. */
export interface RecognisedPage {
  /** How sure it is of its words, from 0 to 100, and how many there are that it is not sure of. */
  sure: number;
  unsure: number;
  /** One for each way that its lines run: most pages have one, and a note along the edge of a letter is a second. */
  runs: Run[];
}

/** How a page has to be held for some of its lines to be level. */
export interface Hold {
  /** What the page is turned by, in degrees clockwise. */
  turn: number;
  /** How far its lines lean from there, in the same. A scan is seldom straight. */
  lean: number;
}

/**
 * Lines that run the same way. They are kept with the document and written at every save, so the places are one row of whole
 * numbers and not an object for each word.
 */
export interface Run extends Hold {
  /** A space between two words, the end of a line between two lines, and two of those between two paragraphs. */
  text: string;
  /**
   * In tenths of a point, seen from the top left corner of the whole page as it was turned and with its lines straight. For
   * each line the size of its type, its baseline, and how far it reaches over and under that; then for each of its words
   * how far it begins behind the one before, and how long it is.
   */
  places: number[];
}

declare module '../../document/domain/parts' {
  interface DocumentParts {
    /** The words that were recognised in pictures of text, by `sourcePageOf` their page. */
    recognised?: Record<string, RecognisedPage>;
  }
}

/**
 * What a page is known by here: the page of the file it came from, so that a copy of it has its words too. A page that was
 * added empty has no picture on it to read.
 */
export const sourcePageOf = ({ source }: Page): string | undefined => (source.kind === 'pdf' ? `${source.docId}:${source.pageIndex}` : undefined);

export const recognisedOn = (page: Page, { recognised = {} }: DocumentParts): RecognisedPage | undefined => recognised[sourcePageOf(page) ?? ''];

const TENTHS = 10;
const inTenths = (points: number): number => Math.round(points * TENTHS);

export type Places = Pick<Run, 'text' | 'places'>;

/** Packs lines whose measures are points of the page. */
export const packed = (lines: readonly PlacedLine[]): Places => {
  const places: number[] = [];
  let text = '';
  for (const { words, baseline, top, bottom, size, opens } of lines) {
    if (text) text += opens ? '\n\n' : '\n';
    text += words.map(word => word.text).join(' ');
    const base = inTenths(baseline);
    places.push(inTenths(size), base, base - inTenths(top), inTenths(bottom) - base);
    let end = 0;
    for (const { left, right } of words) {
      const [from, to] = [inTenths(left), inTenths(right)];
      places.push(from - end, to - from);
      end = to;
    }
  }
  return { text, places };
};

/** The lines again, by paragraph. */
export const unpacked = ({ text, places }: Places): PlacedLine[][] => {
  let at = 0;
  const next = (): number => places[at++] / TENTHS;
  if (!text) return [];
  return text.split('\n\n').map(paragraph =>
    paragraph.split('\n').map((row, i) => {
      const [size, baseline, over, under] = [next(), next(), next(), next()];
      let end = 0;
      const words = row.split(' ').map(word => {
        const left = end + next();
        end = left + next();
        return { text: word, left, right: end };
      });
      return { words, baseline, top: baseline - over, bottom: baseline + under, size, opens: i === 0 };
    }),
  );
};

/** It is not known what it is set in. This has the letters of every language there is to choose. */
export const STAND_IN: FontSpec = { family: 'Arimo', bold: false, italic: false };

/** The highest letters, with an accent on them, and the lowest, for a line that happens to have neither. */
const HIGHEST = 0.95;
const LOWEST = 0.25;

/** Angles as the rest of the page's text has them. */
const signed = (degrees: number): number => {
  const turned = ((degrees % 360) + 360) % 360;
  return turned > 180 ? turned - 360 : turned;
};

/** From where the words were measured to a page as it is turned now: the angle of its lines, and what their own frame is moved by. */
export const frameOn = (page: Page, { turn, lean }: Hold): { angle: number; du: number; dv: number } => {
  const since = totalRotation(page) - turn;
  const { width, height } = unrotatedSize(page);
  const [w, h] = turn % 180 ? [height, width] : [width, height];
  const corner = rotatePointForPage({ x: 0, y: 0 }, since, w, h);
  const angle = signed(since + lean);
  const [cos, sin] = [Math.cos(angle * DEG), Math.sin(angle * DEG)];
  return { angle, du: corner.x * cos + corner.y * sin, dv: corner.y * cos - corner.x * sin };
};

/** Where the lines of a run begin on the page as the file has it, counted from its bottom left corner. It stays when the page is turned. */
const originsOn = (page: Page, run: Hold): ((x: number, baseline: number) => Pick<Line, 'pdfX' | 'pdfBaseline' | 'pdfAngle'>) => {
  const { width, height } = unrotatedSize(page);
  const { angle, du, dv } = frameOn({ ...page, intrinsicRotation: 0, rotation: 0, width, height }, run);
  return (x, baseline) => {
    const { x: across, y: down } = framePoint({ angle }, x + du, baseline + dv);
    return { pdfX: across, pdfBaseline: height - down, pdfAngle: signed(-angle) };
  };
};

/**
 * What was recognised, as lines of a page the way it is turned now. Each word is one piece of its line that does not say
 * where its letters are, so whoever removes a part of it removes all of it: the engine's places for single letters are
 * guesses.
 */
export const textOf = (page: Page, read: RecognisedPage): { lines: Line[]; blocks: TextBlock[] } => {
  const lines: Line[] = [];
  const blocks: TextBlock[] = [];
  const paragraphs = read.runs.flatMap(run => {
    const frame = frameOn(page, run);
    const originOf = originsOn(page, run);
    return unpacked(run).map(paragraph => ({ paragraph, originOf, ...frame }));
  });
  for (const { paragraph, originOf, angle, du, dv } of paragraphs) {
    const blockId = paragraph.length > 1 ? `${page.id}:rb${blocks.length}` : undefined;
    const own = paragraph.map((line, i): Line => {
      const { words, size } = line;
      const baseline = line.baseline + dv;
      const [top, bottom] = [line.top + dv, line.bottom + dv];
      const extent = { top: Math.min(top, baseline - HIGHEST * size), bottom: Math.max(bottom, baseline + LOWEST * size) };
      const x = words[0].left + du;
      const origin = originOf(words[0].left, line.baseline);
      return {
        id: `${page.id}:r${lines.length + i}`,
        pageId: page.id,
        recognised: true,
        text: words.map(({ text }) => text).join(' '),
        spans: words.flatMap(({ text, left, right }, n): Span[] => {
          const span = (str: string, from: number, to: number): Span => ({
            str,
            x: from + du,
            width: to - from,
            pdfX: origin.pdfX,
            pdfY: origin.pdfBaseline,
            fontName: '',
            extent: { right: to + du, ...extent },
          });
          // The gap behind a word is a piece of its own, so that whoever covers the word covers no more than that.
          const next = words[n + 1];
          return next ? [span(text, left, right), span(' ', right, Math.max(right, next.left))] : [span(text, left, right)];
        }),
        x,
        width: words[words.length - 1].right + du - x,
        top,
        height: bottom - top,
        baseline,
        fontHeight: size,
        angle,
        font: STAND_IN,
        fontName: '',
        ...origin,
        ...(blockId && { blockId }),
      };
    });
    lines.push(...own);
    if (blockId) blocks.push(blockOf(blockId, own));
  }
  return { lines, blocks };
};

const blockOf = (id: string, lines: readonly Line[]): TextBlock => {
  const [first] = lines;
  const last = lines[lines.length - 1];
  const x = Math.min(...lines.map(line => line.x));
  const top = Math.min(...lines.map(line => line.top));
  return {
    id,
    pageId: first.pageId,
    lineIds: lines.map(line => line.id),
    x,
    top,
    width: Math.max(...lines.map(line => line.x + line.width)) - x,
    height: Math.max(...lines.map(line => line.top + line.height)) - top,
    pitch: (last.baseline - first.baseline) / (lines.length - 1),
    fontHeight: first.fontHeight,
    font: first.font,
    align: 'left',
    angle: first.angle,
  };
};
