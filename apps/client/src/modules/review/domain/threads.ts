////////////////////////////////////////////////////////////////////////////////??CONTEXTS
import {
  applyMatrix,
  filePageOf,
  normRect,
  removedCommentsOn,
  totalRotation,
  viewTransform,
  type DocumentParts,
  type EditorElement,
  type Page,
  type Rect,
} from '../../document/domain';
import { commentOf, type CommentState, type StateGiven, type Thread } from '../../markup/domain/comments';
import { NOTE_SIZE } from '../../markup/domain/elements';
//////////////////////////////////////////////////////////////////////////////////??DOMAIN
import { isChangeable, isListed, kindName, rootsOf, type FileComment, type FilePageComments } from './fileComments';
////////////////////////////////////////////////////////////////////////////////////////??

/** One thing that somebody said. */
export interface Remark {
  /** What it is called in its file, or will be. */
  name: string;
  author: string;
  text: string;
  at?: number;
  changed?: number;
  /** Written here, or by somebody of the same name in a file that was opened again: its words can be changed. */
  isOwn: boolean;
  /** It came with the file. */
  isFromFile: boolean;
}

/** A comment with what was said to it, wherever it came from. */
export interface Conversation extends Remark {
  /** Tells it from every other in the document. */
  key: string;
  pageId: string;
  kind: string;
  /** What was added here that it is said about. */
  elementId?: number;
  /** The page of the file that it came with. */
  filePage?: string;
  replies: readonly Remark[];
  state: CommentState;
  stateBy: string;
  /** Around what is marked, on the page as it is shown now, and each part of that. */
  box: Rect;
  areas: readonly Rect[];
  color?: string;
  isHidden: boolean;
  /** Nothing of it is drawn with the page, so it needs a sign that it is there. */
  needsIcon: boolean;
}

/** The states that end the talk about it. */
const SETTLED = new Set<CommentState>(['Completed', 'Cancelled', 'Rejected']);
export const isResolved = ({ state }: Pick<Conversation, 'state'>): boolean => SETTLED.has(state);

interface Timed {
  at?: number;
  changed?: number;
}

/** Oldest first. `toSorted` keeps the order of what is of one time, or of none. */
const byTime = <T extends Timed>(list: readonly T[]): T[] => list.toSorted((a, b) => (a.at ?? a.changed ?? 0) - (b.at ?? b.changed ?? 0));

const lastState = (states: readonly (Timed & { state?: CommentState; author?: string })[]): Pick<Conversation, 'state' | 'stateBy'> => {
  const last = states.toSorted((a, b) => (a.changed ?? a.at ?? 0) - (b.changed ?? b.at ?? 0)).at(-1);
  return { state: last?.state ?? 'None', stateBy: last?.author ?? '' };
};

const ownRemark = ({ name = '', text, author = '', at, changed }: Timed & { name?: string; text: string; author?: string }): Remark => ({
  name,
  text,
  author,
  at,
  changed,
  isOwn: true,
  isFromFile: false,
});

export const ownKey = (id: number): string => `own/${id}`;

const OWN_KINDS = { note: 'Note', highlight: 'Highlight', underline: 'Underline', strikeout: 'Strike-out' } as const;
const kindOfOwn = (el: EditorElement): string => (el.type === 'linemark' ? OWN_KINDS[el.kind] : OWN_KINDS[el.type as 'note' | 'highlight']);

/** The comments that were added here, in the order they were added. */
export const ownConversations = (elements: readonly EditorElement[], boxOf: (el: EditorElement) => Rect | null): Conversation[] =>
  elements.flatMap(el => {
    const comment = commentOf(el);
    const box = comment && boxOf(el);
    if (!comment || !box) return [];
    return [
      {
        ...ownRemark(comment),
        key: ownKey(el.id),
        pageId: el.pageId,
        kind: kindOfOwn(el),
        elementId: el.id,
        replies: byTime(comment.replies ?? []).map(ownRemark),
        ...lastState(comment.states ?? []),
        box,
        areas: el.type === 'linemark' ? el.rects : [box],
        isHidden: false,
        needsIcon: false,
      },
    ];
  });

/** Turns a box of the page's own coordinates into one of the page as it is shown. */
const shownBy = (page: Page, { view, unit }: FilePageComments): ((rect: FileComment['rect']) => Rect) => {
  const [x1, y1, x2, y2] = view;
  const matrix = viewTransform([x1, y1, x2, y2], totalRotation(page), unit);
  return ([left, foot, right, head]) => {
    const [ax, ay] = applyMatrix(matrix, left, foot);
    const [bx, by] = applyMatrix(matrix, right, head);
    return normRect({ x: ax, y: ay, w: bx - ax, h: by - ay });
  };
};

