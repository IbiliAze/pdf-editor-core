////////////////////////////////////////////////////////////////////////////////??CONTEXTS
import { multiply, pdfjsLib, type Matrix, type PDFDocumentProxy, type PDFPageProxy } from '../../document';
import { operatorsOf, walkGlyphs, type DrawnGlyph } from '../../text';
//////////////////////////////////////////////////////////////////////////////////??DOMAIN
import { areaOf, isInside, outlinesOf, type Area } from '../domain/area';
import { COVERED } from '../domain/hidden';
import { NOTHING, type Letter } from '../domain/word';
////////////////////////////////////////////////////////////////////////////////////?INFRA
import { inSlices } from './inSlices';
////////////////////////////////////////////////////////////////////////////////////////??

/** The part of the graphics state that decides whether something is seen. */
interface State {
  alpha: number;
  /** Mixed with what is under it. */
  isMixed: boolean;
  /** Seen through a mask. */
  isMasked: boolean;
  /** How the groups that one is in are put on the page, each as a whole when it is done. Nothing said inside changes that. */
  group: { alpha: number; isThin: boolean };
  /** All that is drawn is drawn only inside each of these. */
  clips: readonly Area[];
  /** Drawn to say where something else is seen, and not itself. */
  isMask: boolean;
  /** With a pattern, which has gaps. */
  isPattern: boolean;
}

/** Something that is painted over a part of the page, and all that was drawn there before it. */
interface Cover {
  order: number;
  area: Area;
  clips: readonly Area[];
  /** For a picture, which may be clear in places. */
  picture?: string;
}

interface Placed extends DrawnGlyph {
  order: number;
  clips: readonly Area[];
}

const AT_FIRST: State = { alpha: 1, isMixed: false, isMasked: false, group: { alpha: 1, isThin: false }, clips: [], isMask: false, isPattern: false };
type Box = readonly [left: number, foot: number, right: number, top: number];
/** A frame on the page, turned and moved as what is drawn in it. */
const frameOf = ([left, foot, right, top]: Box, [a, b, c, d, e, f]: Matrix): Area =>
  areaOf([
    Float64Array.from(
      [
        [left, foot],
        [right, foot],
        [right, top],
        [left, top],
      ].flatMap(([x, y]) => [a * x + c * y + e, b * x + d * y + f]),
    ),
  ]);
const AS_IT_IS: Matrix = [1, 0, 0, 1, 0, 0];
/** The text rendering modes that draw nothing. */
const UNDRAWN = [3, 7];
/** An area lower than this covers no word, in points. */
const LOWEST = 3;
/** Where along a letter it is looked for. */
const ALONG = [0.15, 0.5, 0.85];
const REST = 4_000;

const EVERYWHERE = frameOf([-1e6, -1e6, 1e6, 1e6], AS_IT_IS);

/** Whether nothing under a picture is seen through it. */
const isOpaque = (page: PDFPageProxy, id: string): Promise<boolean> =>
  new Promise(resolve => {
    const store = id.startsWith('g_') ? page.commonObjs : page.objs;
    store.get(id, (image: { bitmap?: CanvasImageSource; kind?: number } | null) => {
      if (!image) return resolve(false);
      if (!image.bitmap) return resolve(image.kind !== pdfjsLib.ImageKind.RGBA_32BPP);
      const canvas = document.createElement('canvas');
      [canvas.width, canvas.height] = [24, 24];
      const context = canvas.getContext('2d', { willReadFrequently: true });
      if (!context) return resolve(false);
      context.drawImage(image.bitmap, 0, 0, 24, 24);
      const { data } = context.getImageData(0, 0, 24, 24);
      resolve(data.every((value, i) => i % 4 !== 3 || value > 250));
    });
  });

