////////////////////////////////////////////////////////////////////////////////??PACKAGES
import { useEffect, useRef, useState } from 'react';
////////////////////////////////////////////////////////////////////////////////??CONTEXTS
import type { PDFDocumentProxy } from '../../document';
////////////////////////////////////////////////////////////////////////////////////?INFRA
import { drawOnScreen } from '../infrastructure/drawOnScreen';
//////////////////////////////////////////////////////////////////////////////////??STYLES
import classes from './PageViews.module.css';
////////////////////////////////////////////////////////////////////////////////////////??

/** A page is drawn when it is this near to what is shown, and let go of when it is further. */
const NEAR = '700px 0px';
/** A window that is being made larger asks for one drawing, and not for one at every step. */
const SETTLED_MS = 120;

/** The picture of a page, for as long as it is near to what is shown. */
export default function PageCanvas({ doc, index, name }: { doc: PDFDocumentProxy; index: number; name: string }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const [isNear, setNear] = useState(false);
  const [width, setWidth] = useState(0);

  useEffect(() => {
    const own = canvas.current;
    if (!own) return;
    const near = new IntersectionObserver(entries => setNear(entries.some(entry => entry.isIntersecting)), {
      root: own.closest('[data-scroller]'),
      rootMargin: NEAR,
    });
    let settled: ReturnType<typeof setTimeout> | undefined;
    const size = new ResizeObserver(([entry]) => {
      clearTimeout(settled);
      settled = setTimeout(() => setWidth(Math.round(entry.contentRect.width)), SETTLED_MS);
    });
    near.observe(own);
    size.observe(own);
    return () => {
      near.disconnect();
      size.disconnect();
      clearTimeout(settled);
    };
  }, []);

  useEffect(() => {
    const own = canvas.current;
    if (!own || !isNear || !width) return;
    const stop = new AbortController();
    // It fails when it was overtaken, and when the comparison was closed under it. Then there is nothing to draw.
    drawOnScreen(doc, index, width * (window.devicePixelRatio || 1), own, stop.signal).catch(() => undefined);
    return () => stop.abort();
  }, [doc, index, isNear, width]);

  useEffect(() => {
    const own = canvas.current;
    // A long document would otherwise fill the memory of a phone.
    if (own && !isNear) [own.width, own.height] = [1, 1];
  }, [isNear]);

  return <canvas ref={canvas} role="img" aria-label={name} className={classes.canvas} />;
}
