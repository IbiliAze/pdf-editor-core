////////////////////////////////////////////////////////////////////////////////??PACKAGES
import { PDFArray, PDFHexString, PDFNumber, PDFString, type PDFObject, type PDFPage, type PDFRef } from 'pdf-lib';
//////////////////////////////////////////////////////////////////////////////////??DOMAIN
import type { Comment, StateGiven, Thread } from '../domain/comments';
////////////////////////////////////////////////////////////////////////////////////////??

// Comments as ISO 32000-1 has them (12.5.6.2 to 12.5.6.4): what is said about a place is an annotation there, and an
// answer, or what became of it, is one more that names it. Those are hidden, and readers list them under the first.

/** Whom a comment is from when nobody gave a name. */
export const NOBODY = 'Eight Mile PDF';

/** Printed, so that a mark survives being flattened by another program. */
const SHOWN = 4;
/** Hidden, printed, and neither made larger nor turned with the page: as other editors have an answer. */
const IN_THE_LIST = 30;

const two = (n: number): string => String(n).padStart(2, '0');

export const pdfDate = (at: number): string => {
  const d = new Date(at);
  const [year, ...rest] = [d.getUTCFullYear(), d.getUTCMonth() + 1, d.getUTCDate(), d.getUTCHours(), d.getUTCMinutes(), d.getUTCSeconds()];
  return `D:${String(year).padStart(4, '0')}${rest.map(two).join('')}Z`;
};

/** What each of them says of itself. Every word is written so that any letter survives. */
const saidEntries = ({ text, author, at, changed, name }: Omit<Comment, keyof Thread | 'name'> & { name: string }): Record<string, PDFObject> => ({
  Contents: PDFHexString.fromText(text),
  T: PDFHexString.fromText(author || NOBODY),
  NM: PDFHexString.fromText(name),
  M: PDFString.of(pdfDate(changed ?? at ?? Date.now())),
  ...(at === undefined ? {} : { CreationDate: PDFString.of(pdfDate(at)) }),
});

/** As readers that know no states show it. */
const WORDS = (state: string, author: string): string => `${state} set by ${author}`;

const add = (page: PDFPage, value: Record<string, unknown>): PDFRef => {
  const { context } = page.doc;
  const ref = context.register(context.obj({ Type: 'Annot', ...value, P: page.ref } as never));
  page.node.addAnnot(ref);
  return ref;
};

/** A list of its own: what is direct is written with whatever holds it. */
const sidesOf = ({ doc: { context } }: PDFPage, rect: PDFArray): PDFNumber[] =>
  rect.asArray().map(side => {
    const known = context.lookup(side);
    return known instanceof PDFNumber ? known : PDFNumber.of(0);
  });

/** The comment that something is said to, and which of its states each person gave it last. */
export interface Answered {
  ref: PDFRef;
  rect: PDFArray;
  last?: ReadonlyMap<string, PDFRef>;
}

const inList = (page: PDFPage, { rect }: Answered, to: PDFRef) => ({
  Subtype: 'Text',
  Name: 'Comment',
  Rect: sidesOf(page, rect),
  F: IN_THE_LIST,
  IRT: to,
  RT: 'R',
});

/** Writes what was said to a comment that is on this page already. */
export const writeThread = (page: PDFPage, answered: Answered, { replies = [], states = [] }: Thread): void => {
  for (const reply of replies) add(page, { ...inList(page, answered, answered.ref), ...saidEntries(reply) });
  // Somebody who changes their mind answers what they said of it before.
  const last = new Map(answered.last);
  for (const given of states) {
    const author = given.author || NOBODY;
    last.set(author, add(page, { ...inList(page, answered, last.get(author) ?? answered.ref), ...stateEntries(given, author) }));
  }
};

const stateEntries = ({ state, at, name }: StateGiven, author: string): Record<string, PDFObject> => ({
  ...saidEntries({ text: WORDS(state, author), author, at, name }),
  State: PDFString.of(state),
  StateModel: PDFString.of('Review'),
});

/**
 * Puts a comment on a page, with what was said to it. `look` is what kind of mark it is, and where. One that nothing was
 * written in yet is called by the number of its element, so that the same document gives the same file each time.
 */
export const writeComment = (page: PDFPage, look: Record<string, unknown> & { Rect: PDFArray }, comment: Comment, id: number): void => {
  const ref = add(page, { F: SHOWN, ...look, ...saidEntries({ ...comment, name: comment.name ?? `comment-${id}` }) });
  writeThread(page, { ref, rect: look.Rect }, comment);
};
