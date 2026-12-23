////////////////////////////////////////////////////////////////////////////////??CONTEXTS
import type { CommentState } from '../../markup/domain/comments';
////////////////////////////////////////////////////////////////////////////////////////??

/** What came with a file on one of its pages: a comment, an answer to one, or what became of one. */
export interface FileComment {
  /** What it is known by for as long as the file is the same (`annotationNames`). */
  name: string;
  /** The kind of annotation, as the file says it. */
  subtype: string;
  author: string;
  text: string;
  at?: number;
  changed?: number;
  /** The one that it is said to, on the same page. */
  answers?: string;
  /** It belongs to that one as a part of it, and says nothing of its own. */
  isPart?: boolean;
  state?: CommentState;
  /** It says something that this editor does not list, such as a tick of whoever reads it. */
  isOther?: boolean;
  /** In the page's own coordinates: from the left and the foot to the right and the head. */
  rect: readonly [number, number, number, number];
  /** What a mark is laid over, in the same way. */
  areas?: readonly (readonly [number, number, number, number])[];
  color?: string;
  /** It is not to be seen on its page. */
  isHidden?: boolean;
  /** The file says how it looks, so it is drawn with the page. */
  hasLook?: boolean;
}

/** Everything of that kind on one page, and what it takes to find a place on it. */
export interface FilePageComments {
  comments: readonly FileComment[];
  view: readonly [number, number, number, number];
  unit: number;
}

/** What is on a page and says nothing about it: a box of a form, a link, the window of a comment. */
const NO_COMMENT = new Set(['Widget', 'Link', 'Popup', 'Screen', 'Movie', 'RichMedia', '3D', 'PrinterMark', 'TrapNet', 'Watermark']);
/** Whether annotations of this kind say something about their page. Whatever this editor does not know may, so it is listed, and left out where comments are. */
export const isComment = (subtype: string): boolean => !NO_COMMENT.has(subtype);

const STATES: readonly CommentState[] = ['None', 'Accepted', 'Rejected', 'Cancelled', 'Completed'];
export const stateIn = (word: string): CommentState | undefined => STATES.find(state => state === word);

/** What is listed whether it says something or not: these are there to say something, or to have something said about them. */
const LISTED = new Set(['Text', 'FreeText', 'Highlight', 'Underline', 'StrikeOut', 'Squiggly']);
export const isListed = ({ subtype }: FileComment): boolean => LISTED.has(subtype);

/** What a comment is to somebody who reads the list. */
const KIND_NAMES: Readonly<Record<string, string>> = {
  Text: 'Note',
  FreeText: 'Text box',
  Highlight: 'Highlight',
  Underline: 'Underline',
  StrikeOut: 'Strike-out',
  Squiggly: 'Wavy underline',
  Stamp: 'Stamp',
  Caret: 'Insertion',
  FileAttachment: 'Attachment',
  // By another program, and only marked: what is beneath is still there.
  Redact: 'Marked to be redacted',
};
export const kindName = (subtype: string): string => KIND_NAMES[subtype] ?? 'Drawing';

/** Those whose words can be changed here. A text box has its words on the page, and a drawing is another program's. */
const CHANGEABLE = new Set(['Text', 'Highlight', 'Underline', 'StrikeOut', 'Squiggly']);
export const isChangeable = ({ subtype }: FileComment): boolean => CHANGEABLE.has(subtype);

/**
 * Which comment each of them is said to in the end, by its name. Answers may go round in a ring in a file that was made
 * badly, or on purpose: then it is the first of them that the page lists. No comment is looked at more than twice.
 */
export const rootsOf = (comments: readonly FileComment[]): Map<string, string> => {
  const order = new Map(comments.map(({ name }, i) => [name, i]));
  const parents = new Map(comments.map(({ name, answers }) => [name, answers]));
  const roots = new Map<string, string>();
  const before = (a: string, b: string): string => ((order.get(b) ?? 0) < (order.get(a) ?? 0) ? b : a);

  for (const { name } of comments) {
    // The way up from this one, in the order it is gone.
    const path = new Map<string, number>();
    let next = name;
    let root = roots.get(next);
    while (root === undefined) {
      const met = path.get(next);
      if (met !== undefined) {
        root = [...path.keys()].slice(met).reduce(before);
        break;
      }
      path.set(next, path.size);
      const parent = parents.get(next);
      if (parent === undefined || !order.has(parent)) root = next;
      else {
        next = parent;
        root = roots.get(next);
      }
    }
    for (const member of path.keys()) roots.set(member, root);
  }
  return roots;
};
