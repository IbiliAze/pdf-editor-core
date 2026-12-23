////////////////////////////////////////////////////////////////////////////////??PACKAGES
import { useMemo } from 'react';
////////////////////////////////////////////////////////////////////////////////??CONTEXTS
import { filePageOf, openDocument, useDocument, type Page } from '../../document';
import { COMMENTS_PANEL, commentName, giveName } from '../../markup';
import { editor } from '../../workspace';
////////////////////////////////////////////////////////////////////////////////?USE-CASES
import { answer, conversationsNow, readPageComments, reword, useReview, type Draft } from './comments';
//////////////////////////////////////////////////////////////////////////////////??DOMAIN
import type { Conversation, Remark } from '../domain/threads';
////////////////////////////////////////////////////////////////////////////////////////??

const isOf =
  ({ key, name }: Pick<Draft, 'key' | 'name'>) =>
  (draft: Draft): boolean =>
    draft.key === key && draft.name === name;

const withBefore = (draft: Draft): Draft => (draft.name === undefined ? draft : { ...draft, before: draft.text });

/** One box for each comment: to change something is to leave the answer that was begun, unless something was typed there. */
export const beginDraft = (draft: Draft): void =>
  useReview.setState(({ drafts }) =>
    drafts.some(isOf(draft))
      ? { chosen: draft.key }
      : { chosen: draft.key, drafts: [...drafts.filter(({ text, key }) => text.trim() || key !== draft.key), withBefore(draft)] },
  );

const changeDraft = (draft: Draft, change: Partial<Pick<Draft, 'text' | 'author'>>): void =>
  useReview.setState(({ drafts }) => ({ drafts: drafts.map(other => (isOf(draft)(other) ? { ...other, ...change } : other)) }));

export const typeDraft = (draft: Draft, text: string): void => changeDraft(draft, { text });
export const signDraft = (draft: Draft, author: string): void => changeDraft(draft, { author });

export const dropDraft = (draft: Draft): void => useReview.setState(({ drafts }) => ({ drafts: drafts.filter(other => !isOf(draft)(other)) }));

/** What gets other words by it: the comment, or an answer to it. */
const remarkOf = (conversation: Conversation, draft: Draft): Remark | undefined =>
  [conversation, ...conversation.replies].find(({ name }) => name === draft.name);

/** Whether it says something that is not there. The comment may have got other words since it was opened, or its old ones back. */
export const isNew = (conversation: Conversation, draft: Draft): boolean => {
  const text = draft.text.trim();
  return text !== '' && (draft.name === undefined || text !== remarkOf(conversation, draft)?.text.trim());
};

/** Keeps what was typed, signed with the name that was typed beside it. `isFinished` when somebody says so: then a name that was left empty is an answer as well. */
export const keepDraft = (conversation: Conversation, draft: Draft, isFinished = true): void => {
  const { author = '' } = draft;
  const text = draft.text.trim();
  if (!text) return;
  if (commentName() === null && (isFinished || author.trim())) giveName(author);
  const remark = remarkOf(conversation, draft);
  if (draft.name === undefined) answer(conversation, text);
  else if (remark && isNew(conversation, draft)) reword(conversation, remark, text);
  dropDraft(draft);
};

/** The comment that it is for. There is none when that is gone, or the answer that would get other words. */
const placeOf = (conversations: readonly Conversation[], draft: Draft): Conversation | undefined =>
  conversations.find(conversation => conversation.key === draft.key && (draft.name === undefined || remarkOf(conversation, draft)));

/** Whether somebody typed in it. A change that was only opened has the words that the comment had then. */
const isTyped = ({ text, before }: Draft): boolean => text.trim() !== '' && text.trim() !== before?.trim();

const isIn = (draft: Draft, page: Page): boolean => draft.key.startsWith(`${filePageOf(page)}/`);

/** What somebody would miss, and where it belongs. */
interface Unfinished {
  draft: Draft;
  place: Conversation | undefined;
  /** What it is for came with a page that was not read yet, so it is not known whether it is there. */
  isUnread: boolean;
}

const unfinishedOf = (
  drafts: readonly Draft[],
  conversations: readonly Conversation[],
  pages: readonly Page[],
  read: Readonly<Record<string, unknown>>,
): Unfinished[] =>
  drafts.flatMap(draft => {
    if (!draft.text.trim()) return [];
    const place = placeOf(conversations, draft);
    const isUnread = !place && pages.some(page => !(filePageOf(page) in read) && isIn(draft, page));
    const isMissed = place ? isNew(place, draft) : isUnread || isTyped(draft);
    return isMissed ? [{ draft, place, isUnread }] : [];
  });

const unfinishedNow = (): Unfinished[] => {
  const { drafts, read } = useReview.getState();
  return drafts.length ? unfinishedOf(drafts, conversationsNow(), openDocument.get().pages, read) : [];
};

/** Keeps every answer and every change that is still being typed. One that was only opened would put old words back. */
export const commitDrafts = (): void => {
  for (const { draft, place } of unfinishedNow()) if (place && isTyped(draft)) keepDraft(place, draft, false);
};

// What outlives the tab.

/** Null when there is nothing that somebody would miss. */
export const draftsNow = (): Draft[] | null => {
  const unfinished = unfinishedNow();
  return unfinished.length ? unfinished.map(({ draft }) => draft) : null;
};

/** Is told when something else is being typed. What is forgotten with its document was neither posted nor thrown away. */
export const onDrafts = (hear: () => void): (() => void) =>
  useReview.subscribe((now, then) => {
    if (now.drafts !== then.drafts && now !== useReview.getInitialState()) hear();
  });

const isDraft = (value: object): value is Draft => 'key' in value && 'text' in value;

/** As they were kept in the browser, where anything may have happened to them. */
const draftsIn = (kept: unknown): Draft[] => {
  if (!Array.isArray(kept)) return [];
  return kept.flatMap((item: Partial<Record<keyof Draft, unknown>> | null) => {
    const { key, name, text, before, author } = item ?? {};
    const draft = Object.fromEntries(Object.entries({ key, name, text, before, author }).filter(([, value]) => typeof value === 'string'));
    return isDraft(draft) && draft.text.trim() ? [draft] : [];
  });
};

/** Goes on with what was being typed when the document was open before, where it is seen. Nothing of it is posted. */
export const takeDraftsBack = async (kept: unknown): Promise<void> => {
  const drafts = draftsIn(kept);
  const last = drafts.at(-1);
  if (!last) return;
  useReview.setState({ drafts, chosen: last.key });
  editor.get().openPanel(COMMENTS_PANEL);
  // Somebody may download at once, and what it is for has to be known then.
  await Promise.all(
    openDocument
      .get()
      .pages.filter(page => drafts.some(draft => isIn(draft, page)))
      .map(readPageComments),
  );
};

/** What is for a comment that is no longer in the document. One that came with a page may only not have been read yet. */
export const useStrayDrafts = (conversations: readonly Conversation[]): Draft[] => {
  const pages = useDocument(s => s.pages);
  const { drafts, read } = useReview();
  return useMemo(
    () => unfinishedOf(drafts, conversations, pages, read).flatMap(({ draft, place, isUnread }) => (place || isUnread ? [] : [draft])),
    [conversations, pages, drafts, read],
  );
};
