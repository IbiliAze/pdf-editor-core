////////////////////////////////////////////////////////////////////////////////??PACKAGES
import { create } from 'zustand';
////////////////////////////////////////////////////////////////////////////////??CONTEXTS
import { nid, openDocument, sid, type EditorElement } from '../../document';
import { addElement, editor, pageInView } from '../../workspace';
//////////////////////////////////////////////////////////////////////////////////??DOMAIN
import { commentOf, isSilent, signedComment, takesComment, withComment, worded } from '../domain/comments';
import { NOTE_COLOR, NOTE_SIZE } from '../domain/elements';
////////////////////////////////////////////////////////////////////////////////////?INFRA
import { loadCommentName, saveCommentName } from '../infrastructure/commentName';
////////////////////////////////////////////////////////////////////////////////////////??

/** The panel that lists the comments. The context `review` brings it, and what is on a page leads to it. */
export const COMMENTS_PANEL = 'comments';

interface Commenting {
  /** The element whose comment is being written on its page. */
  writing: number | null;
  /** The mark that was drawn last, while its tool is still in hand: a comment on it is offered. */
  drawn: { id: number; tool: string } | null;
  /** The name that was given since this tab was opened. */
  name: string | null;
}

export const useCommenting = create<Commenting>()(() => ({ writing: null, drawn: null, name: null }));

/** Null until it was asked for. */
export const commentName = (): string | null => useCommenting.getState().name ?? loadCommentName();
export const useCommentName = (): string | null => useCommenting(s => s.name) ?? loadCommentName();

const listeners = new Set<(name: string) => void>();
/** Hears the name that somebody gives, to sign what they wrote elsewhere without one. */
export const onNamed = (listener: (name: string) => void): void => void listeners.add(listener);

/** Signs with this name from now on, and what was written in this document without one. It may be empty. */
export const giveName = (given: string): void => {
  const name = given.trim();
  saveCommentName(name);
  useCommenting.setState({ name });
  if (!name) return;
  const signed = (el: EditorElement): EditorElement => {
    const comment = commentOf(el);
    return comment ? withComment(el, signedComment(comment, name)) : el;
  };
  openDocument.get().setNow(s => ({ ...s, elements: s.elements.map(signed) }));
  for (const listener of listeners) listener(name);
};

/** What somebody writes now is signed and dated with. */
export const saidNow = (): { name: string; author: string; now: number } => ({ name: sid('comment'), author: commentName() ?? '', now: Date.now() });

export const startWriting = (id: number): void => useCommenting.setState({ writing: id, drawn: null });

/** All that is written while a comment is open is one step to undo. */
export const writeComment = (id: number, text: string): void =>
  openDocument.get().updateElement(id, el => withComment(el, worded(commentOf(el), text, saidNow())), true);

/** Closes the paper. A mark that nothing was said about is a mark and no more. */
export const finishWriting = (id: number): void => {
  if (useCommenting.getState().writing === id) useCommenting.setState({ writing: null });
  const el = openDocument.get().elements.find(other => other.id === id);
  if (el && el.type !== 'note' && commentOf(el) && isSilent(commentOf(el))) {
    openDocument.get().updateElement(id, other => withComment(other, undefined), true);
  }
};

/** Offers a comment on a mark that was just drawn. */
export const offerComment = ({ id }: EditorElement): void => useCommenting.setState({ drawn: { id, tool: editor.get().tool } });

/** The one mark or note that is selected, if it is one and no more. */
export const selectedToComment = (): EditorElement | undefined => {
  const { selectedIds } = editor.get();
  const el = selectedIds.length === 1 ? openDocument.get().elements.find(({ id }) => id === selectedIds[0]) : undefined;
  return el && takesComment(el) ? el : undefined;
};

/** Puts a note in the middle of the page that somebody is looking at, and opens it to be written. */
export const commentOnPage = (): void => {
  const seen = pageInView();
  if (!seen) return;
  editor.get().setTool('select');
  const id = nid();
  const { x, y } = seen.middle;
  addElement({ id, type: 'note', pageId: seen.page.id, x: Math.max(0, x - NOTE_SIZE / 2), y: Math.max(0, y - NOTE_SIZE / 2), text: '', color: NOTE_COLOR });
  startWriting(id);
};
