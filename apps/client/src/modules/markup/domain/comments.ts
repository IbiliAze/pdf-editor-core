////////////////////////////////////////////////////////////////////////////////??CONTEXTS
import type { EditorElement } from '../../document/domain';
////////////////////////////////////////////////////////////////////////////////////////??

/** What became of a comment: the states that a review has by the standard (ISO 32000-1, table 174). */
export type CommentState = 'None' | 'Accepted' | 'Rejected' | 'Cancelled' | 'Completed';

/** What somebody said, and when, as `Date.now` tells it. */
export interface Said {
  /** What it is called in a file. No other comment is called that. */
  name: string;
  text: string;
  /** Not there when whoever wrote it gave no name. */
  author?: string;
  at: number;
  changed?: number;
}

/** What somebody said has become of a comment. */
export interface StateGiven {
  name: string;
  state: CommentState;
  author?: string;
  at: number;
}

/** What was said to a comment, oldest first. */
export interface Thread {
  replies?: readonly Said[];
  states?: readonly StateGiven[];
}

/** What is said about a place on a page. One that nothing was written in yet has no name and no time. */
export interface Comment extends Thread, Partial<Omit<Said, 'text'>> {
  text: string;
}

/** What is said with an element or about it: a note is a comment, and a mark may have one. */
export const commentOf = (el: EditorElement): Comment | undefined => {
  if (el.type === 'note') return el;
  return el.type === 'highlight' || el.type === 'linemark' ? el.comment : undefined;
};

export const takesComment = (el: EditorElement): boolean => el.type === 'note' || el.type === 'highlight' || el.type === 'linemark';

/** The element with another comment, or with none. A note is never without one. */
export const withComment = (el: EditorElement, comment: Comment | undefined): EditorElement => {
  if (el.type === 'note') return { ...el, ...comment };
  if (el.type !== 'highlight' && el.type !== 'linemark') return el;
  const { comment: _before, ...bare } = el;
  return comment ? { ...bare, comment } : bare;
};

/** The comment with these words. The first words give it its name and its time, and whose it is. */
export const worded = (comment: Comment | undefined, text: string, { name, author, now }: { name: string; author: string; now: number }): Comment => {
  if (comment?.at !== undefined) return { ...comment, text, changed: now };
  return { ...comment, text, name: comment?.name ?? name, at: now, ...(author ? { author } : {}) };
};

/** What is said about something else in the same words: another comment, which nobody has answered. */
export const copiedComment = (comment: Comment | undefined, name: string): Comment | undefined =>
  comment && { ...comment, name, replies: undefined, states: undefined };

/** Whether nothing is said in it, by anybody. */
export const isSilent = (comment: Comment | undefined): boolean => !comment?.text.trim() && !comment?.replies?.length;

const signedBy = <T extends { author?: string }>(author: string, said: T): T => (said.author ? said : { ...said, author });

/** What was written without a name, with this one. What has a name keeps it. */
export const signedThread = <T extends Thread>(thread: T, author: string): T => ({
  ...thread,
  ...(thread.replies ? { replies: thread.replies.map(reply => signedBy(author, reply)) } : {}),
  ...(thread.states ? { states: thread.states.map(state => signedBy(author, state)) } : {}),
});

export const signedComment = (comment: Comment, author: string): Comment =>
  signedThread(comment.at === undefined ? comment : signedBy(author, comment), author);
