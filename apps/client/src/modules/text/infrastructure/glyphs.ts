////////////////////////////////////////////////////////////////////////////////??CONTEXTS
import { multiply, pdfjsLib, type Matrix, type PDFPageProxy } from '../../document';
//////////////////////////////////////////////////////////////////////////////////??DOMAIN
import type { PlacedGlyph } from '../domain/letterEdges';
////////////////////////////////////////////////////////////////////////////////////?INFRA
import { operatorsOf, type Operators } from './operators';
////////////////////////////////////////////////////////////////////////////////////////??

/** What pdf.js hands its canvas for one glyph. Between them stand numbers, which move the next one. */
interface Glyph {
  unicode: string;
  width: number;
  isSpace: boolean;
}

interface Font {
  vertical?: boolean;
  fontMatrix?: number[];
}

/** The part of the graphics state that text is placed by. */
interface State {
  /** From where things are drawn to the page. */
  page: Matrix;
  text: Matrix;
  /** Where the next glyph goes, and where its line began. */
  x: number;
  y: number;
  lineX: number;
  lineY: number;
  font: Font | null;
  size: number;
  /** -1 for a size below zero, which runs backwards. */
  direction: number;
  charSpacing: number;
  wordSpacing: number;
  squeeze: number;
  leading: number;
  rise: number;
  mode: number;
}

/** A glyph with what there is to know of how it is drawn. */
export interface DrawnGlyph extends PlacedGlyph {
  /** From its baseline to the top of its type, in the page's own space: how large it is, and which way is up. */
  up: readonly [number, number];
  /** As the file has it: 3 is drawn not at all, and 7 only cuts out what is drawn after it. */
  mode: number;
}

export interface GlyphVisitor {
  glyph: (glyph: DrawnGlyph) => void;
  /** Hears of every operator before it is carried out, with the way from where it draws to the page. */
  operator?: (operator: number, args: readonly any[], toPage: Matrix) => void;
  /** Goes on to what stands on the page and not in it: notes, and the fields of a form. */
  withNotes?: boolean;
}

const IDENTITY: Matrix = [1, 0, 0, 1, 0, 0];
/** A glyph's width is in thousandths of the type's size, unless its font says otherwise. */
const THOUSANDTH = 0.001;

const AT_FIRST: State = {
  page: IDENTITY,
  text: IDENTITY,
  x: 0,
  y: 0,
  lineX: 0,
  lineY: 0,
  font: null,
  size: 0,
  direction: 1,
  charSpacing: 0,
  wordSpacing: 0,
  squeeze: 1,
  leading: 0,
  rise: 0,
  mode: 0,
};

/** 3 draws nothing, and 7 only cuts out. */
const UNSEEN = 3;

/** So many operators are gone through before whoever walks may rest. */
const STEPS = 2_000;

const pointOf = ([a, b, c, d, e, f]: Matrix, x: number, y: number): readonly [number, number] => [a * x + c * y + e, b * x + d * y + f];

const moved = (state: State, x: number, y: number): State => ({
  ...state,
  x: state.lineX + x,
  y: state.lineY + y,
  lineX: state.lineX + x,
  lineY: state.lineY + y,
});

/**
 * Goes through a page glyph by glyph: the same walk through the page's operators as pdf.js's own canvas makes
 * (`CanvasGraphics` in pdf.mjs), without drawing. Text that runs downwards is left out, as `readText.ts` does. It pauses
 * now and then, so that a plan with a hundred thousand lines does not hold up the window.
 */
