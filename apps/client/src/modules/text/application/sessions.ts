////////////////////////////////////////////////////////////////////////////////??CONTEXTS
import { lineBBox, measureText, nid, openDocument, unionRect, type FontSpec, type Line, type Rect, type TextBlock } from '../../document';
import { commitSession, editor } from '../../workspace';
//////////////////////////////////////////////////////////////////////////////////??DOMAIN
import type { BlockEditElement, BlockSession, EditElement, LineSession } from '../domain/edits';
import { partialEdit } from '../domain/partialEdit';
////////////////////////////////////////////////////////////////////////////////////?INFRA
import { sampleRectColors, type SampledColors } from '../infrastructure/sampleColors';
////////////////////////////////////////////////////////////////////////////////////////??

/** Character index nearest to `offset` display units into the run. */
function caretIndexAt(text: string, offset: number, size: number, font: FontSpec): number {
  if (offset <= 0) return 0;
  let best = 0;
  let bestDelta = Infinity;
  for (let i = 0; i <= text.length; i++) {
    const w = measureText(text.slice(0, i), size, font);
    const delta = Math.abs(w - offset);
    if (delta < bestDelta) {
      bestDelta = delta;
      best = i;
    } else if (w > offset) {
      break;
    }
  }
  return best;
}

const findEdit = (lineId: string): EditElement | undefined =>
  openDocument.get().elements.find((el): el is EditElement => el.type === 'edit' && el.lineId === lineId);

const findBlockEdit = (blockId: string): BlockEditElement | undefined =>
  openDocument.get().elements.find((el): el is BlockEditElement => el.type === 'blockedit' && el.blockId === blockId);

/** The colours of a place on the page, on a canvas that may show only a part of it. */
const sampledAt = (canvas: HTMLCanvasElement, shown: Rect, { x, y, w, h }: Rect): SampledColors =>
  sampleRectColors(canvas, { x: x - shown.x, y: y - shown.y, w, h }, canvas.width / shown.w);

export function startLineEdit(
  line: Line,
  canvas: HTMLCanvasElement | null,
  /** the part of the page that the canvas is a picture of */
  shown: Rect,
  /** distance along the baseline that was clicked, for caret placement */
  caretU?: number,
): void {
  commitSession();
  const existing = findEdit(line.id);
  let bg = '#ffffff';
  let color = '#111827';
  let baseColor = '#111827';
  if (existing) {
    bg = existing.bg;
    color = existing.color;
    baseColor = existing.baseColor ?? existing.color;
  } else if (canvas) {
    const sampled = sampledAt(canvas, shown, lineBBox(line));
    bg = sampled.bg;
    color = sampled.color;
    baseColor = sampled.color;
  }
  const font = existing?.font ?? line.font;
  const size = existing?.size ?? line.fontHeight;
  const text = existing ? existing.text : line.text;
  const session: LineSession = {
    kind: 'line',
    lineId: line.id,
    pageId: line.pageId,
    text,
    bg,
    color,
    baseColor,
    font,
    size,
    caret: caretU == null ? undefined : caretIndexAt(text, caretU - line.x, size, font),
  };
  editor.set({ session, selectedIds: [] });
}

export function startBlockEdit(block: TextBlock, lines: Line[], canvas: HTMLCanvasElement | null, shown: Rect): void {
  commitSession();
  const existing = findBlockEdit(block.id);
  let bg = '#ffffff';
  let color = '#111827';
  let baseColor = '#111827';
  if (existing) {
    bg = existing.bg;
    color = existing.color;
    baseColor = existing.baseColor ?? existing.color;
  } else if (canvas) {
    const box = unionRect(lines.map(lineBBox));
    if (box) {
      const sampled = sampledAt(canvas, shown, box);
      bg = sampled.bg;
      color = sampled.color;
      baseColor = sampled.color;
    }
  }
  const session: BlockSession = {
    kind: 'block',
    blockId: block.id,
    pageId: block.pageId,
    text: existing ? existing.text : lines.map(l => l.text).join(' '),
    bg,
    color,
    baseColor,
    font: existing?.font ?? block.font,
    size: existing?.size ?? block.fontHeight,
    lineHeight: existing?.pitch ?? block.pitch,
  };
  editor.set({ session, selectedIds: [] });
}

