////////////////////////////////////////////////////////////////////////////////??CONTEXTS
import type { DocumentParts } from '../../document/domain/parts';
import { signedThread, type Said, type StateGiven, type Thread } from '../../markup/domain/comments';
////////////////////////////////////////////////////////////////////////////////////////??

// What was said here to comments that came with a file. Those stay as they are: an answer is kept beside them. What is said
// about something that was added here is kept with that.

/** For one page of a file, by the names of its comments (`annotationNames`). */
export interface PageReview {
  /** What was answered to a comment here, and what became of it. */
  threads?: Readonly<Record<string, Thread>>;
  /** Other words for what one wrote oneself, in a file that was opened again. */
  texts?: Readonly<Record<string, { text: string; changed: number }>>;
  /** What was taken out here. What went with each of them is in `removedComments`, by which they are left out. */
  taken?: readonly string[];
}

/** By the page of the file (`filePageOf`): one that is there twice has the same comments both times. */
export type Review = Readonly<Record<string, PageReview>>;

declare module '../../document/domain/parts' {
  interface DocumentParts {
    review?: Review;
  }
}

/** Whether anything would be lost with it. */
export const hasWords = (said: (Thread & { text?: string }) | undefined): boolean =>
  Boolean(said?.text?.trim() || said?.replies?.length || said?.states?.length);

/** Whether something was said here to the comments of a page, but for those that were taken out. */
export const isAnswered = ({ threads = {}, texts = {} }: PageReview = {}, removed: readonly string[] = []): boolean =>
  [...Object.keys(texts), ...Object.keys(threads).filter(name => hasWords(threads[name]))].some(name => !removed.includes(name));

/** How many comments of the files something was said to, that were reworded, or that were taken out. One goes with all that was said to it, and is one. */
export const commentsTouched = ({ review = {}, removedComments = {} }: DocumentParts): number =>
  Object.entries(review).reduce((sum, [filePage, { threads = {}, texts = {}, taken = [] }]) => {
    const said = new Set([...Object.keys(texts), ...Object.keys(threads).filter(name => hasWords(threads[name]))]);
    for (const name of removedComments[filePage] ?? []) said.delete(name);
    return sum + said.size + taken.length;
  }, 0);

const withPage = (review: Review | undefined, filePage: string, update: (page: PageReview) => PageReview): Review => ({
  ...review,
  [filePage]: update(review?.[filePage] ?? {}),
});

export const changeThread = (review: Review | undefined, filePage: string, name: string, update: (thread: Thread) => Thread): Review =>
  withPage(review, filePage, page => ({ ...page, threads: { ...page.threads, [name]: update(page.threads?.[name] ?? {}) } }));

export const changeText = (review: Review | undefined, filePage: string, name: string, text: string, now: number): Review =>
  withPage(review, filePage, page => ({ ...page, texts: { ...page.texts, [name]: { text, changed: now } } }));

/** Keeps that a comment, or an answer, was taken out. `names` went with it, and may have been taken out by themselves before. */
export const takenOut = (review: Review | undefined, filePage: string, name: string, names: readonly string[]): Review =>
  withPage(review, filePage, page => ({ ...page, taken: [...(page.taken ?? []).filter(other => !names.includes(other)), name] }));

export const answered = <T extends Thread>(thread: T, reply: Said): T => ({ ...thread, replies: [...(thread.replies ?? []), reply] });
export const judged = <T extends Thread>(thread: T, state: StateGiven): T => ({ ...thread, states: [...(thread.states ?? []), state] });
export const reworded = <T extends Thread>(thread: T, name: string, text: string, now: number): T => ({
  ...thread,
  replies: (thread.replies ?? []).map(reply => (reply.name === name ? { ...reply, text, changed: now } : reply)),
});
export const withoutReply = <T extends Thread>(thread: T, name: string): T => ({
  ...thread,
  replies: (thread.replies ?? []).filter(reply => reply.name !== name),
});

/** What was written here without a name, with this one. */
export const signedReview = (review: Review, author: string): Review =>
  Object.fromEntries(
    Object.entries(review).map(([filePage, page]) => [
      filePage,
      page.threads
        ? { ...page, threads: Object.fromEntries(Object.entries(page.threads).map(([name, thread]) => [name, signedThread(thread, author)])) }
        : page,
    ]),
  );
