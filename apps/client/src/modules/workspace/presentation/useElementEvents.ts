////////////////////////////////////////////////////////////////////////////////??PACKAGES
import { useMemo, type RefObject } from 'react';
////////////////////////////////////////////////////////////////////////////////??CONTEXTS
import { openDocument, type Page } from '../../document';
////////////////////////////////////////////////////////////////////////////////?USE-CASES
import { beginMove, beginResize } from '../application/drag';
import { editor } from '../application/editorStore';
import { kindOf, toolById } from '../application/registry';
////////////////////////////////////////////////////////////////////////////////////?TYPES
import type { ElementEvents } from '../application/contracts';
////////////////////////////////////////////////////////////////////////////////////////??

/** What a press on an element does: it is the tool's to say first, and with the select tool it selects and drags. */
export const useElementEvents = (page: Page, canvasRef: RefObject<HTMLCanvasElement | null>): ElementEvents =>
  useMemo(
    () => ({
      pointerDown: (event, el) => {
        const { tool, selectedIds } = editor.get();
        const behaviour = toolById(tool)?.behaviour;
        if (behaviour?.elementPointerDown?.(el, { page, canvas: canvasRef.current, event })) return;
        if (tool !== 'select' && !behaviour?.arranges?.includes(el.type)) return;
        event.stopPropagation();
        const already = selectedIds.includes(el.id);
        const additive = event.shiftKey || event.metaKey || event.ctrlKey;
        const ids = additive ? (already ? selectedIds.filter(id => id !== el.id) : [...selectedIds, el.id]) : already ? selectedIds : [el.id];
        editor.set({ selectedIds: ids });
        if (kindOf(el)?.pinned) return;
        const movable = openDocument.get().elements.filter(other => ids.includes(other.id) && !kindOf(other)?.pinned);
        beginMove(
          event,
          movable.map(other => other.id),
        );
      },
      doubleClick: (_event, el) => {
        const open = kindOf(el)?.open;
        if (!open) return;
        editor.set({ selectedIds: [el.id] });
        open(el);
      },
      resizePointerDown: (event, el, handle) => {
        event.stopPropagation();
        editor.set({ selectedIds: [el.id] });
        beginResize(event, el, handle);
      },
    }),
    [page, canvasRef],
  );
