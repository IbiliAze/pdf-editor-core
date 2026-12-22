////////////////////////////////////////////////////////////////////////////////??CONTEXTS
import { openDocument, type EditorElement, type Line, type PageText } from '../../document';
import { editor, type ToolBehaviour } from '../../workspace';
////////////////////////////////////////////////////////////////////////////////?USE-CASES
import { startBlockEdit, startLineEdit } from './sessions';
////////////////////////////////////////////////////////////////////////////////////////??

const textOf = (pageId: string): PageText | undefined => openDocument.get().pageText[pageId];

const openBlock = (blockId: string, pageId: string, canvas: HTMLCanvasElement | null, pageWidth: number): boolean => {
  const text = textOf(pageId);
  const block = text?.blocks.find(candidate => candidate.id === blockId);
  if (!text || !block) return false;
  startBlockEdit(
    block,
    block.lineIds.flatMap(id => text.lines.filter(line => line.id === id)),
    canvas,
    pageWidth,
  );
  return true;
};

/** Opens a line to be typed in, or its paragraph when that is the tool in hand. */
export const openLine = (line: Line, canvas: HTMLCanvasElement | null, pageWidth: number, caretAt?: number): void => {
  if (editor.get().tool === 'editpara' && line.blockId && openBlock(line.blockId, line.pageId, canvas, pageWidth)) return;
  startLineEdit(line, canvas, pageWidth, caretAt);
};

const openEdit = (el: EditorElement, canvas: HTMLCanvasElement | null, pageWidth: number): boolean => {
  if (el.type === 'blockedit') return openBlock(el.blockId, el.pageId, canvas, pageWidth);
  if (el.type !== 'edit') return false;
  const line = textOf(el.pageId)?.lines.find(candidate => candidate.id === el.lineId);
  if (line) startLineEdit(line, canvas, pageWidth);
  return Boolean(line);
};

/** A press on text that was changed before opens it again. A press on anything else added goes no further. */
export const textTool: ToolBehaviour = {
  cursor: 'text',
  elementPointerDown: (el, { page, canvas, event }) => {
    if (openEdit(el, canvas, page.width)) {
      // Otherwise the browser moves the focus as well, and the editor that just opened closes at once.
      event.preventDefault();
      event.stopPropagation();
    }
    return true;
  },
};
