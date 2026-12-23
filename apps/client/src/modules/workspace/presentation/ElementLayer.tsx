////////////////////////////////////////////////////////////////////////////////??PACKAGES
import { Fragment, useMemo } from 'react';
////////////////////////////////////////////////////////////////////////////////??CONTEXTS
import { useDocument, type EditorElement, type Page } from '../../document';
////////////////////////////////////////////////////////////////////////////////?USE-CASES
import { useEditor } from '../application/editorStore';
import { boundsOf } from '../application/elements';
import { kindOf, toolById } from '../application/registry';
////////////////////////////////////////////////////////////////////////////////////?HOOKS
import { useFontsLoaded } from './useFontsLoaded';
////////////////////////////////////////////////////////////////////////////////////?TYPES
import type { ElementEvents, RenderCtx, ResizeHandle } from '../application/contracts';
//////////////////////////////////////////////////////////////////////////////////??STYLES
import classes from './PageView.module.css';
////////////////////////////////////////////////////////////////////////////////////////??

const HANDLES: Record<ResizeHandle, [number, number]> = { nw: [0, 0], n: [0.5, 0], ne: [1, 0], e: [1, 0.5], se: [1, 1], s: [0.5, 1], sw: [0, 1], w: [0, 0.5] };

/** Something as small as this on the desk would lie under its handles altogether, with nothing left of it to drag it by. */
const SMALL = 20;
/** As flat as this, the handles over it and under it would lie on one another. */
const FLAT = 14;

/** Which handles it gets, by how large it is on the desk. */
const handlesFor = (width: number, height: number, inProportion: boolean | undefined): ResizeHandle[] => {
  if (width < SMALL && height < SMALL) return ['se'];
  if (inProportion) return ['nw', 'ne', 'se', 'sw'];
  if (height < FLAT) return ['w', 'se'];
  return width < FLAT ? ['n', 'se'] : (Object.keys(HANDLES) as ResizeHandle[]);
};

const ResizeHandles = ({ el, zoom, events }: { el: EditorElement; zoom: number; events: ElementEvents }) => {
  const box = boundsOf(el);
  if (!box) return null;
  return handlesFor(box.w * zoom, box.h * zoom, kindOf(el)?.inProportion).map(handle => {
    const [fx, fy] = HANDLES[handle];
    return (
      <div
        key={handle}
        className={classes.handle}
        data-handle={handle}
        style={{ left: (box.x + box.w * fx) * zoom, top: (box.y + box.h * fy) * zoom }}
        onPointerDown={event => events.resizePointerDown(event, el, handle)}
      />
    );
  });
};

const byId = <T extends { id: string }>(items: T[] = []): Record<string, T> => Object.fromEntries(items.map(item => [item.id, item]));

/** Every element of a page, each drawn by the context it belongs to. */
const ElementLayer = ({ page, elements, events }: { page: Page; elements: EditorElement[]; events: ElementEvents }) => {
  useFontsLoaded();
  const zoom = useEditor(s => s.zoom);
  const tool = useEditor(s => s.tool);
  const selectedIds = useEditor(s => s.selectedIds);
  const text = useDocument(s => s.pageText[page.id]);
  const arranges = toolById(tool)?.behaviour?.arranges;
  const lookup = useMemo(() => ({ linesById: byId(text?.lines), blocksById: byId(text?.blocks) }), [text]);

  return elements.map(el => {
    const kind = kindOf(el);
    if (!kind) return null;
    const selected = selectedIds.includes(el.id);
    const ctx: RenderCtx = { ...lookup, zoom, tool, page, selected, on: events };
    return (
      <Fragment key={el.id}>
        {kind.render(el, ctx)}
        {selected && (tool === 'select' || arranges?.includes(el.type)) && kind.resize && <ResizeHandles el={el} zoom={zoom} events={events} />}
      </Fragment>
    );
  });
};

export default ElementLayer;