export function commitLineSession(s: LineSession): void {
  const state = openDocument.get();
  editor.set({ session: null });
  const line = state.pageText[s.pageId]?.lines.find(l => l.id === s.lineId);
  if (!line) return;

  const fontDirty = s.font.family !== line.font.family || s.font.bold !== line.font.bold || s.font.italic !== line.font.italic;
  const sizeDirty = Math.abs(s.size - line.fontHeight) > 0.01;
  const colorDirty = s.color !== s.baseColor;
  const dirty = s.text !== line.text || fontDirty || sizeDirty || colorDirty;

  const existing = findEdit(s.lineId);
  const id = existing?.id ?? nid();

  state.commit(snap => {
    const others = snap.elements.filter(el => !(el.type === 'edit' && (el as EditElement).lineId === s.lineId));
    if (!dirty) return others.length === snap.elements.length ? snap : { ...snap, elements: others };
    const { keep, offset } = partialEdit(line, s.text, fontDirty || sizeDirty || colorDirty);
    const edit: EditElement = {
      id,
      type: 'edit',
      lineId: s.lineId,
      pageId: s.pageId,
      text: s.text,
      bg: s.bg,
      color: s.color,
      baseColor: s.baseColor,
      keep,
      coverOffset: offset,
    };
    if (fontDirty) edit.font = s.font;
    if (sizeDirty) edit.size = s.size;
    return { ...snap, elements: [...others, edit] };
  });
  // Keep the committed edit selected so toolbar style controls (which blur and
  // thereby close the inline editor) still have a target to apply to.
  editor.set({ selectedIds: dirty ? [id] : [] });
}

export function commitBlockSession(s: BlockSession): void {
  const state = openDocument.get();
  editor.set({ session: null });
  const block = state.pageText[s.pageId]?.blocks.find(b => b.id === s.blockId);
  if (!block) return;
  const lines = state.pageText[s.pageId]?.lines ?? [];
  const original = block.lineIds.map(id => lines.find(l => l.id === id)?.text ?? '').join(' ');

  const fontDirty = s.font.family !== block.font.family || s.font.bold !== block.font.bold || s.font.italic !== block.font.italic;
  const sizeDirty = Math.abs(s.size - block.fontHeight) > 0.01;
  const colorDirty = s.color !== s.baseColor;
  const dirty = s.text !== original || fontDirty || sizeDirty || colorDirty;

  const existing = findBlockEdit(s.blockId);
  const id = existing?.id ?? nid();
  const lineIds = new Set(block.lineIds);

  state.commit(snap => {
    // A paragraph edit supersedes any single-line edits inside it.
    const others = snap.elements.filter(
      el => !(el.type === 'blockedit' && (el as BlockEditElement).blockId === s.blockId) && !(el.type === 'edit' && lineIds.has((el as EditElement).lineId)),
    );
    if (!dirty) return others.length === snap.elements.length ? snap : { ...snap, elements: others };
    const edit: BlockEditElement = {
      id,
      type: 'blockedit',
      blockId: s.blockId,
      pageId: s.pageId,
      text: s.text,
      bg: s.bg,
      color: s.color,
      baseColor: s.baseColor,
    };
    if (fontDirty) edit.font = s.font;
    if (sizeDirty) edit.size = s.size;
    if (Math.abs(s.lineHeight - block.pitch) > 0.01) edit.pitch = s.lineHeight;
    return { ...snap, elements: [...others, edit] };
  });
  editor.set({ selectedIds: dirty ? [id] : [] });
}

export function cancelSession(): void {
  editor.set({ session: null });
}

export function updateSessionText(text: string): void {
  const { session } = editor.get();
  if (session?.kind !== 'line' && session?.kind !== 'block') return;
  editor.set({ session: { ...session, text } });
}
