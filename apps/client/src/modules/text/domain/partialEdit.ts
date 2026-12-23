////////////////////////////////////////////////////////////////////////////////??CONTEXTS
import type { Line } from '../../document/domain';
////////////////////////////////////////////////////////////////////////////////////////??

export interface PartialEdit {
  /** number of leading characters kept as original glyphs */
  keep: number;
  /** offset along the baseline where the cover (and redraw) starts */
  offset: number;
}

/**
 * Work out how much of a run can be left untouched when only its tail changed.
 * Returns `keep: 0` when the whole run has to be redrawn.
 */
export function partialEdit(line: Line, next: string, restyled: boolean): PartialEdit {
  if (restyled || !line.spans.length) return { keep: 0, offset: 0 };

  const old = line.text;
  let common = 0;
  while (common < old.length && common < next.length && old[common] === next[common]) common++;
  // Keeping only a sliver is not worth the seam it risks.
  if (common < 3 || common === old.length) return { keep: 0, offset: 0 };

  // Walk spans to find the last span boundary at or before the common prefix.
  let consumed = 0;
  let keep = 0;
  let offset = 0;
  for (const [i, span] of line.spans.entries()) {
    const end = consumed + span.str.length;
    if (end > common) break;
    consumed = end;
    keep = end;
    // The gap behind a word is told with it, and is no part of its width: what is new begins where the next one did.
    offset = Math.max(span.x + span.width, line.spans[i + 1].x) - line.x;
  }
  if (!keep) return { keep: 0, offset: 0 };
  // Back off a hair so no original glyph survives half-covered.
  return { keep, offset: Math.max(0, offset - 0.5) };
}
