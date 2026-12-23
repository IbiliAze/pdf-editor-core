////////////////////////////////////////////////////////////////////////////////??PACKAGES
import { useMemo } from 'react';
import { create } from 'zustand';
////////////////////////////////////////////////////////////////////////////////??CONTEXTS
import { filePageOf, openDocument, removedCommentsOn, useDocument, type EditorElement, type Page } from '../../document';
import { COMMENTS_PANEL, commentName, commentOf, saidNow, useCommentName, withComment, worded, type CommentState, type Thread } from '../../markup';
import { boundsOf, editor, removeElements } from '../../workspace';
//////////////////////////////////////////////////////////////////////////////////??DOMAIN
import type { FilePageComments } from '../domain/fileComments';
import { answered, changeText, changeThread, judged, reworded, signedReview, takenOut, withoutReply } from '../domain/review';
import {
  fileConversations,
  inPageOrder,
  ownConversations,
  ownKey,
  withAnswers,
  withStates,
  type Conversation,
  type Remark,
  type Shown,
} from '../domain/threads';
////////////////////////////////////////////////////////////////////////////////////?INFRA
import { readComments } from '../infrastructure/readComments';
import { coveredComments, redactedPages } from '../infrastructure/redacted';
////////////////////////////////////////////////////////////////////////////////////////??

/** What is being typed in the list. `name` is of what gets other words; without one it is an answer. */
export interface Draft {
  key: string;
  name?: string;
  text: string;
  /** What it said when it was opened, where it gets other words. */
  before?: string;
  /** What was typed beside it as the name to sign with. */
  author?: string;
}

interface ReviewView {
  /** What came with each page of a file, as far as it was read. */
  read: Readonly<Record<string, FilePageComments>>;
  isReading: boolean;
  shown: Shown;
  person: string | null;
  chosen: string | null;
  /** Somebody came here with a command, or from the page: the focus goes along. */
  wantsFocus: boolean;
  /** One for each comment at the most, so that nothing is lost that was typed elsewhere. */
  drafts: readonly Draft[];
}

/** How the comments are shown. What they are is in the document. */
export const useReview = create<ReviewView>()(() => ({ read: {}, isReading: false, shown: 'all', person: null, chosen: null, wantsFocus: false, drafts: [] }));

export const forgetComments = (): void => {
  last = null;
  useReview.setState(useReview.getInitialState(), true);
};

// Reading.

const NOTHING: FilePageComments = { comments: [], view: [0, 0, 0, 0], unit: 1 };

/** Reads the comments of one page. A page that cannot be read has none. */
const readOne = async (page: Page): Promise<Record<string, FilePageComments>> => {
  const { source } = page;
  const pdfjs = source.kind === 'pdf' ? openDocument.get().sources[source.docId]?.pdfjs : undefined;
  if (source.kind !== 'pdf' || !pdfjs) return {};
  const read = await readComments(pdfjs, source.pageIndex).catch(() => NOTHING);
  // Another document may have been opened meanwhile.
  return openDocument.get().sources[source.docId]?.pdfjs === pdfjs ? { [filePageOf(page)]: read } : {};
};

const unread = (): Page[] => {
  const { read } = useReview.getState();
  const known = new Set(Object.keys(read));
  return openDocument.get().pages.filter(page => {
    const filePage = filePageOf(page);
    if (!filePage || known.has(filePage)) return false;
    known.add(filePage);
    return true;
  });
};

const keep = (found: Record<string, FilePageComments>): void => {
  if (Object.keys(found).length) useReview.setState(({ read }) => ({ read: { ...read, ...found } }));
};

export const readPageComments = async (page: Page): Promise<void> => {
  if (!(filePageOf(page) in useReview.getState().read)) keep(await readOne(page));
};

/** So many pages at a time are put in the list, which is made anew each time. */
const AT_ONCE = 25;
let reading: Promise<void> | null = null;

const readThem = async (): Promise<void> => {
  if (!unread().length) return;
  useReview.setState({ isReading: true });
  // Pages may be added while others are read, and another document may be opened.
  for (let pages = unread(); pages.length; pages = unread()) {
    const found: Record<string, FilePageComments> = {};
    for (const page of pages.slice(0, AT_ONCE)) Object.assign(found, await readOne(page));
    // Nothing was found of any: they belong to a document that is gone.
    if (!Object.keys(found).length && unread().some(page => pages.slice(0, AT_ONCE).includes(page))) break;
    keep(found);
  }
  useReview.setState({ isReading: false });
};

/** Reads the comments of every page that was not read yet. */
export const readAllComments = (): Promise<void> => {
  reading ??= readThem().finally(() => {
    reading = null;
  });
  return reading;
};

// The list.

/** What comes with a page, and what was added to it here. */
export const useConversations = (): Conversation[] => {
  const pages = useDocument(s => s.pages);
  const elements = useDocument(s => s.elements);
  const parts = useDocument(s => s.parts);
  const read = useReview(s => s.read);
  const name = useCommentName();
  return useMemo(() => conversationsOf({ pages, elements, parts }, read, name), [pages, elements, parts, read, name]);
};

export const conversationsOf = (
  { pages, elements, parts }: Pick<ReturnType<typeof openDocument.get>, 'pages' | 'elements' | 'parts'>,
  read: ReviewView['read'],
  name: string | null,
): Conversation[] => {
  const own = new Map<string, Conversation[]>(pages.map(({ id }) => [id, []]));
  for (const conversation of ownConversations(elements, boundsOf)) own.get(conversation.pageId)?.push(conversation);
  return pages.flatMap(page => {
    const known = read[filePageOf(page)];
    return inPageOrder([...(known ? fileConversations(page, known, parts, name) : []), ...(own.get(page.id) ?? [])]);
  });
};

