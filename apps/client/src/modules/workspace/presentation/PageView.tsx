////////////////////////////////////////////////////////////////////////////////??PACKAGES
import { useEffect, useRef } from 'react';
////////////////////////////////////////////////////////////////////////////////??CONTEXTS
import { useDocument, usePageElements, type EditorElement, type Page } from '../../document';
////////////////////////////////////////////////////////////////////////////////?USE-CASES
import { useEditor } from '../application/editorStore';
import { pagePointerDown, pagePointerMove, pagePointerUp } from '../application/pointer';
import { kindOf, registry, toolById } from '../application/registry';
////////////////////////////////////////////////////////////////////////////////////?HOOKS
import { useElementEvents } from './useElementEvents';
import { usePageCanvas } from './usePageCanvas';
////////////////////////////////////////////////////////////////////////////////////?TYPES
import type { ElementEvents } from '../application/contracts';
//////////////////////////////////////////////////////////////////////////////??COMPONENTS
import ElementLayer from './ElementLayer';
////////////////////////////////////////////////////////////////////////////////////////??

const NO_EVENTS: ElementEvents = { pointerDown: () => undefined, doubleClick: () => undefined, resizePointerDown: () => undefined };

/** What is being drawn, before the pointer is let go. */
const LivePreview = ({ el, page, zoom }: { el: EditorElement; page: Page; zoom: number }) => (
  <div className="live-preview">{kindOf(el)?.render(el, { zoom, tool: 'select', page, selected: false, linesById: {}, blocksById: {}, on: NO_EVENTS })}</div>
);

/** One page: its picture, and over it everything that was added and whatever the contexts lay over a page. */
const PageView = ({ page, index }: { page: Page; index: number }) => {
  const zoom = useEditor(s => s.zoom);
  const tool = useEditor(s => s.tool);
  const live = useEditor(s => (s.liveDraw?.pageId === page.id ? s.liveDraw : null));
  const marquee = useEditor(s => (s.activePageId === page.id ? s.marquee : null));
  const isRead = useDocument(s => Boolean(s.pageText[page.id]));
  const elements = usePageElements(page.id);
  const shellRef = useRef<HTMLDivElement>(null);
  const canvasRef = usePageCanvas(page, zoom);
  const events = useElementEvents(page, canvasRef);

  // A page is read the first time it comes near the window.
  useEffect(() => {
    const shell = shellRef.current;
    if (!shell || isRead) return;
    const observer = new IntersectionObserver(
      entries => {
        if (!entries.some(entry => entry.isIntersecting)) return;
        void useDocument.getState().ensurePageText(page.id);
        observer.disconnect();
      },
      { rootMargin: '400px' },
    );
    observer.observe(shell);
    return () => observer.disconnect();
  }, [page.id, isRead]);

  const size = { width: page.width * zoom, height: page.height * zoom };

  return (
    <div className="page-shell" ref={shellRef} data-page-id={page.id}>
      <div className="page-label">Page {index + 1}</div>
      <div className="page-wrap" style={size}>
        <canvas ref={canvasRef} style={size} />
        <div
          className={`overlay tool-${tool}`}
          style={{ cursor: toolById(tool)?.behaviour?.cursor }}
          onPointerDown={event => pagePointerDown(event, page, canvasRef.current)}
          onPointerMove={event => pagePointerMove(event, page, canvasRef.current)}
          onPointerUp={event => pagePointerUp(event, page, canvasRef.current)}
          onPointerLeave={event => pagePointerUp(event, page, canvasRef.current)}
        >
          <ElementLayer page={page} elements={elements} events={events} />
          {registry().pageLayers.map(({ name, Component }) => (
            <Component key={name} page={page} index={index} elements={elements} canvasRef={canvasRef} />
          ))}
          {live && <LivePreview el={live} page={page} zoom={zoom} />}
          {marquee && <div className="marquee" style={{ left: marquee.x * zoom, top: marquee.y * zoom, width: marquee.w * zoom, height: marquee.h * zoom }} />}
        </div>
      </div>
    </div>
  );
};

export default PageView;
