////////////////////////////////////////////////////////////////////////////////??PACKAGES
import { Loader } from '@mantine/core';
import { useEffect, useImperativeHandle, useLayoutEffect, useRef, useState, type DragEvent, type Ref } from 'react';
////////////////////////////////////////////////////////////////////////////////??CONTEXTS
import { useDocument } from '../../document';
////////////////////////////////////////////////////////////////////////////////?USE-CASES
import { editor, useEditor } from '../application/editorStore';
import { pageInView, shownPart, showsWhole } from '../application/view';
//////////////////////////////////////////////////////////////////////////////////??STYLES
import glass from '../../../theme/glass.module.css';
import classes from './Desk.module.css';
//////////////////////////////////////////////////////////////////////////////??COMPONENTS
import PageView from './PageView';
import Welcome from './Welcome';
////////////////////////////////////////////////////////////////////////////////////////??

/** The space beside a page that is fitted to the desk. */
const GUTTERS = 48;
/** While the desk changes its width, as when a panel opens, a fitted page is drawn again once and not with every frame. */
const SETTLED_MS = 120;

/** What is left to see above a place on a page that is brought into view, in px. */
const ABOVE = 24;

/** How far down in what is shown of a page a place on it is, in px. A place that its window hides is at its beginning. */
const depthIn = (shell: HTMLElement, top: number): number => {
  const { top: start, height } = shell.getBoundingClientRect();
  // The layer over a page is the whole page also when a part of it is shown.
  const depth = (shell.querySelector('[data-tool]')?.getBoundingClientRect().top ?? start) + top - start;
  return depth < height ? Math.max(0, depth - ABOVE) : 0;
};

export interface DeskHandle {
  /** How wide a page can be shown, in px. */
  room: () => number;
}

/** What the pages lie on, one under another, and what is there before a document is. A PDF can be dropped on either. */
const Desk = ({ ref, onOpen, onPick }: { ref: Ref<DeskHandle>; onOpen: (file: File) => void; onPick: () => void }) => {
  const pages = useDocument(s => s.pages);
  const documentId = useDocument(s => s.documentId);
  const loading = useDocument(s => s.loading);
  const fitMode = useEditor(s => s.fitMode);
  const sheetOpen = useEditor(s => s.panel !== null);
  const [dropping, setDropping] = useState(false);
  const desk = useRef<HTMLElement>(null);
  const firstWidth = useEditor(s => (pages[0] ? shownPart(pages[0], s.tool).w : 0));

  const room = () => (desk.current?.clientWidth ?? 0) - GUTTERS;
  useImperativeHandle(ref, () => ({ room }));

  const onDrop = (event: DragEvent) => {
    event.preventDefault();
    setDropping(false);
    const [file] = event.dataTransfer.files;
    if (!file) return;
    if (/\.pdf$/i.test(file.name)) onOpen(file);
    else editor.get().notify('error', 'Only PDF files can be opened here. Choose a file that ends in .pdf.');
  };

  useLayoutEffect(() => {
    if (fitMode !== 'width' || !desk.current || !firstWidth) return;
    const fit = () => {
      if (room() > 0) editor.set({ zoom: Math.max(0.1, room() / firstWidth) });
    };
    fit();
    let settling: ReturnType<typeof setTimeout>;
    const observer = new ResizeObserver(() => {
      clearTimeout(settling);
      settling = setTimeout(fit, SETTLED_MS);
    });
    observer.observe(desk.current);
    return () => {
      clearTimeout(settling);
      observer.disconnect();
    };
  }, [fitMode, firstWidth]);

  // A tool that shows pages whole makes those above larger too. What is looked at stays where it is all the same; Chrome
  // sees to that by itself, and Safari does not.
  const isWhole = useEditor(s => showsWhole(s.tool));
  const held = useRef<{ page: Element; top: number } | null>(null);
  useEffect(
    () =>
      editor.subscribe(({ tool }, before) => {
        if (showsWhole(tool) === showsWhole(before.tool)) return;
        // The layer over a page is the whole page also when a part of it is shown, so its corner does not move in it.
        const page = desk.current?.querySelector(`[data-page-id="${pageInView()?.page.id}"] [data-tool]`);
        held.current = page ? { page, top: page.getBoundingClientRect().top } : null;
      }),
    [],
  );
  useLayoutEffect(() => {
    if (held.current && desk.current) desk.current.scrollTop += held.current.page.getBoundingClientRect().top - held.current.top;
    held.current = null;
  }, [isWhole]);

  // A page chosen elsewhere, in the thumbnails or by the search, is brought into view. One that is chosen by a press on it
  // is in view, and would move away from under the pointer that has just begun to draw there.
  const pressed = useRef<string | undefined>(undefined);
  useEffect(
    () =>
      editor.subscribe(({ activePageId, pageCalls, pageTop, zoom }, before) => {
        if (!activePageId || (activePageId === before.activePageId && pageCalls === before.pageCalls)) return;
        const isPressed = activePageId === pressed.current;
        pressed.current = undefined;
        if (isPressed) return;
        const shell = desk.current?.querySelector<HTMLElement>(`[data-page-id="${activePageId}"]`);
        if (!shell) return;
        const down = pageCalls === before.pageCalls || pageTop === undefined ? 0 : depthIn(shell, pageTop * zoom);
        // The browser scrolls as if the page began there.
        shell.style.scrollMarginTop = `${0 - down}px`;
        shell.scrollIntoView({ block: 'start', behavior: 'smooth' });
        shell.style.scrollMarginTop = '';
      }),
    [],
  );

  return (
    <main
      ref={desk}
      className={classes.desk}
      // It scrolls, and a document may have nothing in it that the keyboard could reach.
      tabIndex={pages.length ? 0 : undefined}
      aria-label={pages.length ? 'Document' : undefined}
      data-sheet={sheetOpen || undefined}
      data-empty={!pages.length || undefined}
      onPointerDownCapture={event => {
        pressed.current = (event.target as Element).closest<HTMLElement>('[data-page-id]')?.dataset.pageId;
      }}
      onDragOver={event => {
        event.preventDefault();
        setDropping(true);
      }}
      onDragLeave={event => {
        if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setDropping(false);
      }}
      onDrop={onDrop}
    >
      {!pages.length && !loading && <Welcome onPick={onPick} dropping={dropping} />}
      {loading && (
        <div role="status" className={`${classes.loading} ${glass.raised}`}>
          <Loader size="sm" aria-hidden />
          Opening the PDF…
        </div>
      )}
      {pages.map((page, index) => (
        // A page keeps its id when its document is opened again, and is another one to look at all the same.
        <PageView key={`${documentId} ${page.id}`} page={page} index={index} />
      ))}
    </main>
  );
};

export default Desk;
