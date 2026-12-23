////////////////////////////////////////////////////////////////////////////////??CONTEXTS
import { unionRect, type FormField, type FormValue, type PageText, type Rect } from '../../document';
////////////////////////////////////////////////////////////////////////////////?USE-CASES
import { answerIn, matchInField } from './answers';
import { boxesForRange } from './find';
//////////////////////////////////////////////////////////////////////////////////??DOMAIN
import type { Place } from '../domain/digitGroups';
import type { Finding } from '../domain/finding';
import { kindsIn } from '../domain/kinds';
import type { Match } from '../domain/match';
import { BoxesOnPage } from '../domain/onThePage';
import { ownWords } from '../domain/ownWords';
import { BREAK, partsBetween, plainText, stripsOf, type RunPart, type Strip, type Strips } from '../domain/strips';
////////////////////////////////////////////////////////////////////////////////////////??

interface Found extends Place {
  kind: Finding['kind'];
}
type Finder = (text: string, isRecognised?: boolean) => Found[];

/** Something found in a strip, as the parts of the runs it stands in: a list for each row. */
interface Located {
  kind: Finding['kind'];
  rows: RunPart[][];
}

const locate = (strip: Strip, { kind, from, to }: Found): Located => {
  const cut = strip.text.slice(from, to).indexOf(BREAK);
  const rows =
    cut < 0
      ? [[from, to]]
      : [
          [from, from + cut],
          [from + cut + 1, to],
        ];
  return { kind, rows: rows.map(([start, end]) => partsBetween(strip, start, end)).filter(parts => parts.length) };
};

const holds = (a: Located, b: Located): boolean =>
  b.rows.flat().every(part => a.rows.flat().some(({ line, start, end }) => line === part.line && start <= part.start && part.end <= end));
const touches = (a: Located, b: Located): boolean =>
  b.rows.flat().some(part => a.rows.flat().some(({ line, start, end }) => line === part.line && start < part.end && part.start < end));

/**
 * Everything that is found on a page. What goes over the end of a row is told only when it is more than what each row has
 * by itself: under each other, the end of one number and the beginning of the next often look like a third. Somebody's own
 * words are what they are, wherever they stand, so of these nothing is left out.
 */
const search = ({ rows, pairs }: Strips, find: Finder): Located[] => {
  const findIn = ({ text, runs }: Strip): Found[] =>
    find(
      text,
      runs.some(({ recognised }) => recognised),
    );
  const inRows = rows.flatMap(strip => findIn(strip).map(found => locate(strip, found)));
  const overRows = pairs
    .flatMap(strip => findIn(strip).flatMap(found => (strip.text.slice(found.from, found.to).includes(BREAK) ? [locate(strip, found)] : [])))
    .filter(over => over.kind === 'own' || inRows.every(within => !touches(over, within) || holds(over, within)));
  return [...inRows.filter(within => !overRows.some(over => holds(over, within))), ...overRows];
};

/** One box around the parts of one row, with what lies between them. */
const boxOf = (parts: readonly RunPart[], pageId: string): Match => {
  const [{ line, start, end }] = parts;
  const boxes = parts.map(part => boxesForRange(part.line, part.start, part.end));
  const around = (rects: Rect[]): Rect => unionRect(rects) ?? rects[0];
  return {
    pageId,
    lineId: line.id,
    start,
    end,
    rect: around(boxes.map(({ rect }) => rect)),
    cover: around(boxes.map(({ cover }) => cover)),
    angle: line.angle,
    text: parts.map(part => part.line.text.slice(part.start, part.end)).join(' '),
  };
};

/** Its place in the file is part of the name, because a page that is turned keeps that and not the order from its top. */
const named = (finding: Omit<Finding, 'id'>, ...place: (string | number)[]): Finding => ({
  ...finding,
  id: [finding.pageId, finding.kind, finding.words, ...place].join('|'),
});

const findingOf = ({ kind, rows }: Located, pageId: string): Finding => {
  const parts = rows.map(row => boxOf(row, pageId));
  const [[{ line, start }]] = rows;
  return named({ kind, pageId, words: parts.map(({ text }) => text.trim()).join(' '), parts }, line.pdfX.toFixed(1), line.pdfBaseline.toFixed(1), start);
};

/** Text is drawn twice to look bold, or to have a shadow. That is one thing to whoever looks at it, and both are covered. */
const withoutDoubles = (findings: readonly Finding[]): Finding[] => {
  const told: Finding[] = [];
  const saying = new Map<string, BoxesOnPage>();
  for (const finding of findings) {
    const key = `${finding.kind}|${finding.words}`;
    const alike = saying.get(key) ?? new BoxesOnPage();
    saying.set(key, alike);
    const same = alike.firstUnder(finding.parts[0].rect);
    if (same === undefined) told.push(finding);
    else told[same].parts.push(...finding.parts);
    for (const { rect } of finding.parts) alike.add(rect, same ?? told.length - 1);
  }
  return told;
};

const strips = new WeakMap<PageText, Strips>();
const kinds = new WeakMap<PageText, Finding[]>();
/** What a page says is the same until it is read again, and then it is another object. */
const kept = <T>(cache: WeakMap<PageText, T>, text: PageText, make: () => T): T => {
  const made = cache.get(text) ?? make();
  cache.set(text, made);
  return made;
};

const inField = (field: FormField, answers: Readonly<Record<string, FormValue>>, find: Finder): Finding[] => {
  const text = plainText(answerIn(field, answers));
  return find(text).map(({ kind, from, to }) => {
    const part = matchInField(field, text, from, to);
    return named({ kind, pageId: field.pageId, words: part.text, parts: [part] }, field.id, from);
  });
};

export interface PageContents {
  pageId: string;
  text?: PageText;
  fields?: readonly FormField[];
}

export interface OwnWords {
  words: readonly string[];
  wholeWord: boolean;
}

/** Everything on a page that looks like one of the kinds or is one of these words, from the top. */
export const findingsOn = (
  { pageId, text, fields = [] }: PageContents,
  answers: Readonly<Record<string, FormValue>>,
  { words, wholeWord }: OwnWords,
): Finding[] => {
  const findOwn: Finder = searched => ownWords(searched, words, { wholeWord }).map(place => ({ ...place, kind: 'own' }));
  const read = (find: Finder): Finding[] =>
    text
      ? withoutDoubles(
          search(
            kept(strips, text, () => stripsOf(text.lines)),
            find,
          ).map(found => findingOf(found, pageId)),
        )
      : [];

  return [
    ...(text ? kept(kinds, text, () => read(kindsIn)) : []),
    ...(words.length ? read(findOwn) : []),
    ...fields.flatMap(field => [...inField(field, answers, kindsIn), ...inField(field, answers, findOwn)]),
  ].toSorted((a, b) => a.parts[0].rect.y - b.parts[0].rect.y || a.parts[0].rect.x - b.parts[0].rect.x);
};