/** Goes through a page and gathers its letters, and what is painted over them. */
function* gather(
  page: PDFPageProxy,
  operators: Awaited<ReturnType<typeof operatorsOf>>,
  isLayerShown: (properties: unknown) => boolean,
): Generator<void, { letters: Placed[]; covers: Cover[] }> {
  const { OPS } = pdfjsLib;
  const letters: Placed[] = [];
  const covers: Cover[] = [];
  let order = 0;
  let saved: State[] = [];
  let state = AT_FIRST;
  let layers: boolean[] = [];
  let path: Float64Array[] = [];
  let clipping: { isEvenOdd: boolean } | null = null;

  const alpha = (): number => state.group.alpha * state.alpha;
  /** Mixed with what is under it, or seen through a mask: it does not cover what it is drawn over. */
  const isThin = (): boolean => state.group.isThin || state.isMixed || state.isMasked;
  const isDrawn = (): boolean => alpha() > 0.02 && !state.isMask && !layers.includes(false);
  const cut = (frame: Area): void => {
    state = { ...state, clips: [...state.clips, frame] };
  };
  const cover = (area: Area, picture?: string): void => {
    if (!isDrawn() || alpha() < 0.98 || isThin() || (state.isPattern && !picture)) return;
    if (area.bounds[2] - area.bounds[0] < LOWEST || area.bounds[3] - area.bounds[1] < LOWEST) return;
    covers.push({ order, area, clips: state.clips, picture });
  };
  const end = (): void => {
    if (clipping) cut(areaOf(path, clipping.isEvenOdd));
    clipping = null;
    path = [];
  };
  const painted = (isEvenOdd: boolean) => (): void => {
    if (path.length) cover(areaOf(path, isEvenOdd));
    end();
  };
  const picture = ([id]: readonly any[], toPage: Matrix): void => {
    if (typeof id === 'string') cover(frameOf([0, 0, 1, 1], toPage), id);
  };
  const enter = (): void => void saved.push(state);
  const leave = (): void => {
    state = saved.pop() ?? state;
  };
  const inColour = (): void => {
    state = { ...state, isPattern: false };
  };

  const does: Record<number, (args: readonly any[], toPage: Matrix) => void> = {
    [OPS.save]: enter,
    [OPS.restore]: leave,
    [OPS.paintFormXObjectBegin]: ([matrix, frame], toPage) => {
      enter();
      if (frame) cut(frameOf(frame, matrix ? multiply(toPage, matrix) : toPage));
    },
    [OPS.paintFormXObjectEnd]: leave,
    [OPS.beginGroup]: ([{ matrix, bbox, smask }], toPage) => {
      enter();
      state = {
        ...state,
        alpha: 1,
        isMixed: false,
        isMasked: false,
        group: { alpha: alpha(), isThin: isThin() },
        isMask: state.isMask || Boolean(smask),
      };
      if (bbox) cut(frameOf(bbox, matrix ? multiply(toPage, matrix) : toPage));
    },
    [OPS.endGroup]: leave,
    [OPS.setGState]: ([entries]) => {
      for (const [key, value] of entries) {
        if (key === 'ca') state = { ...state, alpha: value };
        if (key === 'SMask') state = { ...state, isMasked: Boolean(value) };
        if (key === 'BM') state = { ...state, isMixed: value !== 'source-over' };
      }
    },
    [OPS.setFillColorN]: () => {
      state = { ...state, isPattern: true };
    },
    [OPS.setFillGray]: inColour,
    [OPS.setFillRGBColor]: inColour,
    [OPS.setFillCMYKColor]: inColour,
    [OPS.setFillColor]: inColour,
    [OPS.setFillTransparent]: () => {
      state = { ...state, isPattern: true };
    },
    [OPS.beginMarkedContent]: () => void layers.push(true),
    [OPS.beginMarkedContentProps]: ([tag, properties]) => void layers.push(tag !== 'OC' || isLayerShown(properties)),
    [OPS.endMarkedContent]: () => void layers.pop(),
    [OPS.constructPath]: ([steps, at], toPage) => {
      // One by one: a plan has more parts in one path than a browser takes as arguments of one call.
      for (const outline of outlinesOf(steps, at, OPS, toPage)) path.push(outline);
    },
    [OPS.clip]: () => {
      clipping = { isEvenOdd: false };
    },
    [OPS.eoClip]: () => {
      clipping = { isEvenOdd: true };
    },
    [OPS.endPath]: end,
    [OPS.stroke]: end,
    [OPS.closeStroke]: end,
    [OPS.fill]: painted(false),
    [OPS.eoFill]: painted(true),
    [OPS.fillStroke]: painted(false),
    [OPS.closeFillStroke]: painted(false),
    [OPS.eoFillStroke]: painted(true),
    [OPS.closeEOFillStroke]: painted(true),
    [OPS.shadingFill]: () => cover(EVERYWHERE),
    [OPS.paintImageXObject]: picture,
    // Each note begins anew, in a frame of its own. The layer that it is on was named before it.
    [OPS.beginAnnotation]: ([, frame]) => {
      [saved, path, clipping, state] = [[], [], null, AT_FIRST];
      if (frame) cut(frameOf(frame, AS_IT_IS));
    },
  };

  yield* walkGlyphs(page, operators, {
    withNotes: true,
    operator: (operator, args, toPage) => {
      order += 1;
      does[operator]?.(args, toPage);
    },
    glyph: glyph => {
      if (glyph.text && !UNDRAWN.includes(glyph.mode) && isDrawn()) letters.push({ ...glyph, order, clips: state.clips });
    },
  });
  return { letters, covers };
}

