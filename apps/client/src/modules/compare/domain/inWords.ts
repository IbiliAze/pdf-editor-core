//////////////////////////////////////////////////////////////////////////////////??DOMAIN
import type { Change, Note } from './change';
import { describe, noteSaid, pageSaid, pairName, type Later } from './describe';
import type { PagePair } from './pairing';
////////////////////////////////////////////////////////////////////////////////////////??

/** What there is to say of a pair of pages. */
export interface PairSaid {
  row: number;
  name: string;
  changes: { id: string; change: Change; page: string; text: string }[];
  notes: string[];
}

interface Told {
  pairs: readonly PagePair[];
  changes: readonly Change[];
  notes: readonly Note[];
  later: Later;
}

export const COMPARED = 'Compared: the words, and how each page looks when it is shown or printed.';
export const NOT_COMPARED =
  'Not compared: links, form scripts, attachments, bookmarks, what is written in comments, hidden text, spaces unless a figure is beside them, and what the file says of itself. Text that only stands higher or lower, or on another page, because of a change before it is not listed.';

const byRow = <T extends { row: number }>(all: readonly T[]): Map<number, T[]> => {
  const rows = new Map<number, T[]>();
  for (const one of all) {
    const own = rows.get(one.row);
    if (own) own.push(one);
    else rows.set(one.row, [one]);
  }
  return rows;
};

/** All that was found, page by page. */
export const inWords = ({ pairs, changes, notes, later }: Told): PairSaid[] => {
  const [ownOf, aboutOf] = [byRow(changes), byRow(notes)];
  return pairs.flatMap((pair, row): PairSaid[] => {
    const [own, about] = [ownOf.get(row) ?? [], aboutOf.get(row) ?? []];
    if (!own.length && !about.length) return [];
    return [
      {
        row,
        name: pairName(pair, later),
        changes: own.map(change => ({ id: change.id, change, page: pageSaid(pair, later), text: describe(change, later) })),
        notes: about.map(note => noteSaid(note, later)),
      },
    ];
  });
};

/** On how many pairs of pages something could not be compared. Nobody should take a short list for the whole of it. */
export const notInFull = (notes: readonly Note[]): number =>
  new Set(notes.flatMap(({ row, kind, isDrawnOn }) => (kind === 'run-on' && !isDrawnOn ? [] : [row]))).size;

export const counted = (count: number, one: string): string => (count === 1 ? `1 ${one}` : `${count} ${one}s`);

/** The list as text, to be kept or sent by whoever made it. */
export const asText = (said: readonly PairSaid[], { earlier, later, missing }: { earlier: string; later: string; missing: readonly string[] }): string =>
  [
    `Changes from “${earlier}” to “${later}”`,
    '',
    ...said.flatMap(({ name, changes, notes }) => [...changes.map(({ page, text }) => `${page}: ${text}`), ...notes.map(note => `${name}: ${note}`)]),
    ...(said.some(({ changes }) => changes.length) ? [] : ['No changes were found.']),
    '',
    COMPARED,
    NOT_COMPARED,
    ...missing,
    '',
  ].join('\n');
