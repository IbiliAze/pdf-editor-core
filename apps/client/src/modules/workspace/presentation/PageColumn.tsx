////////////////////////////////////////////////////////////////////////////////??PACKAGES
import { EIGHTMILE_SAAS, eightmileUrl } from '@pdf-editor/contracts';
import { useEffect, useLayoutEffect, useRef, type DragEvent } from 'react';
////////////////////////////////////////////////////////////////////////////////??CONTEXTS
import { useDocument } from '../../document';
////////////////////////////////////////////////////////////////////////////////?USE-CASES
import { editor, useEditor } from '../application/editorStore';
//////////////////////////////////////////////////////////////////////////////??COMPONENTS
import PageView from './PageView';
////////////////////////////////////////////////////////////////////////////////////////??

/** The space beside a page that is fitted to the window. */
const GUTTERS = 48;

/** The pages, one under another, and what stands there before a document is open. A PDF can be dropped on either. */
const PageColumn = ({ onOpen, onPick }: { onOpen: (file: File) => void; onPick: () => void }) => {
  const pages = useDocument(s => s.pages);
  const loading = useDocument(s => s.loading);
  const fitMode = useEditor(s => s.fitMode);
  const ref = useRef<HTMLElement>(null);
  const firstWidth = pages[0]?.width;

  const onDrop = (event: DragEvent) => {
    event.preventDefault();
    const [file] = event.dataTransfer.files;
    if (!file) return;
    if (/\.pdf$/i.test(file.name)) onOpen(file);
    else editor.get().notify('error', 'Only PDF files are supported.');
  };

  useLayoutEffect(() => {
    const column = ref.current;
    if (fitMode !== 'width' || !column || !firstWidth) return;
    const fit = () => {
      const available = column.clientWidth - GUTTERS;
      if (available > 0) editor.set({ zoom: Math.max(0.1, available / firstWidth) });
    };
    fit();
    const observer = new ResizeObserver(fit);
    observer.observe(column);
    return () => observer.disconnect();
  }, [fitMode, firstWidth]);

  // A page chosen elsewhere, in the thumbnails or by the search, is brought into view.
  useEffect(
    () =>
      editor.subscribe(({ activePageId }, before) => {
        if (!activePageId || activePageId === before.activePageId) return;
        ref.current?.querySelector(`[data-page-id="${activePageId}"]`)?.scrollIntoView({ block: 'start', behavior: 'smooth' });
      }),
    [],
  );

  return (
    <main className="workspace" ref={ref} onDragOver={event => event.preventDefault()} onDrop={onDrop}>
      {!pages.length && !loading && (
        <div className="empty" onClick={onPick}>
          <span className="empty-logo-wrap">
            <img className="empty-logo" src="/app/eight-mile-pdf-logo.png" alt="Eight Mile PDF logo" />
          </span>
          <h2>Open a PDF to start editing</h2>
          <p>Click here or drop a file. Click any text on the page to rewrite it. Your file stays in your browser.</p>
          {/* The whole card opens the file picker, so the link must not. */}
          <p className="empty-by" onClick={event => event.stopPropagation()}>
            Free, from{' '}
            <a href={eightmileUrl('empty-state', EIGHTMILE_SAAS)} target="_blank" rel="noopener">
              Eight Mile
            </a>
            . We design websites and build SaaS products for businesses.
          </p>
        </div>
      )}
      {pages.map((page, index) => (
        <PageView key={page.id} page={page} index={index} />
      ))}
    </main>
  );
};

export default PageColumn;
