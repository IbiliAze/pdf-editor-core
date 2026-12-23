////////////////////////////////////////////////////////////////////////////////??PACKAGES
import { useDebouncedValue } from '@mantine/hooks';
import { CANVAS } from '@pdf-editor/tokens';
import { useEffect, useRef, useState } from 'react';
////////////////////////////////////////////////////////////////////////////////??CONTEXTS
import { drawPage, totalRotation, useDocument, windowOf, type FieldLooks, type Page } from '../../document';
import { useFieldLooks } from '../../workspace';
//////////////////////////////////////////////////////////////////////////////////??STYLES
import classes from './Thumbnail.module.css';
////////////////////////////////////////////////////////////////////////////////////////??

const THUMB_WIDTH = 150;
const cache = new Map<string, string>();
const CACHE_LIMIT = 300;

/** How long nobody has typed in a field before the picture of its page is drawn anew. */
const SETTLED_MS = 500;

const keyOf = (page: Page, looks: FieldLooks) =>
  page.source.kind === 'blank'
    ? `blank:${Math.round(page.width)}x${Math.round(page.height)}`
    : `${page.source.docId}:${page.source.pageIndex}:${totalRotation(page)}:${page.crop ? Object.values(page.crop).join() : 'whole'}:${JSON.stringify(looks)}`;

export function clearThumbnailCache(): void {
  cache.clear();
}

/** A lazily rendered page thumbnail, of what is shown of the page. Renders once per source page, angle, crop and what is in its fields. */
export default function Thumbnail({ page }: { page: Page }) {
  const sources = useDocument(s => s.sources);
  const [looks] = useDebouncedValue(useFieldLooks(page, false), SETTLED_MS);
  const [url, setUrl] = useState<string | null>(() => cache.get(keyOf(page, looks)) ?? null);
  const [visible, setVisible] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  const shown = windowOf(page);
  const height = Math.round((THUMB_WIDTH * shown.h) / Math.max(1, shown.w));

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const io = new IntersectionObserver(
      entries => {
        if (entries.some(e => e.isIntersecting)) {
          setVisible(true);
          io.disconnect();
        }
      },
      { rootMargin: '300px' },
    );
    io.observe(el);
    return () => io.disconnect();
  }, []);

  useEffect(() => {
    const key = keyOf(page, looks);
    const cached = cache.get(key);
    if (cached) {
      setUrl(cached);
      return;
    }
    if (!visible) return;
    if (page.source.kind === 'blank') return;
    const doc = sources[page.source.docId]?.pdfjs;
    if (!doc) return;

    let cancelled = false;
    const src = page.source;
    (async () => {
      try {
        const p = await doc.getPage(src.pageIndex + 1);
        const { x, y, w, h } = windowOf(page);
        const scale = THUMB_WIDTH / w;
        const vp = p.getViewport({ scale, rotation: totalRotation(page), offsetX: -x * scale, offsetY: -y * scale });
        const canvas = document.createElement('canvas');
        canvas.width = THUMB_WIDTH;
        canvas.height = Math.max(1, Math.floor(h * scale));
        const ctx = canvas.getContext('2d');
        if (!ctx) return;
        ctx.fillStyle = CANVAS.page;
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        await drawPage(doc, p, { canvasContext: ctx, viewport: vp }, looks);
        if (cancelled) return;
        const dataUrl = canvas.toDataURL('image/png');
        if (cache.size > CACHE_LIMIT) cache.clear();
        cache.set(key, dataUrl);
        setUrl(dataUrl);
      } catch {
        // page torn down or render superseded
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [page, sources, visible, looks]);

  return (
    <div className={classes.sheet} ref={ref} style={{ width: THUMB_WIDTH, height }}>
      {url ? (
        // draggable={false} stops the browser's native image drag, which would
        // otherwise cancel the pointer gesture used to reorder pages.
        <img src={url} alt="" width={THUMB_WIDTH} height={height} draggable={false} />
      ) : null}
    </div>
  );
}
