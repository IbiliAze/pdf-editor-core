////////////////////////////////////////////////////////////////////////////////??CONTEXTS
import { rectsOverlap, type Rect } from '../../document/domain';
//////////////////////////////////////////////////////////////////////////////////??DOMAIN
import { isNearEdge, numberOf } from './edges';
import { ELSEWISE, NONE, range, shiftsOf, type TextFound, type ToldFound } from './found';
import { isNameLike, saidAgain, saidAlike } from './hidden';
import type { PagePair } from './pairing';
import { asTold, isOneText } from './quote';
import type { Shift, Shifts } from './shifts';
import { isCovered, isWordy, lettersIn, type PageRead, type Word } from './word';
////////////////////////////////////////////////////////////////////////////////////////??

/** One place that is redacted, however many rows it goes over. */
export interface Region {
  /** Of the open document. */
  page: number;
  areas: Rect[];
  /** What is hidden there, and what the other document has for it, by the places of the words. */
  own: number[];
  others: number[];
}

/** Two documents as they may be told of. */
export interface Covered {
  found: ToldFound;
  regions: Region[];
  /** The words of the other document that belong to one of the regions. Nothing is said of them but that. */
  others: ReadonlySet<number>;
}

const SENTENCE_END = /[.;:!?]$/;
/** What may stand behind a full stop and still belongs to its sentence. */
const CLOSING = /^["'”’»)\]}]+$/;
/** What a full stop belongs to that ends no sentence: a title. */
const TITLE = /^(?:mrs?|ms|dr|prof|st|rev|hon|capt|col|gen|lt|sgt|maj|fr|br|sen|rep|gov|mme|mlle|sig|hr|ing|dipl)$/iu;
/** What may be at the end of one as well: the first letters of names, and what stands behind a name. */
const SHORTENED = /^(?:\p{L}|(?:\p{L}{1,2}\.)+\p{L}{1,2}|jr|sr|no|nr|inc|ltd|co|corp|str)$/iu;
/** Words that begin a sentence and are nobody's name. Any other with a capital may be the rest of one, as in "Marker & Co. Solicitors". */
const OPENING =
  /^(?:The|This|These|That|Those|It|Its|If|In|All|Any|Each|Every|Both|Either|Neither|Such|We|Our|They|Their|Your|There|Where|When|For|From|With|After|Before|Until|Unless|However)$/;
/** After so many words others have their turn. */
const AT_ONCE = 50;
/** Two redactions this near are one place. In points. */
const TOUCHING = 3;
/** So many words around a redaction that are all new say that what is under it is new as well, on a page that was put in. */
const AROUND = 8;
/** So many words beside a redaction tell where it went, when they have so many letters. */
const BESIDE = { words: 3, letters: 5 };

type Side = 'a' | 'b';
type Way = 1 | -1;

/** Whether a sentence ends with this word, or mark. */
const isEnd = (words: readonly Word[], i: number): boolean => {
  const next = words[i + 1];
  if (next?.spaced === false) return false;
  let at = i;
  while (at && !words[at].spaced && CLOSING.test(words[at].key)) at -= 1;
  const { key, spaced } = words[at];
  if (!SENTENCE_END.test(key)) return false;
  if (spaced || key !== '.') return true;
  const before = words[at - 1]?.key ?? '';
  return !TITLE.test(before) && !(SHORTENED.test(before) && next && !OPENING.test(next.key));
};

const wider = ({ x, y, w, h }: Rect, by: number): Rect => ({ x: x - by, y: y - by, w: w + 2 * by, h: h + 2 * by });

const moved = ({ x, y, w, h }: Rect, { dx, dy }: Shift): Rect => ({ x: x + dx, y: y + dy, w, h });

/** Whether more than half of it is in one of these, so that it does not only touch the edge of one. */
const isMostlyIn = (areas: readonly Rect[], { x, y, w, h }: Rect): boolean =>
  areas.some(area => {
    const [wide, high] = [Math.min(x + w, area.x + area.w) - Math.max(x, area.x), Math.min(y + h, area.y + area.h) - Math.max(y, area.y)];
    return wide > 0 && high > 0 && wide * high > 0.5 * w * h;
  });

const regionsOn = (page: number, redactions: readonly Rect[]): Region[] => {
  const regions: Region[] = [];
  for (const rect of redactions) {
    const beside = regions.filter(({ areas }) => areas.some(area => rectsOverlap(wider(area, TOUCHING), rect)));
    const [first = { page, areas: [], own: [], others: [] }, ...rest] = beside;
    if (!beside.length) regions.push(first);
    first.areas.push(rect, ...rest.flatMap(({ areas }) => areas));
    for (const region of rest) regions.splice(regions.indexOf(region), 1);
  }
  return regions;
};

/**
 * Finds what the other document has for what is redacted in the open one. The hidden words were matched like all others, and
 * what was given to one of them is hidden with it. For those that have no other it is what stands between the same words, up
 * to the nearest that are so for certain on both sides: a word that only happens to be there as well parts nothing.
 */
class Covering {
  readonly others = new Set<number>();
  readonly regions: Region[];
  /** Where those words are that nothing was found for in the order of the text. */
  private readonly lost = new Map<Region, Rect[]>();
  private readonly onPage = new Map<number, Region[]>();
  private readonly beside: ReadonlyMap<number, number>;
  private readonly besideThere: ReadonlyMap<number, number>;
  /** From where to where the text of each page goes, and the words at its edges. */
  private readonly text: Record<Side, Map<number, [number, number]>> = { a: new Map(), b: new Map() };
  private readonly edges: Record<Side, Map<number, [number, number]>> = { a: new Map(), b: new Map() };
  /** Where each word of the other document is that has nothing to do with any of the open one. */
  private readonly left = new Map<string, number[]>();

  constructor(
    private readonly found: TextFound,
    pairs: readonly PagePair[],
    private readonly pages: Record<Side, readonly PageRead[]>,
    private readonly isAlone: (page: number) => boolean,
  ) {
    this.beside = new Map(pairs.flatMap(({ a, b }) => (a === null || b === null ? [] : [[a, b] as const])));
    this.besideThere = new Map([...this.beside].map(([a, b]) => [b, a]));
    this.regions = pages.a.flatMap(({ redactions }, page) => {
      const own = regionsOn(page, redactions);
      if (own.length) this.onPage.set(page, own);
      return own;
    });
    for (const side of ['a', 'b'] as const) {
      const { edge, pages: at } = found[side];
      for (const [i, page] of at.entries()) {
        const { [side]: own } = i < edge ? this.text : this.edges;
        own.set(page, [own.get(page)?.[0] ?? i, i + 1]);
      }
    }
    for (const [j, { key }] of found.b.words.entries())
      if (found.ofB[j] === NONE) {
        const places = this.left.get(key);
        if (places) places.push(j);
        else this.left.set(key, [j]);
      }
  }

  private isHidden(i: number): boolean {
    return isCovered(this.found.a.words[i]);
  }

  private isSure(i: number): boolean {
    return this.found.ofA[i] >= 0 && this.found.isSure[i] === 1;
  }

  /**
   * Whether a hidden word has its other between those of the words around it. A sum that is there twice may have been given
   * to the wrong one, and what stands in its place now was then not looked for.
   */
  private isInPlace(i: number): boolean {
    const { ofA } = this.found;
    const [from, to] = this.reachOf('a', i);
    const isPassed = (at: number): boolean => ofA[at] < 0 || this.isHidden(at);
    let [before, after] = [i - 1, i + 1];
    while (before >= from && isPassed(before)) before -= 1;
    while (after < to && isPassed(after)) after += 1;
    if (before < from || after >= to || ofA[before] > ofA[after]) return true;
    return ofA[i] > ofA[before] && ofA[i] < ofA[after];
  }

  /** From where to where it goes on without anything else in between: all of the text, or the edges of one page. */
  private reachOf(side: Side, place: number): readonly [number, number] {
    const { edge, pages } = this.found[side];
    return place < edge ? [0, edge] : (this.edges[side].get(pages[place]) as [number, number]);
  }

  /** The same in the other document. */
  private otherReach(i: number): readonly [number, number] {
    const { a, b } = this.found;
    if (i < a.edge) return [0, b.edge];
    return this.edges.b.get(this.beside.get(a.pages[i]) ?? NONE) ?? [0, 0];
  }

  regionOf(i: number): Region {
    const { boxes } = this.found.a.words[i];
    const own = this.onPage.get(this.found.a.pages[i]) as Region[];
    return own.find(({ areas }) => areas.some(area => boxes.some(box => rectsOverlap(area, box)))) ?? own[0];
  }

  /** Whether it is the printed number of its page. Where the foot is hidden that is still none of what is under it. */
  private isPageNumber(j: number): boolean {
    const { a, b } = this.found;
    const number = j < b.edge ? null : numberOf(b.words[j].key);
    if (number === null) return false;
    if (number === b.pages[j] + 1) return true;
    const [from, to] = this.edges.a.get(this.besideThere.get(b.pages[j]) ?? NONE) ?? [0, 0];
    return range(from, to).some(i => numberOf(a.words[i].key) === number - b.pages[j] + a.pages[i]);
  }

  /** Whether it is in the head or the foot of a page without another, of which nothing is said because the open document has the same, or may have it under a redaction. */
  private isKnownFoot(j: number): boolean {
    const { b, ofB } = this.found;
    return ofB[j] === ELSEWISE && j >= b.edge && !this.besideThere.has(b.pages[j]);
  }

  private hide(j: number, region: Region): void {
    const { [j]: i } = this.found.ofB;
    // What the open document shows is no secret.
    if (this.others.has(j) || (i >= 0 ? !this.isHidden(i) : i !== NONE && !this.isKnownFoot(j)) || this.isPageNumber(j)) return;
    this.others.add(j);
    region.others.push(j);
  }

  /** Hides what stands from here on, one way, up to where `isPast` says. */
  private hideFrom(j: number, way: Way, [from, to]: readonly [number, number], region: Region, isPast: (j: number) => boolean): void {
    for (let at = j; at >= from && at < to && !isPast(at); at += way) this.hide(at, region);
  }

  private readonly isSureThere = (j: number): boolean => this.found.ofB[j] >= 0 && this.isSure(this.found.ofB[j]);

  /**
   * Hides what stands between the nearest words that are given to each other for certain: from `before` on back, and from
   * `after` on. Tells where the last of them is.
   */
  private hideBetween(before: number, after: number, region: Region, [from, to]: readonly [number, number], [start, end]: readonly [number, number]): number {
    let [first, last] = [before, after];
    while (first >= from && !this.isSure(first)) first -= 1;
    while (last < to && !this.isSure(last)) last += 1;
    if (this.isNew(first, before, after, last)) return last;
    this.hideFrom(first < from ? start : this.found.ofA[first] + 1, 1, [start, end], region, this.isSureThere);
    this.hideFrom(last >= to ? end - 1 : this.found.ofA[last] - 1, -1, [start, end], region, this.isSureThere);
    return last;
  }

  /** A row at the edge of a page that the other document has nothing for there may be one of its text. */
  private hideInText(i: number, region: Region): void {
    const { a, b } = this.found;
    const { page } = region;
    const own = this.text.a.get(page);
    const isHead = a.words[i].boxes[0].y < this.pages.a[page].height / 2;
    // On a page without text it is after that of the page before it.
    const at = own ? own[isHead ? 0 : 1] : (this.text.a.get(page - 1)?.[1] ?? 0);
    this.hideBetween(at - 1, at, region, [0, a.edge], [0, b.edge]);
  }

  /** Whether it is in the midst of words that are all new, on a page that was put in: then the other document has nothing for it. */
  private isNew(first: number, before: number, after: number, last: number): boolean {
    const { a, ofA } = this.found;
    const { [before]: page } = a.pages;
    const own = this.text.a.get(page);
    if (!own || before >= a.edge || a.pages[after] !== page || !this.isAlone(page)) return false;
    if (range(...own).some(at => this.isHidden(at) && ofA[at] >= 0)) return false;
    const newIn = (from: number, to: number): number => a.words.slice(from, to).filter(isWordy).length;
    return newIn(Math.max(own[0], first + 1), before + 1) >= AROUND && newIn(after, Math.min(own[1], last)) >= AROUND;
  }

  /**
   * What was put in right beside a hidden word that both have may belong to it: a second name, or a title. Another sentence
   * does not, nor another cell of a table unless something else under the redaction has no other, which may be this.
   */
  private hideBeside(i: number, way: Way, region: Region, isOpen: boolean): void {
    const { b, ofA, ofB } = this.found;
    const j = ofA[i];
    const next = j + way;
    const reach = this.otherReach(i);
    if (j < 0 || next < reach[0] || next >= reach[1] || ofB[next] !== NONE) return;
    const isApart = b.pages[j] === b.pages[next] && !isOneText(b, Math.min(j, next), Math.max(j, next));
    if (isEnd(b.words, way > 0 ? j : next) || (isApart && !isOpen)) return;
    this.hideFrom(next, way, reach, region, at => ofB[at] !== NONE);
  }

  /** Where the words beside a hidden one have no others in their place, it is looked for beside the same words elsewhere. */
  private hideElsewhere(i: number, way: Way, region: Region, far: number): void {
    const { a, b, ofA } = this.found;
    const next = i + way;
    const [from, to] = this.reachOf('a', i);
    if (next < from || next >= to || ofA[next] !== NONE || this.isHidden(next)) return;
    const words: Word[] = [];
    for (let at = next; at >= from && at < to && words.length < BESIDE.words && !this.isHidden(at); at += way) words.push(a.words[at]);
    const beyond = a.words[far];
    for (const j of this.left.get(words[0].key) ?? []) {
      const same = words.findIndex((word, n) => b.words[j + n * way]?.key !== word.key);
      const both = words.slice(0, same < 0 ? words.length : same);
      if (lettersIn(both.filter(isWordy)) < BESIDE.letters) continue;
      const [on, reach]: [Way, readonly [number, number]] = [way > 0 ? -1 : 1, this.reachOf('b', j)];
      const isBeyond = (at: number): boolean => Boolean(beyond && isWordy(beyond) && beyond.key === b.words[at]?.key);
      let end = j + on;
      while (end >= reach[0] && end < reach[1] && !this.isSureThere(end) && !isBeyond(end)) end += on;
      const isWhole = isBeyond(end);
      this.hideFrom(j + on, on, reach, region, at => at === end || (!isWhole && at !== j + on && this.isNextSentence(at, on)));
    }
  }

  /** Whether another sentence begins with this word of the other document, for whoever comes from the one before it, or from the one after. */
  private isNextSentence(at: number, way: Way): boolean {
    return isEnd(this.found.b.words, way > 0 ? at - 1 : at);
  }

  /**
   * What lies under a redaction may be longer in the other document, and go on beside it. Where nothing else tells what
   * belongs there it is the whole of the sentence.
   */
  private hideAround(j: number, region: Region, isLost: boolean): void {
    const { b, ofB } = this.found;
    const { row, cell } = b.words[j];
    const isInRow = (at: number): boolean => b.pages[at] === b.pages[j] && b.words[at].row === row && b.words[at].cell === cell;
    for (const way of [-1, 1] as const)
      this.hideFrom(j, way, this.reachOf('b', j), region, at => ofB[at] !== NONE || (!isInRow(at) && (!isLost || (at !== j && this.isNextSentence(at, way)))));
  }

  private lose(places: readonly number[]): void {
    const { a, ofA } = this.found;
    for (const i of places) if (ofA[i] < 0) this.lost.set(this.regionOf(i), [...(this.lost.get(this.regionOf(i)) ?? []), ...a.words[i].boxes]);
  }

  /** Hides what the other document has for each row of hidden words. */
  *hideAll(): Generator<void, void> {
    const { a, ofA } = this.found;
    for (let from = 0; from < a.words.length; from += 1) {
      if (!this.isHidden(from)) continue;
      let to = from;
      const [, end] = this.reachOf('a', from);
      while (to + 1 < end && this.isHidden(to + 1)) to += 1;
      const passage = range(from, to + 1);
      for (const i of passage) {
        const region = this.regionOf(i);
        region.own.push(i);
        if (ofA[i] >= 0) this.hide(ofA[i], region);
      }
      const isKnown = passage.every((i, n) => ofA[i] >= 0 && (!n || ofA[i] === ofA[i - 1] + 1)) && this.isSure(from) && this.isInPlace(from);
      const [first, last] = [this.regionOf(from), this.regionOf(to)];
      if (!isKnown) {
        const { size } = this.others;
        let done = from;
        for (const i of passage) {
          const region = this.regionOf(i);
          if (i >= done && !(this.isSure(i) && this.isInPlace(i))) {
            const { size: before } = this.others;
            done = this.hideBetween(i - 1, i + 1, region, this.reachOf('a', i), this.otherReach(i));
            if (before === this.others.size) this.lose(range(i, Math.min(done, to + 1)));
          }
          // What was put in between two hidden words that follow each other is under the same redaction.
          else if (i > from && ofA[i - 1] >= 0) this.hideFrom(ofA[i - 1] + 1, 1, [0, ofA[i]], region, this.isSureThere);
        }
        if (size === this.others.size && from >= a.edge && passage.every(i => ofA[i] === NONE)) this.hideInText(from, first);
        this.hideElsewhere(from, -1, first, to + 1);
        this.hideElsewhere(to, 1, last, from - 1);
      }
      const isOpen = passage.some(i => ofA[i] < 0);
      for (const i of passage) for (const way of [-1, 1] as const) this.hideBeside(i, way, this.regionOf(i), isOpen);
      from = to;
      yield;
    }
  }

  /** Of a passage that was moved and changed a few words may still be the same, whatever stands in its place now. */
  *hideAlike(): Generator<void, void> {
    const { a, b, ofA, ofB } = this.found;
    const open = this.regions.filter(({ own }) => own.some(i => ofA[i] < 0));
    const alike = yield* saidAlike(
      a.words,
      b.words,
      open.map(({ own }) => own),
    );
    for (const [j, n] of alike) if (ofB[j] === NONE) this.hideAround(j, open[n], true);
  }

  /** Whether this word is at the end of its page where the other one has the redaction. */
  private isAtSameEnd({ page, areas }: Region, j: number): boolean {
    const [one, other] = [this.pages.a[page].height, this.pages.b[this.found.b.pages[j]].height];
    const isAtFoot = this.found.b.words[j].boxes[0].y > other / 2;
    return areas.some(area => isNearEdge({ boxes: [area] }, one) && area.y > one / 2 === isAtFoot);
  }

  /** What lies under a redaction, by its place: where the text has moved, before it moved as well as now. */
  *hideUnder(shifts: ReadonlyMap<number, Shifts>): Generator<void, void> {
    const { a, b, ofA, ofB } = this.found;
    const own = new Map(
      [...this.onPage].flatMap(([page, regions]) => (this.beside.has(page) ? [[this.beside.get(page) as number, { page, regions }] as const] : [])),
    );
    const back = new Map([...own].map(([other, { page }]) => [other, shifts.get(page)?.reversed()]));
    // Where a hidden word is, it was looked for already.
    const known = new Map(this.regions.map(region => [region, region.own.flatMap(i => a.words[i].boxes)]));
    // Heads and feet that are hidden on pages with no other beside them. What a page has there that has none either may be the same.
    const feet = this.regions.filter(region => region.own.some(i => i >= a.edge));
    const loose = feet.filter(({ page }) => !this.beside.has(page));
    yield;
    let count = 0;
    for (const [j, page] of b.pages.entries()) {
      if (this.isKnownFoot(j)) {
        const region = feet.find(one => this.isAtSameEnd(one, j));
        if (region) this.hide(j, region);
      }
      if (ofB[j] !== NONE) continue;
      const on = own.get(page);
      if (!on) {
        const region = j >= b.edge && !this.besideThere.has(page) ? loose.find(one => this.isAtSameEnd(one, j)) : undefined;
        if (region) this.hideAround(j, region, false);
        continue;
      }
      const { boxes } = b.words[j];
      const middles = boxes.map(({ x, y, w, h }): Rect => ({ x, y: y + 0.2 * h, w, h: 0.6 * h }));
      const near = [{ dx: 0, dy: 0 }, ...boxes.flatMap(box => back.get(page)?.near(box) ?? [])];
      const {
        [page]: { height: other },
      } = this.pages.b;
      // A foot stands now a little higher and now a little lower.
      const isInEdge = (region: Region): boolean =>
        isNearEdge(b.words[j], other) && (j >= b.edge || region.own.some(i => i >= a.edge)) && this.isAtSameEnd(region, j);
      const isUnder = (areas: readonly Rect[], ways: readonly Shift[]): boolean =>
        middles.some(box => ways.some(shift => areas.some(area => rectsOverlap(area, moved(box, shift)))));
      const isLost = (region: Region): boolean => {
        // Where it is not known what is under it, all of it counts.
        const areas = region.own.every(i => a.words[i].hidden) && region.own.length ? this.lost.get(region) : region.areas;
        return areas !== undefined && (isInEdge(region) || isUnder(areas, near));
      };
      // Between two columns a foot is read now before what is beside it and now after.
      const isChanged = ({ own, areas }: Region): boolean => isNearEdge(b.words[j], other) && own.some(i => ofA[i] < 0) && isUnder(areas, near.slice(0, 1));
      // Where the open document has nothing under it, the other may have something. It is there as far as the text around it is.
      const around = near.length > 1 ? near.slice(1) : near;
      const isEmpty = (region: Region): boolean =>
        around.some(shift => middles.some(box => isMostlyIn(region.areas, moved(box, shift))) && !isUnder(known.get(region) as Rect[], [shift]));
      const region = on.regions.find(isLost) ?? on.regions.find(isChanged) ?? on.regions.find(isEmpty);
      if (region) this.hideAround(j, region, isLost(region));
      count += 1;
      if (count % AT_ONCE === 0) yield;
    }
  }
}

/** When so many words of a new sentence are hidden, and so much of it, the rest of it is hidden as well: it was under the redaction with them. */
const MOSTLY = { words: 3, ofIt: 0.4 };

const FIGURE = /\p{N}/u;

/** From so many words on a cell may be too long for its column, and go on below. */
const LONG = 3;
/** Whether the row of a table that begins behind this word goes on with a cell of the one that ends with it. */
const isGoneOn = ({ words, pages }: TextFound['b'], j: number): boolean => {
  const cellsAt = (from: number, way: Way): Word[][] => {
    const cells = new Map<number, Word[]>();
    for (let at = from; words[at]?.row === words[from].row && pages[at] === pages[from]; at += way) {
      const { cell } = words[at];
      cells.set(cell, way > 0 ? [...(cells.get(cell) ?? []), words[at]] : [words[at], ...(cells.get(cell) ?? [])]);
    }
    return [...cells.values()];
  };
  const above = cellsAt(j, -1);
  return cellsAt(j + 1, 1).some(([{ key, size, boxes }]) => {
    const over = /^\p{Ll}/u.test(key) && above.find(([first]) => Math.abs(first.boxes[0].x - boxes[0].x) < size);
    return over && over.length >= LONG && !isEnd(over, over.length - 1);
  });
};

/**
 * What is left of new sentences that are hidden in part. When something under a redaction has no other, `isLoose`, one name
 * or number is enough: it may be what stands there now, moved and written anew.
 */
const restOf = ({ b, ofB }: TextFound, isHidden: (j: number) => boolean, isLoose: boolean): Set<number> => {
  // Each row of a table is for itself, but for one that only goes on with what did not fit into its cell.
  const isNextRow = (j: number): boolean =>
    b.words[j].row !== b.words[j + 1].row && b.pages[j] === b.pages[j + 1] && !isOneText(b, j, j + 1) && !isGoneOn(b, j);
  const rest = new Set<number>();
  let sentence: number[] = [];
  for (const j of b.words.keys()) {
    if (ofB[j] === NONE) sentence.push(j);
    if (ofB[j] === NONE && !isEnd(b.words, j) && j + 1 < b.words.length && j + 1 !== b.edge && !isNextRow(j)) continue;
    // An account number in groups is one thing that is hidden, and not six.
    const isGroup = (place: number): boolean => isHidden(place) && FIGURE.test(b.words[place].key);
    const wordy = sentence.filter((place, n) => isWordy(b.words[place]) && !(n && isGroup(place) && isGroup(sentence[n - 1])));
    const hidden = wordy.filter(isHidden);
    const isMostly = hidden.length >= MOSTLY.words && hidden.length >= MOSTLY.ofIt * wordy.length;
    if (isMostly || (isLoose && hidden.some(place => isNameLike(b.words[place].key)))) for (const place of sentence) rest.add(place);
    sentence = [];
  }
  return rest;
};

/**
 * Takes out of two documents what nobody may read of them, before anything is said: what is hidden in the open one, and what
 * the other one has for it, where that is and wherever it says it again. Rather too much is hidden than a word too few.
 * `isAlone` tells of the pages that only the open document has, and `apart` are passages of it that were not compared.
 */
export function* coveredIn(
  found: TextFound,
  pairs: readonly PagePair[],
  pages: Record<Side, readonly PageRead[]>,
  isAlone: (page: number) => boolean,
  apart: readonly (readonly Word[])[] = [],
): Generator<void, Covered> {
  const { a, b } = found;
  const covering = new Covering(found, pairs, pages, isAlone);
  const { others, regions } = covering;
  yield;
  if (!regions.length) return { found: { ...found, a: asTold(a, () => false), b: asTold(b, () => false) }, regions, others };
  yield* covering.hideAll();
  yield* covering.hideAlike();
  yield* covering.hideUnder(shiftsOf(found, pairs));
  const again = yield* saidAgain([a.words, ...apart], b.words, j => others.has(j));
  const isHidden = (j: number): boolean => others.has(j) || again.has(j);
  const isLoose = regions.some(({ own }) => own.some(i => found.ofA[i] === NONE && a.words[i].hidden?.isWordy));
  const rest = restOf(found, isHidden, isLoose);
  // What the rest names, and the sums in it, are no more to be read elsewhere than there.
  const more = rest.size ? yield* saidAgain([a.words, ...apart], b.words, j => rest.has(j) && isNameLike(b.words[j].key)) : rest;
  return { found: { ...found, a: asTold(a, () => false), b: asTold(b, j => isHidden(j) || rest.has(j) || more.has(j)) }, regions, others };
}
