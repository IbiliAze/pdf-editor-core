////////////////////////////////////////////////////////////////////////////////??CONTEXTS
import { openDocument, windowOf, type EditorElement, type Line, type PageText, type Rect } from '../../document';
import { editor, type ToolBehaviour } from '../../workspace';
////////////////////////////////////////////////////////////////////////////////?USE-CASES
import { startBlockEdit, startLineEdit } from './sessions';
////////////////////////////////////////////////////////////////////////////////////////??

const textOf = (pageId: string): PageText | undefined => openDocument.get().pageText[pageId];

const openBlock = (blockId: string, pageId: string, canvas: HTMLCanvasElement | null, shown: Rect): boolean => {
  const text = textOf(pageId);
  const block = text?.blocks.find(candidate => candidate.id === blockId);
  if (!text || !block) return false;
  startBlockEdit(
    block,
    block.lineIds.flatMap(id => text.lines.filter(line => line.id === id)),
    canvas,
    shown,
  );
  return true;
};

/** Opens a line to be typed in, or its paragraph when that is the tool in hand. */
export const openLine = (line: Line, canvas: HTMLCanvasElement | null, shown: Rect, caretAt?: number): void => {
  if (editor.get().tool === 'editpara' && line.blockId && openBlock(line.blockId, line.pageId, canvas, shown)) return;
  startLineEdit(line, canvas, shown, caretAt);
};

const openEdit = (el: EditorElement, canvas: HTMLCanvasElement | null, shown: Rect): boolean => {
  if (el.type === 'blockedit') return openBlock(el.blockId, el.pageId, canvas, shown);
  if (el.type !== 'edit') return false;
  const line = textOf(el.pageId)?.lines.find(candidate => candidate.id === el.lineId);
  if (line) startLineEdit(line, canvas, shown);
  return Boolean(line);
};

/** A press on text that was changed before opens it again. A press on anything else added goes no further. */
export const textTool: ToolBehaviour = {
  cursor: 'text',
  elementPointerDown: (el, { page, canvas, event }) => {
    if (openEdit(el, canvas, windowOf(page))) {
      // Otherwise the browser moves the focus as well, and the editor that just opened closes at once.
      event.preventDefault();
      event.stopPropagation();
    }
    return true;
  },
};