let last: { of: readonly unknown[]; list: Conversation[] } | null = null;

/** The same list for as long as nothing in it is another. It is asked for with every letter that is typed, and a file may have thousands. */
export const conversationsNow = (): Conversation[] => {
  const { pages, elements, parts } = openDocument.get();
  const { read } = useReview.getState();
  const name = commentName();
  const of = [pages, elements, parts, read, name];
  if (!last || of.some((part, i) => part !== last?.of[i])) last = { of, list: conversationsOf({ pages, elements, parts }, read, name) };
  return last.list;
};

/** What a redaction takes from the file: the pages that leave as a picture, and what was said here that lies under one. */
export const useRedactions = (): { pages: ReadonlySet<string>; covered: ReadonlySet<number> } => {
  const pages = useDocument(s => s.pages);
  const elements = useDocument(s => s.elements);
  return useMemo(() => ({ pages: redactedPages({ pages, elements }), covered: coveredComments({ pages, elements }) }), [pages, elements]);
};

/** Room over what is gone to. */
const HEADROOM = 40;

/** Brings what it is about into view. What was added here is selected as well, so that it can be moved or removed. */
export const goTo = ({ key, pageId, box, elementId }: Conversation): void => {
  useReview.setState({ chosen: key });
  editor.set({ selectedIds: elementId === undefined ? [] : [elementId] });
  editor.get().showPage(pageId, Math.max(0, box.y - HEADROOM));
};

/** Shows it in the list, where something is hidden as little as may be. */
export const showInList = (key: string): void => {
  editor.get().openPanel(COMMENTS_PANEL);
  useReview.setState({ chosen: key, wantsFocus: true, shown: 'all', person: null });
};

export const showComments = (): void => {
  editor.get().openPanel(COMMENTS_PANEL);
  useReview.setState({ wantsFocus: true });
};

/** The comment of the one thing that is selected. */
export const selectedKey = (): string | null => {
  const { selectedIds } = editor.get();
  const el = selectedIds.length === 1 ? openDocument.get().elements.find(({ id }) => id === selectedIds[0]) : undefined;
  return el && commentOf(el) ? ownKey(el.id) : null;
};

// What is said.

const changeElement = (id: number, update: (el: EditorElement) => EditorElement): void => openDocument.get().updateElement(id, update);

const changeOwnThread =
  (update: (thread: Thread) => Thread) =>
  (el: EditorElement): EditorElement => {
    const comment = commentOf(el);
    return comment ? withComment(el, { ...comment, ...update(comment) }) : el;
  };

/** Adds to what was said, or changes it, beside the comment that it is about. */
const changeThreadOf = ({ elementId, filePage, name }: Conversation, update: (thread: Thread) => Thread): void => {
  const { parts, setParts } = openDocument.get();
  if (elementId !== undefined) changeElement(elementId, changeOwnThread(update));
  else if (filePage) setParts({ review: changeThread(parts.review, filePage, name, update) });
};

export const answer = (conversation: Conversation, text: string): void => {
  const { name, author, now } = saidNow();
  changeThreadOf(conversation, thread => answered(thread, { name, text, at: now, ...(author ? { author } : {}) }));
};

/** Says what has become of a comment. It says so beside the comment, which stays as it was written. */
export const judge = (conversation: Conversation, state: CommentState): void => {
  const { name, author, now } = saidNow();
  changeThreadOf(conversation, thread => judged(thread, { name, state, at: now, ...(author ? { author } : {}) }));
};

export const reword = (conversation: Conversation, remark: Remark, text: string): void => {
  const { parts, setParts } = openDocument.get();
  const said = saidNow();
  const { elementId, filePage } = conversation;
  if (remark.isFromFile) {
    if (filePage) setParts({ review: changeText(parts.review, filePage, remark.name, text, said.now) });
  } else if (elementId !== undefined && remark.name === conversation.name) {
    changeElement(elementId, el => withComment(el, worded(commentOf(el), text, said)));
  } else changeThreadOf(conversation, thread => reworded(thread, remark.name, text, said.now));
};

const takeOut = (filePage: string, name: string, names: readonly string[]): void => {
  const { parts, pages, setParts } = openDocument.get();
  const page = pages.find(other => filePageOf(other) === filePage);
  const gone = page ? removedCommentsOn(page, parts) : [];
  setParts({
    removedComments: { ...parts.removedComments, [filePage]: [...new Set([...gone, ...names])] },
    review: takenOut(parts.review, filePage, name, names),
  });
};

/** Takes a comment out with everything that was said to it. A mark that was drawn here stays, without a comment. */
export const removeConversation = ({ elementId, filePage, name }: Conversation): void => {
  useReview.setState({ chosen: null });
  if (elementId !== undefined) {
    const el = openDocument.get().elements.find(({ id }) => id === elementId);
    if (el?.type === 'note') removeElements([elementId]);
    else changeElement(elementId, other => withComment(other, undefined));
  } else if (filePage) takeOut(filePage, name, withAnswers(useReview.getState().read[filePage]?.comments ?? [], name));
};

export const removeReply = (conversation: Conversation, { name, isFromFile }: Remark): void => {
  const { filePage } = conversation;
  if (!isFromFile) changeThreadOf(conversation, thread => withoutReply(thread, name));
  else if (filePage) takeOut(filePage, name, withStates(useReview.getState().read[filePage]?.comments ?? [], name));
};

/** Signs what was answered to the file's comments without a name. */
export const signAnswers = (name: string): void => {
  const { parts, setNow } = openDocument.get();
  const { review } = parts;
  if (review) setNow(s => ({ ...s, parts: { ...s.parts, review: signedReview(review, name) } }));
};
