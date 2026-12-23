/** So many random bytes, written out. It works on a page without TLS too, where `randomUUID` is missing. */
const random = (bytes: number): string => Array.from(crypto.getRandomValues(new Uint8Array(bytes)), byte => byte.toString(16).padStart(2, '0')).join('');

let lastNumber = 0;

/** The number of an element that is added: no other in the document has it. */
export const nid = (): number => (lastNumber += 1);

/** The last number that was given. It is kept with the document, so that its numbers stay its own when it is opened again. */
export const lastNid = (): number => lastNumber;

/** Goes on above this number, which a document that was opened again has given already. */
export const nidsAbove = (number: number): void => {
  lastNumber = Math.max(lastNumber, number);
};

/** What tells the names given here from those of another tab, or of another day. */
const TAB = random(5);
let lastName = 0;

/**
 * The id of a page, a file or a picture, with a word in front that says which. It names the same thing for ever: a document
 * that is opened again brings its ids along, and what is remembered under the id of a file must never be another file's.
 */
export const sid = (prefix: string): string => `${prefix}-${TAB}-${(lastName += 1)}`;

/** The id of a document that is opened: it is kept in the browser under it, beside all the others. */
export const documentName = (): string => random(16);