/** Takes out the letters that are cut away, and those that something was painted over. */
function* seenOf(letters: readonly Placed[], covers: readonly Cover[]): Generator<void, Placed[]> {
  const seen: Placed[] = [];
  // Of a plan each letter is held against every part of it.
  const each = covers.reduce((sum, { area }) => sum + 1 + area.outlines.length, 1);
  let work = 0;
  for (const letter of letters) {
    const { from, to, up, order, clips } = letter;
    // A little above the baseline, where every letter has something.
    const points = ALONG.map(along => [from[0] + along * (to[0] - from[0]) + 0.3 * up[0], from[1] + along * (to[1] - from[1]) + 0.3 * up[1]] as const);
    const isMostly = (holds: (x: number, y: number) => boolean): boolean => points.filter(([x, y]) => holds(x, y)).length > 1;
    const isCut = isMostly((x, y) => clips.some(clip => !isInside(clip, x, y)));
    if (
      !isCut &&
      !covers.some(cover => cover.order > order && isMostly((x, y) => isInside(cover.area, x, y) && cover.clips.every(clip => isInside(clip, x, y))))
    )
      seen.push(letter);
    work += each + clips.length;
    if (work > REST) {
      work = 0;
      yield;
    }
  }
  return seen;
}

/**
 * The letters of a page that somebody sees, in the frame it is shown in: with what is written in the fields of its form and
 * in its notes, and without what a file has and does not show. A scan that was read by a computer has its words like that,
 * and so has text that was changed by painting over it.
 */
export const readLetters = async (doc: PDFDocumentProxy, page: PDFPageProxy): Promise<Letter[]> => {
  const [operators, layers] = [await operatorsOf(page), await doc.getOptionalContentConfig()];
  const { letters, covers } = await inSlices(gather(page, operators, properties => layers.isVisible(properties)));

  const opaque = new Map<string, boolean>();
  for (const { picture } of letters.length ? covers : []) if (picture && !opaque.has(picture)) opaque.set(picture, await isOpaque(page, picture));
  const seen = await inSlices(
    seenOf(
      letters,
      covers.filter(({ picture }) => !picture || opaque.get(picture)),
    ),
  );

  const { width, height, transform } = page.getViewport({ scale: 1 });
  const [a, b, c, d, e, f] = transform;
  const shown = ([x, y]: readonly [number, number]) => ({ x: a * x + c * y + e, y: b * x + d * y + f });
  return seen.flatMap(({ text, from, to, up }): Letter[] => {
    const [start, end] = [shown(from), shown(to)];
    const [upX, upY] = [a * up[0] + c * up[1], b * up[0] + d * up[1]];
    const middle = { x: (start.x + end.x + 0.6 * upX) / 2, y: (start.y + end.y + 0.6 * upY) / 2 };
    if (middle.x < 0 || middle.y < 0 || middle.x > width || middle.y > height) return [];
    const angle = (Math.round((Math.atan2(upX, 0 - upY) * 180) / Math.PI) + 360) % 360;
    // What stands for something redacted here may be in a file as well.
    return [{ text: text.replaceAll(COVERED, NOTHING), from: start, to: end, size: Math.hypot(upX, upY), angle }];
  });
};
