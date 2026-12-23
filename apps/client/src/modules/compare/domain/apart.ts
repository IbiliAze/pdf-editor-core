////////////////////////////////////////////////////////////////////////////////??CONTEXTS
import { rectsOverlap, type Rect } from '../../document/domain';
//////////////////////////////////////////////////////////////////////////////////??DOMAIN
import type { ToldFound } from './found';
import type { PagePair } from './pairing';
import { signsApart, type Seen, type Sign } from './picture';
import { isMarking, SAME_SIZE, sizeOf, tellLooks, within, type Looked } from './pictureChanges';
import { isCovered, type PageRead } from './word';
import type { Side, Unnamed } from './wordChanges';
////////////////////////////////////////////////////////////////////////////////////////??

/** After so many words others have their turn. */
const AT_ONCE = 500;

/** What is remembered of words, by their places in the two documents, for each part of a word that has more than one. */
export type Signs = Record<Side, Map<number, Sign[]>>;

/** So much wider or narrower is a word of another type, in points and in parts of its width. */
const WIDER = { atLeast: 1.5, ofIt: 0.07 };

/**
 * Says what looks otherwise on words whose other is on another page, or is parted at the end of a row. The two are never in
 * one picture, so they are held against each other by what was remembered of each: its colour, what it stands on, a line
 * through it, its size, and how wide it runs. `changes` is what was said before, and comes back without the drawings that
 * are only the colour behind such words, or the line under them.
 */
export function* tellApart(
  { a, b, ofA }: ToldFound,
  signs: Signs,
  pairs: readonly PagePair[],
  pagesOfA: readonly PageRead[],
  changes: readonly Unnamed[],
): Generator<void, { looks: Unnamed[]; isMark: (change: Pick<Unnamed, 'kind' | 'spot' | 'a' | 'b'>) => boolean }> {
  const rows = new Map(pairs.flatMap((pair, row) => (pair.a === null ? [] : [[pair.a, row] as const])));
  /**
   * In what a word looks otherwise. Of one that was parted at the end of a row every part is held against every part of the
   * other. That one of them stands on another colour, has another one itself, or a line through many letters, is plain, and
   * is told of the word: somebody marked just that part. How dark a part is, and a line through a short one, is told only
   * when all of them show it: a part may be a single thin letter, which looks paler, or fuller, by where in a point of the
   * picture it falls, and by which letters the other part has.
   */
  const howOf = (i: number, j: number, by: number): Seen => {
    const [own, others] = [signs.a.get(i) ?? [], signs.b.get(j) ?? []];
    const [[from, ...restA], [to, ...restB]] = [a.words[i].boxes, b.words[j].boxes];
    const isPart = restA.length + restB.length > 0;
    const parts = own.flatMap(one => others.map(other => signsApart(one, other, { isResized: Math.abs(by - 1) > SAME_SIZE, isPart })));
    const how = parts.find(part => part?.isPlain) ?? (parts.every(Boolean) ? parts[0] : null);
    if (how || !parts.length || isPart) return how?.how ?? null;
    // The two pages may lie another way, so each is as long as it runs, and not as its box is wide.
    const [long, otherLong] = [a.words[i].isTurned ? from.h : from.w, b.words[j].isTurned ? to.h : to.w];
    return Math.abs(otherLong / by - long) > WIDER.atLeast + WIDER.ofIt * long ? 'drawn' : null;
  };

  const onPage = new Map<number, { all: { by: number }[]; apart: Looked[] }>();
  const marked: Record<Side, Map<number, Rect[]>> = { a: new Map(), b: new Map() };
  const mark = (side: Side, page: number, boxes: readonly Rect[]): void => void marked[side].set(page, [...(marked[side].get(page) ?? []), ...boxes]);
  for (const [i, j] of ofA.entries()) {
    if (i % AT_ONCE === AT_ONCE - 1) yield;
    if (j < 0 || isCovered(a.words[i])) continue;
    const page = a.pages[i];
    const own = onPage.get(page) ?? { all: [], apart: [] };
    onPage.set(page, own);
    const by = b.words[j].size / a.words[i].size;
    own.all.push({ by });
    if (!signs.a.has(i) || !signs.b.has(j)) continue;
    // A redaction that touches a word lies over a part of its picture.
    if (pagesOfA[page].redactions.some(rect => a.words[i].boxes.some(box => rectsOverlap(rect, box)))) continue;
    const how = howOf(i, j, by);
    own.apart.push({ i, j, how, by });
    if (!how || how === 'drawn') continue;
    mark('a', page, a.words[i].boxes);
    mark('b', b.pages[j], b.words[j].boxes);
  }

  const placeOf = ({ a: own, b: other }: Pick<Unnamed, 'a' | 'b'>): { side: Side; page: number; box: Rect } | null => {
    const part = own ?? other;
    const box = part?.places[0].boxes[0];
    return part && box ? { side: own ? 'a' : 'b', page: part.places[0].page, box } : null;
  };
  const isMark = (change: Pick<Unnamed, 'kind' | 'spot' | 'a' | 'b'>): boolean => {
    const at = change.kind === 'picture' && change.spot !== 'over the whole page' ? placeOf(change) : null;
    return at !== null && isMarking(at.box, marked[at.side].get(at.page) ?? []);
  };
  const drawings = changes.flatMap(change => (change.kind === 'picture' && !isMark(change) ? (placeOf(change) ?? []) : []));
  // Of words on something larger that has another colour, that is told and not the words.
  const isOnDrawing = ({ i, j }: Looked): boolean =>
    drawings.some(({ side, page, box }) => {
      const [flow, at] = side === 'a' ? [a, i] : [b, j];
      return flow.pages[at] === page && within(flow.words[at].boxes[0], box) > 0.9;
    });

  const looks: Unnamed[] = [];
  for (const [page, { all, apart }] of onPage) {
    const row = rows.get(page) as number;
    const told = new Set(changes.flatMap(change => (change.kind === 'type' && change.row === row ? [change.how] : [])));
    const meant = apart.map(look => (look.how === 'ground' && isOnDrawing(look) ? { ...look, how: null } : look));
    for (const look of tellLooks(row, { a, b }, meant, sizeOf(all), told)) looks.push(look);
    yield;
  }
  return { looks, isMark };
}
