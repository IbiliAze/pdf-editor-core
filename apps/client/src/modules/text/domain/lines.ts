////////////////////////////////////////////////////////////////////////////////??CONTEXTS
import { DEG, multiply, type Line, type Matrix, type Span } from '../../document/domain';
//////////////////////////////////////////////////////////////////////////////////??DOMAIN
import type { RawItem } from './rawText';
////////////////////////////////////////////////////////////////////////////////////////??

interface Placed extends RawItem {
  reach: number;
  /** position along the run's baseline, in the run's own frame */
  u: number;
  /** perpendicular offset (baseline height), in the run's own frame */
  v: number;
  angle: number;
}

/** How far letters reach over and under their baseline at the least, whatever their font says: É, and g. */
const HIGHEST = 0.95;
const LOWEST = 0.25;

/** An angle as 0 to 360 degrees. */
export const norm360 = (d: number): number => ((d % 360) + 360) % 360;

/**
 * Project raw items into the display space of a page viewport and group them
 * into editable line runs. Geometry is expressed in each run's own frame,
 * which `angle` rotates into place around the run origin.
 */
export function projectLines(items: RawItem[], viewport: { transform: number[] }, pageId: string): Line[] {
  const placed: Placed[] = [];
  for (const it of items) {
    const tx = multiply(viewport.transform as Matrix, it.transform as Matrix);
    const h = Math.hypot(tx[2], tx[3]);
    if (!h) continue;
    // More than 1 on a page whose unit is larger than a point.
    const scale = Math.hypot(viewport.transform[0], viewport.transform[1]);
    // Display space is y-down, so atan2(b, a) is a clockwise angle, matching
    // the CSS rotate() used to place the hit target and inline editor.
    const angle = Math.atan2(tx[1], tx[0]) / DEG;
    const a = angle * DEG;
    const c = Math.cos(a);
    const s = Math.sin(a);
    placed.push({
      ...it,
      width: it.width * scale,
      edges: it.edges?.map(([left, right]) => [left * scale, right * scale] as const),
      words: it.words?.map(({ at, left, right, over }) => ({ at, left: left * scale, right: right * scale, over: over * scale })),
      reach: (it.reach ?? it.width) * scale,
      fontHeight: h,
      angle,
      u: tx[4] * c + tx[5] * s,
      v: -tx[4] * s + tx[5] * c,
    });
  }

  // Bucket by angle so a rotated stamp and the body text never merge.
  const buckets = new Map<number, Placed[]>();
  for (const p of placed) {
    const key = Math.round(norm360(p.angle));
    const near = [key, key - 1, key + 1].find(k => buckets.has(norm360(k)));
    const bk = near != null ? norm360(near) : key;
    const list = buckets.get(bk);
    if (list) list.push(p);
    else buckets.set(bk, [p]);
  }

  const lines: Line[] = [];
  let n = 0;
  for (const bucket of buckets.values()) {
    for (const run of groupBucket(bucket)) {
      lines.push(finishRun(run, pageId, n++));
    }
  }
  lines.sort((a, b) => a.top - b.top || a.x - b.x);
  return lines;
}

/** Split one angle bucket into baseline rows, then into runs within a row. */
function groupBucket(items: Placed[]): Placed[][] {
  const rows: { v: number; items: Placed[] }[] = [];
  const sorted = items.slice().sort((a, b) => a.v - b.v || a.u - b.u);
  for (const it of sorted) {
    const tol = Math.max(2, it.fontHeight * 0.4);
    const row = rows.find(r => Math.abs(r.v - it.v) <= tol);
    if (row) row.items.push(it);
    else rows.push({ v: it.v, items: [it] });
  }

  const runs: Placed[][] = [];
  for (const row of rows) {
    row.items.sort((a, b) => a.u - b.u);
    let run: Placed[] = [];
    const flush = () => {
      if (run.length) runs.push(run);
      run = [];
    };
    for (const it of row.items) {
      if (!run.length) {
        run = [it];
        continue;
      }
      const prev = run[run.length - 1];
      const gap = it.u - (prev.u + prev.width);
      const ref = Math.max(prev.fontHeight, it.fontHeight);
      const sizeJump = ref / Math.max(1, Math.min(prev.fontHeight, it.fontHeight));
      // Big horizontal gaps mean separate columns/fields; large size jumps mean
      // superscripts and the like. Both start a new editable run.
      if (prev.hasEOL || gap > ref * 1.4 || gap < -ref * 0.5 || sizeJump > 1.3) {
        flush();
        run = [it];
      } else {
        run.push(it);
      }
    }
    flush();
  }
  return runs;
}

/** A piece of text is one span, or one for each word when it is not drawn: each has a height of its own over its picture. */
const spansOf = ({ str, u, v, width, reach, edges, off, words, transform, fontHeight, ascent, descent, fontName }: Placed): Span[] =>
  (words ?? [{ at: 0, left: 0, right: width, over: 0 }]).map(({ left, right, over }, i, { [i + 1]: next }) => {
    // What stands before the first word goes with it, and the gap after a word with that.
    const [from, to] = [i ? words![i].at : 0, next?.at ?? str.length];
    return {
      str: str.slice(from, to),
      x: u + left,
      width: right - left,
      pdfX: transform[4],
      pdfY: transform[5],
      fontName,
      ...(edges && { edges: edges.slice(from, to).map(([start, end]) => [u + start, u + end] as const) }),
      ...(off && { off: off.slice(from, to) }),
      extent: {
        right: u + (words ? right : reach),
        top: v - over - Math.max(ascent, HIGHEST) * fontHeight,
        bottom: v - over + Math.max(descent, LOWEST) * fontHeight,
      },
    };
  });

function finishRun(items: Placed[], pageId: string, n: number): Line {
  let text = '';
  const spans: Span[] = [];
  for (let i = 0; i < items.length; i++) {
    const it = items[i];
    if (i > 0) {
      const prev = items[i - 1];
      const gap = it.u - (prev.u + prev.width);
      if (gap > it.fontHeight * 0.19 && !text.endsWith(' ') && !it.str.startsWith(' ')) {
        text += ' ';
        // the synthetic space belongs to the preceding span
        const before = spans[spans.length - 1];
        before.str += ' ';
        if (before.edges) before.edges = [...before.edges, [before.x + before.width, it.u]];
      }
    }
    spans.push(...spansOf(it));
    text += it.str;
  }

  const dominant = items.reduce((a, b) => (b.width > a.width ? b : a));
  const first = items[0];
  const last = items[items.length - 1];
  const baseline = dominant.v;
  const top = baseline - dominant.ascent * dominant.fontHeight;
  const bottom = baseline + dominant.descent * dominant.fontHeight;

  return {
    id: `${pageId}:${n}`,
    pageId,
    text,
    spans,
    x: first.u,
    width: last.u + last.width - first.u,
    top,
    height: bottom - top,
    baseline,
    fontHeight: dominant.fontHeight,
    angle: dominant.angle,
    font: dominant.font,
    fontName: dominant.fontName,
    pdfX: first.transform[4],
    pdfBaseline: first.transform[5],
    pdfAngle: Math.atan2(first.transform[1], first.transform[0]) / DEG,
  };
}
