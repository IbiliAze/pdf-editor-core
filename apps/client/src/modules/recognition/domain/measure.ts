//////////////////////////////////////////////////////////////////////////////////??DOMAIN
import { shapesIn, type Shape } from './shapes';
import type { MeasuredLine, Picture, SeenLine, SeenWord } from './picture';
////////////////////////////////////////////////////////////////////////////////////////??

// The engine says well what a word is and less well where it is: now and then its box cuts through a letter, or leaves out
// three. A redaction made of such a box would leave them to be read. So the ink of every line is looked up in the picture,
// and each word gets all of the shapes that it is made of.

/** How high the letters stand over their baseline, as a part of the size of their type. */
const TALL = 0.72;
const LOW = 0.53;
/** And how low a comma hangs. */
const COMMA = 0.2;
const TALL_LETTERS = /[\p{Lu}\p{Nd}\p{M}bdfhklß£€$%&@()[\]{}!?/|]/u;
const LETTERS = /[\p{L}\p{N}]/u;
/** The gap between two letters of a word is smaller than this part of the gap between two words. */
const WITHIN = 0.5;
const NARROWEST = 0.1;
const WIDEST = 0.3;
/** Where a line has only one word, nothing says how wide its gaps are. */
const ONE_WORD = 0.15;
/** A letter goes to the word beside it when that is as near to it as the rest of its own, about, and at most so many do. */
const NEARER = 0.9;
/** One that no word has goes to the nearer one when it is this much further from it than the letters of a word are from each other. */
const LONE = 1.9;
const FEW = 1.3;
/** Ink stands out from the paper by this part of what the darkest of it does, and by so much at the least. */
const INK = 0.35;
const FAINTEST = 18;
/** The smallest thing that belongs to a word, a full stop, is wider and higher than this. What is smaller is dust. */
const DOT = 0.07;
/** A row with ink in more of it than this is no part of letters. It was drawn under them, or around them. */
const RULE = 0.7;

const middle = (values: number[]): number | undefined => values.sort((a, b) => a - b)[values.length >> 1];

/** The size of a line's type, from how high its words stand. */
const sizeOf = ({ words, baseline }: SeenLine): number => {
  const sizes = words.flatMap(({ text, top }) => (LETTERS.test(text) && top < baseline ? [(baseline - top) / (TALL_LETTERS.test(text) ? TALL : LOW)] : []));
  return middle(sizes) ?? Math.max(...words.map(({ top, bottom }) => bottom - top));
};

type IsInk = (x: number, y: number) => boolean;
interface Area {
  left: number;
  right: number;
  top: number;
  bottom: number;
}

const within = ({ width, height }: Picture, { left, right, top, bottom }: Area): Area => ({
  left: Math.max(0, Math.floor(left)),
  right: Math.min(width, Math.ceil(right)),
  top: Math.max(0, Math.floor(top)),
  bottom: Math.min(height, Math.ceil(bottom)),
});

/** Tells ink from paper in a part of a picture, whether it is dark on light or light on dark. */
const inkIn = ({ width, grey }: Picture, { left, right, top, bottom }: Area): IsInk => {
  const shades = new Uint32Array(256);
  for (let y = top; y < bottom; y += 1) for (let x = left; x < right; x += 1) shades[grey[y * width + x]] += 1;
  const count = (right - left) * (bottom - top);
  const shadeAt = (part: number): number => {
    let sum = 0;
    return shades.findIndex(many => (sum += many) > part * count);
  };
  // Letters cover less of a line than the paper between them.
  const paper = shadeAt(0.5);
  const contrast = Math.max(paper - shadeAt(0.02), shadeAt(0.98) - paper);
  const least = Math.max(FAINTEST, contrast * INK);
  return (x, y) => Math.abs(grey[y * width + x] - paper) > least;
};

/** Without the rows of a line that was drawn under the words or around them, which would make one shape of all of them. */
const withoutRules = (isInk: IsInk, { left, right, top, bottom }: Area): IsInk => {
  const rules = new Set<number>();
  for (let y = top; y < bottom; y += 1) {
    let ink = 0;
    for (let x = left; x < right; x += 1) if (isInk(x, y)) ink += 1;
    if (ink > RULE * (right - left)) rules.add(y);
  }
  return (x, y) => !rules.has(y) && isInk(x, y);
};

const gapsOf = (words: readonly SeenWord[]): number[] => words.slice(1).flatMap(({ left }, i) => (left > words[i].right ? [left - words[i].right] : []));

const shared = (a: { left: number; right: number }, b: { left: number; right: number }): number => Math.min(a.right, b.right) - Math.max(a.left, b.left);

type Placed = MeasuredLine['words'][number];

const spanOf = (shapes: readonly Shape[]): { left: number; right: number } => ({
  left: Math.min(...shapes.map(shape => shape.left)),
  right: Math.max(...shapes.map(shape => shape.right)),
});

/** How far one is from the other, and 0 when they lie over each other. */
const apart = (a: { left: number; right: number }, b: { left: number; right: number }): number => Math.max(0, -shared(a, b));

/** The letters at the end of a word that lie closer to the place beside it than to the rest of their own. */
const nearerTo = (place: Placed, shapes: readonly Shape[], gap: number, size: number): Shape[] => {
  const from = [...shapes].sort((a, b) => apart(a, place) - apart(b, place) || a.left - b.left);
  let taken = 0;
  for (let many = 1; many < from.length; many += 1) {
    const letters = spanOf(from.slice(0, many));
    if (letters.right - letters.left > FEW * size) break;
    if (apart(letters, place) <= gap && apart(letters, spanOf(from.slice(many))) > NEARER * apart(letters, place)) taken = many;
  }
  return from.slice(0, taken);
};