/** Each comment with everything that is said to it, itself included, by its name. */
const membersOf = (comments: readonly FileComment[]): Map<string, FileComment[]> => {
  const roots = rootsOf(comments);
  const members = new Map<string, FileComment[]>();
  for (const comment of comments) {
    const root = roots.get(comment.name) ?? comment.name;
    const known = members.get(root);
    if (known) known.push(comment);
    else members.set(root, [comment]);
  }
  return members;
};

/** Everything that goes with a comment when it is taken out: its answers, what became of it, and the parts it is made of. */
export const withAnswers = (comments: readonly FileComment[], name: string): string[] => [
  ...new Set([name, ...(membersOf(comments).get(name) ?? []).map(member => member.name)]),
];

/** An answer that is taken out by itself, with what somebody said has become of it. What was answered to it stays. */
export const withStates = (comments: readonly FileComment[], name: string): string[] => {
  const about = new Map<string, string[]>();
  for (const { name: state, answers, state: given } of comments) {
    if (given === undefined || answers === undefined) continue;
    const known = about.get(answers);
    if (known) known.push(state);
    else about.set(answers, [state]);
  }
  const gone = new Set([name]);
  // A set that grows while it is gone through is gone through to its new end.
  for (const each of gone) for (const state of about.get(each) ?? []) gone.add(state);
  return [...gone];
};

/** The comments that came with a page, with what was said to them here. `author` is the name that one signs with. */
export const fileConversations = (page: Page, read: FilePageComments, parts: DocumentParts, author: string | null): Conversation[] => {
  const filePage = filePageOf(page);
  const removed = new Set(removedCommentsOn(page, parts));
  const { threads = {}, texts = {} } = parts.review?.[filePage] ?? {};
  const shown = shownBy(page, read);
  const remark = (comment: FileComment): Remark => ({
    name: comment.name,
    author: comment.author,
    text: texts[comment.name]?.text ?? comment.text,
    at: comment.at ?? comment.changed,
    changed: texts[comment.name]?.changed ?? comment.changed,
    // One that is from nobody may be from anybody.
    isOwn: Boolean(author) && comment.author === author && isChangeable(comment),
    isFromFile: true,
  });

  return [...membersOf(read.comments)].flatMap(([name, members]) => {
    const root = members.find(member => member.name === name);
    if (!root || removed.has(name) || root.isOther || root.state !== undefined) return [];
    const kept = members.filter(member => member !== root && !removed.has(member.name) && !member.isPart && !member.isOther);
    const own: Thread = threads[name] ?? {};
    const replies = [...kept.filter(({ state }) => state === undefined).map(remark), ...(own.replies ?? []).map(ownRemark)];
    const said = remark(root);
    if (!isListed(root) && !said.text.trim() && !replies.length) return [];
    // What became of an answer is not what became of the comment.
    const aboutIt = new Set(withStates(members, name));
    const states: (FileComment | StateGiven)[] = [...kept.filter(member => member.state !== undefined && aboutIt.has(member.name)), ...(own.states ?? [])];
    return [
      {
        ...said,
        key: `${filePage}/${name}`,
        pageId: page.id,
        kind: kindName(root.subtype),
        filePage,
        replies: byTime(replies),
        ...lastState(states),
        box: shown(root.rect),
        areas: (root.areas ?? [root.rect]).map(shown),
        color: root.color,
        isHidden: root.isHidden ?? false,
        needsIcon: root.subtype === 'Text' && !root.hasLook && !root.isHidden,
      },
    ];
  });
};

/** From the head of the page to its foot, and what stands in one row from left to right. */
export const inPageOrder = (list: readonly Conversation[]): Conversation[] => {
  const row = ({ box }: Conversation): number => Math.round(box.y / (NOTE_SIZE / 2));
  return list.toSorted((a, b) => row(a) - row(b) || a.box.x - b.box.x);
};

export type Shown = 'all' | 'open' | 'resolved';

/** Everybody who said something, by name. */
export const peopleIn = (list: readonly Conversation[]): string[] =>
  [...new Set(list.flatMap(({ author, replies }) => [author, ...replies.map(reply => reply.author)]))].toSorted((a, b) => a.localeCompare(b));

export const isShown = (conversation: Conversation, shown: Shown, person: string | null): boolean => {
  if (shown !== 'all' && isResolved(conversation) !== (shown === 'resolved')) return false;
  return person === null || conversation.author === person || conversation.replies.some(({ author }) => author === person);
};
