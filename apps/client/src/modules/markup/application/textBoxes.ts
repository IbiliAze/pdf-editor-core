////////////////////////////////////////////////////////////////////////////////??CONTEXTS
import { nid, openDocument, type Page, type Point } from '../../document';
import { addElement, editor, removeElements } from '../../workspace';
//////////////////////////////////////////////////////////////////////////////////??DOMAIN
import type { TextElement } from '../domain/elements';
////////////////////////////////////////////////////////////////////////////////////////??

const BOX_WIDTH = 240;

/** Opens a box that is there already, to be typed in. */
export const openTextBox = (id: number): void => editor.set({ session: { kind: 'element', id } });

export const placeTextBox = (page: Page, { x, y }: Point): void => {
  const { size, color, family, bold, italic } = editor.get().textStyle;
  const el: TextElement = { id: nid(), type: 'text', pageId: page.id, x, y, w: BOX_WIDTH, text: '', size, color, font: { family, bold, italic } };
  addElement(el);
  openTextBox(el.id);
};

export const typeInTextBox = (id: number, text: string): void => openDocument.get().updateElement(id, el => (el.type === 'text' ? { ...el, text } : el), true);

/** Ends the typing. A box with nothing in it goes: nobody could find it again. */
export const finishTextBox = (id: number): void => {
  editor.set({ session: null });
  const el = openDocument.get().elements.find(candidate => candidate.id === id);
  if (el?.type === 'text' && !el.text.trim()) removeElements([id]);
};