/** Shapes that are no further from each other than the letters of a word. */
const clustersOf = (shapes: readonly Shape[], gap: number): { left: number; right: number }[] => {
  const clusters: { left: number; right: number }[] = [];
  for (const { left, right } of [...shapes].sort((a, b) => a.left - b.left)) {
    const last = clusters.at(-1);
    if (last && left - last.right <= gap) last.right = Math.max(last.right, right);
    else clusters.push({ left, right });
  }
  return clusters;
};

/**
 * Gives every shape to the word whose box has the most of it, whole, however little that is. A word also gets what no box
 * has, and the letters that the box of the word beside it took from it, as long as the gap is too narrow for a new word.
 * What lies as near to two words belongs to both: it is better to cover a letter too many than one too few.
 */
const placesOf = (words: readonly SeenWord[], shapes: readonly Shape[], gap: number, size: number): Placed[] => {
  const own = words.map((): Shape[] => []);
  const free: Shape[] = [];
  for (const shape of shapes) {
    const having = words.map((word, i) => ({ i, has: shared(shape, word), width: word.right - word.left })).filter(({ has }) => has > 0);
    const most = Math.max(...having.map(({ has }) => has));
    // Where two boxes lie over each other and both have all of it, to a point, the narrower one is more likely to be right.
    const [best] = having.filter(({ has }) => has > most - 1).sort((a, b) => a.width - b.width);
    (best ? own[best.i] : free).push(shape);
  }
  const places = words.map(({ text, sure, left, right }, i): Placed => {
    if (!own[i].length) return { text, sure, left, right };
    const place = { text, sure, ...spanOf(own[i]) };
    const take = (shape: Shape): void => {
      place.left = Math.min(place.left, shape.left);
      place.right = Math.max(place.right, shape.right);
    };
    const grow = (): void => {
      let left = free;
      for (let before = -1; before !== left.length;) {
        before = left.length;
        left = left.filter(shape => {
          if (apart(shape, place) > gap) return true;
          take(shape);
          return false;
        });
      }
    };
    grow();
    for (const beside of [own[i - 1], own[i + 1]]) if (beside) nearerTo(place, beside, gap, size).forEach(take);
    grow();
    return place;
  });
  // Ink that is still nobody's, between two words, is a letter that stands apart from its own, or whose hairlines are too
  // faint to be told. It goes to the word that it is nearer to.
  const left = clustersOf(
    free.filter(shape => places.every(place => apart(shape, place) > 0)),
    gap,
  );
  for (const letters of left) {
    if (letters.right - letters.left > FEW * size) continue;
    const near = Math.min(...places.map(place => apart(letters, place)));
    if (near > gap * LONE) continue;
    for (const place of places) {
      if (apart(letters, place) > near) continue;
      place.left = Math.min(place.left, letters.left);
      place.right = Math.max(place.right, letters.right);
    }
  }
  // A box that is wider than its ink stays as wide, up to the next word: the ink may be too faint to be told.
  return places.map((place, i) => ({
    ...place,
    left: Math.min(place.left, Math.max(words[i].left, places[i - 1]?.right ?? 0)),
    right: Math.max(place.right, Math.min(words[i].right, places[i + 1]?.left ?? Infinity)),
  }));
};

/** Where an address or a number was parted: at its @, after a full stop with no capital behind it, or between two digits. */
const PARTED = /@ | @|[._/-] [\p{Ll}\d]|[\p{L}\d] [._/-][\p{L}\d]|\d[.,]? \d/u;

/** Whether two words are one that the engine has parted. */
const areOne = (one: Placed, next: Placed, gap: number): boolean =>
  next.left - one.right <= gap && PARTED.test(`${one.text.slice(-2)} ${next.text.slice(0, 2)}`);

/** Finds where in the picture the words of a line begin and end. */
export const measured = (picture: Picture, line: SeenLine): MeasuredLine => {
  const { words, baseline, opens } = line;
  const size = sizeOf(line);
  const [left, right] = [Math.min(...words.map(word => word.left)), Math.max(...words.map(word => word.right))];
  const [top, bottom] = [Math.min(...words.map(word => word.top)), Math.max(...words.map(word => word.bottom))];
  const usual = middle(gapsOf(words));
  const gap = usual === undefined ? ONE_WORD * size : Math.min(Math.max(WITHIN * usual, NARROWEST * size), WIDEST * size);

  const around = within(picture, { left: left - size, right: right + size, top: top - size / 3, bottom: bottom + size / 3 });
  const row = { ...around, ...within(picture, { ...around, top: baseline - TALL * size, bottom: baseline + COMMA * size }) };
  const isInk = withoutRules(inkIn(picture, around), row);
  const shapes = shapesIn(row, isInk).filter(({ ink }) => ink > (DOT * size) ** 2);

  const found: Placed[] = [];
  for (const place of placesOf(words, shapes, gap, size)) {
    const last = found.at(-1);
    if (last && areOne(last, place, gap)) {
      last.text += place.text;
      last.sure = Math.min(last.sure, place.sure);
      last.left = Math.min(last.left, place.left);
      last.right = Math.max(last.right, place.right);
    } else found.push(place);
  }
  const lettered = words.filter(({ text }) => LETTERS.test(text));
  const heights = lettered.length ? lettered : words;
  return {
    words: found,
    baseline,
    top: Math.min(...heights.map(word => word.top)),
    bottom: Math.max(...heights.map(word => word.bottom)),
    size,
    opens,
  };
};