export function* walkGlyphs(
  page: PDFPageProxy,
  { fnArray, argsArray }: Operators,
  { glyph: see, operator: hear, withNotes }: GlyphVisitor,
): Generator<void, void> {
  const { OPS } = pdfjsLib;
  let saved: State[] = [];
  let state = AT_FIRST;

  const setFont = (name: string, size: number): void => {
    let font: Font | null = null;
    try {
      font = page.commonObjs.get(name) as Font | null;
    } catch {
      // Without it nothing is known of the widths, and its text is left as it was.
    }
    state = { ...state, font, size: Math.abs(size), direction: size < 0 ? -1 : 1 };
  };

  const show = (glyphs: readonly (Glyph | number)[]): void => {
    const { font, size, direction, charSpacing, wordSpacing, squeeze, rise, mode } = state;
    if (!font || font.vertical) return;
    const toPage = multiply(state.page, state.text);
    const scale = squeeze * direction;
    const unit = size * (font.fontMatrix?.[0] ?? THOUSANDTH);
    // Type of a size below zero stands on its head, as it runs backwards. Most of what is set so is turned round once more.
    const up = [toPage[2] * size * direction, toPage[3] * size * direction] as const;
    let { x } = state;
    for (const glyph of glyphs) {
      if (typeof glyph === 'number') {
        x -= ((glyph * size) / 1000) * scale;
        continue;
      }
      const end = x + glyph.width * unit * scale;
      see({ text: glyph.unicode, from: pointOf(toPage, x, state.y + rise), to: pointOf(toPage, end, state.y + rise), up, mode });
      x = end + ((glyph.isSpace ? wordSpacing : 0) + charSpacing) * direction * scale;
    }
    state = { ...state, x };
  };

  const enter = (): void => void saved.push(state);
  const leave = (): void => {
    state = saved.pop() ?? state;
  };

  /** What each operator that text depends on does. The arguments are as the PDF has them. */
  const does: Record<number, (args: any[]) => void> = {
    [OPS.save]: enter,
    [OPS.restore]: leave,
    [OPS.beginGroup]: enter,
    [OPS.endGroup]: leave,
    [OPS.transform]: args => {
      state = { ...state, page: multiply(state.page, args as unknown as Matrix) };
    },
    [OPS.paintFormXObjectBegin]: ([matrix]) => {
      enter();
      if (matrix) state = { ...state, page: multiply(state.page, matrix) };
    },
    [OPS.paintFormXObjectEnd]: leave,
    [OPS.beginText]: () => {
      state = { ...state, text: IDENTITY, x: 0, y: 0, lineX: 0, lineY: 0 };
    },
    [OPS.setTextMatrix]: args => {
      state = { ...state, text: args as unknown as Matrix, x: 0, y: 0, lineX: 0, lineY: 0 };
    },
    [OPS.setFont]: ([name, size]) => setFont(name, size),
    [OPS.setGState]: ([entries]) => {
      for (const [key, value] of entries) if (key === 'Font') setFont(value[0], value[1]);
    },
    [OPS.setCharSpacing]: ([charSpacing]) => {
      state = { ...state, charSpacing };
    },
    [OPS.setWordSpacing]: ([wordSpacing]) => {
      state = { ...state, wordSpacing };
    },
    [OPS.setHScale]: ([percent]) => {
      state = { ...state, squeeze: percent / 100 };
    },
    [OPS.setLeading]: ([leading]) => {
      state = { ...state, leading: -leading };
    },
    [OPS.setTextRise]: ([rise]) => {
      state = { ...state, rise };
    },
    [OPS.setTextRenderingMode]: ([mode]) => {
      state = { ...state, mode };
    },
    [OPS.moveText]: ([x, y]) => {
      state = moved(state, x, y);
    },
    [OPS.setLeadingMoveText]: ([x, y]) => {
      state = moved({ ...state, leading: y }, x, y);
    },
    [OPS.nextLine]: () => {
      state = moved(state, 0, state.leading);
    },
    [OPS.showText]: ([glyphs]) => show(glyphs),
    // Each note begins on an untouched page.
    [OPS.beginAnnotation]: ([, , transform, matrix]) => {
      saved = [];
      state = { ...AT_FIRST, page: multiply(transform, matrix) };
    },
  };

  for (const [i, operator] of fnArray.entries()) {
    if (operator === OPS.beginAnnotation && !withNotes) return;
    const args = argsArray[i] ?? [];
    hear?.(operator, args, state.page);
    does[operator]?.(args);
    if (i % STEPS === STEPS - 1) yield;
  }
}

/** Where every glyph is drawn that is in the page itself. Those on a layer that is off are told as such. */
export const readGlyphs = async (page: PDFPageProxy, layers: { isVisible: (layer: unknown) => boolean }): Promise<PlacedGlyph[]> => {
  const { OPS } = pdfjsLib;
  const placed: PlacedGlyph[] = [];
  /** Of the marked parts of the content that one is in, whether each is shown. */
  const parts: boolean[] = [];
  const walk = walkGlyphs(page, await operatorsOf(page), {
    operator: (operator, [tag, layer]) => {
      if (operator === OPS.beginMarkedContent) parts.push(true);
      else if (operator === OPS.beginMarkedContentProps) parts.push(tag !== 'OC' || layers.isVisible(layer));
      else if (operator === OPS.endMarkedContent) parts.pop();
    },
    glyph: ({ text, from, to, mode }) =>
      void placed.push({ text, from, to, ...((mode & UNSEEN) === UNSEEN && { unseen: true }), ...(parts.includes(false) && { isOff: true }) }),
  });
  while (!walk.next().done);
  return placed;
};
