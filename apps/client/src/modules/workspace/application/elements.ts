////////////////////////////////////////////////////////////////////////////////??CONTEXTS
import { blocksByIdOf, linesByIdOf, nid, openDocument, type EditorElement, type Rect } from '../../document';
////////////////////////////////////////////////////////////////////////////////?USE-CASES
import { AT_REST, editor } from './editorStore';
import { kindOf, sessionKindOf } from './registry';
////////////////////////////////////////////////////////////////////////////////////?TYPES
import type { TextLookup } from './contracts';
////////////////////////////////////////////////////////////////////////////////////////??

/** Ends whatever is being typed and keeps it. */
export const commitSession = (): void => {
  const { session } = editor.get();
  if (!session) return;
  const kind = sessionKindOf(session);
  if (kind) kind.commit(session);
  else editor.set({ session: null });
};

export const addElement = (el: EditorElement, { select = true }: { select?: boolean } = {}): void => {
  openDocument.get().commit(s => ({ ...s, elements: [...s.elements, el] }));
  if (select) editor.set({ selectedIds: [el.id] });
};

/** Several at once are one step to undo. */
export const addElements = (added: EditorElement[]): void => {
  if (added.length) openDocument.get().commit(s => ({ ...s, elements: [...s.elements, ...added] }));
};

export const removeElements = (ids: readonly number[]): void => {
  const gone = new Set(ids);
  openDocument.get().commit(s => {
    const elements = s.elements.filter(el => !gone.has(el.id));
    return elements.length === s.elements.length ? s : { ...s, elements };
  });
  editor.set(s => ({ selectedIds: s.selectedIds.filter(id => !gone.has(id)) }));
};

export const deleteSelected = (): void => removeElements(editor.get().selectedIds);

export const duplicateSelected = (): void => {
  const ids = new Set(editor.get().selectedIds);
  const copies = openDocument.get().elements.flatMap(el => {
    const moved = ids.has(el.id) ? kindOf(el)?.move?.(el, 12, 12) : undefined;
    return moved ? [{ ...moved, id: nid() }] : [];
  });
  if (!copies.length) return;
  addElements(copies);
  editor.set({ selectedIds: copies.map(copy => copy.id) });
};

export const nudgeSelected = (dx: number, dy: number): void => {
  const ids = new Set(editor.get().selectedIds);
  if (!ids.size) return;
  openDocument.get().commit(s => ({ ...s, elements: s.elements.map(el => (ids.has(el.id) ? (kindOf(el)?.move?.(el, dx, dy) ?? el) : el)) }));
};

export const undo = (): void => {
  if (openDocument.get().undo()) editor.set(AT_REST);
};

export const redo = (): void => {
  if (openDocument.get().redo()) editor.set(AT_REST);
};

const lookupOn = (pageId: string): TextLookup => {
  const text = openDocument.get().pageText[pageId];
  const pageText = text ? { [pageId]: text } : {};
  return { linesById: linesByIdOf(pageText), blocksById: blocksByIdOf(pageText) };
};

/** Where an element is on its page, as shown. */
export const boundsOf = (el: EditorElement): Rect | null => kindOf(el)?.bounds?.(el, lookupOn(el.pageId)) ?? null;
