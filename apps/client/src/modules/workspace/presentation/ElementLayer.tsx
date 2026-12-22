////////////////////////////////////////////////////////////////////////////////??PACKAGES
import { Fragment, useMemo } from 'react';
////////////////////////////////////////////////////////////////////////////////??CONTEXTS
import { useDocument, type EditorElement, type Page } from '../../document';
////////////////////////////////////////////////////////////////////////////////?USE-CASES
import { useEditor } from '../application/editorStore';
import { boundsOf } from '../application/elements';
import { kindOf } from '../application/registry';
////////////////////////////////////////////////////////////////////////////////////?TYPES
import type { ElementEvents, RenderCtx, ResizeHandle } from '../application/contracts';
////////////////////////////////////////////////////////////////////////////////////////??

const HANDLES: Record<ResizeHandle, [number, number]> = { nw: [0, 0], n: [0.5, 0], ne: [1, 0], e: [1, 0.5], se: [1, 1], s: [0.5, 1], sw: [0, 1], w: [0, 0.5] };

const ResizeHandles = ({ el, zoom, events }: { el: EditorElement; zoom: number; events: ElementEvents }) => {
  const box = boundsOf(el);
  if (!box) return null;
  return (Object.entries(HANDLES) as [ResizeHandle, [number, number]][]).map(([handle, [fx, fy]]) => (
    <div
      key={handle}
      className={`resize-handle handle-${handle}`}
      style={{ left: (box.x + box.w * fx) * zoom, top: (box.y + box.h * fy) * zoom }}
      onPointerDown={event => events.resizePointerDown(event, el, handle)}
    />
  ));
};

const byId = <T extends { id: string }>(items: T[] = []): Record<string, T> => Object.fromEntries(items.map(item => [item.id, item]));

/** Every element of a page, each drawn by the context it belongs to. */
const ElementLayer = ({ page, elements, events }: { page: Page; elements: EditorElement[]; events: ElementEvents }) => {
  const zoom = useEditor(s => s.zoom);
  const tool = useEditor(s => s.tool);
  const selectedIds = useEditor(s => s.selectedIds);
  const text = useDocument(s => s.pageText[page.id]);
  const lookup = useMemo(() => ({ linesById: byId(text?.lines), blocksById: byId(text?.blocks) }), [text]);

  return elements.map(el => {
    const kind = kindOf(el);
    if (!kind) return null;
    const selected = selectedIds.includes(el.id);
    const ctx: RenderCtx = { ...lookup, zoom, tool, page, selected, on: events };
    return (
      <Fragment key={el.id}>
        {kind.render(el, ctx)}
        {selected && tool === 'select' && kind.resize && <ResizeHandles el={el} zoom={zoom} events={events} />}
      </Fragment>
    );
  });
};

export default ElementLayer;
