////////////////////////////////////////////////////////////////////////////////??CONTEXTS
import { cssFontFor, measureText, type TextBlock } from '../../document';
import { useEditor, type RenderCtx } from '../../workspace';
//////////////////////////////////////////////////////////////////////////////////??DOMAIN
import type { BlockEditElement, EditElement } from '../domain/edits';
//////////////////////////////////////////////////////////////////////////////??COMPONENTS
import { frameBoxStyle } from './frame';
////////////////////////////////////////////////////////////////////////////////////////??

const PAD = 1;

/** A committed single-run replacement, drawn over the original glyphs. */
export function EditCover({ el, ctx }: { el: EditElement; ctx: RenderCtx }) {
  const typedIn = useEditor(s => s.session?.kind === 'line' && s.session.lineId === el.lineId);
  const line = ctx.linesById[el.lineId];
  if (!line) return null;
  if (typedIn) return null;

  const font = el.font ?? line.font;
  const size = el.size ?? line.fontHeight;
  const tail = el.text.slice(el.keep ?? 0);
  const du = el.coverOffset ?? 0;
  const textW = measureText(tail, size, font);
  const coverW = Math.max(line.width - du, textW) + PAD * 2;

  return (
    <div
      className={`edit-cover${ctx.selected ? ' selected' : ''}`}
      onPointerDown={e => ctx.on.pointerDown(e, el)}
      onDoubleClick={e => ctx.on.doubleClick(e, el)}
      style={{
        ...frameBoxStyle(line, line.x + du - PAD, line.top - PAD, ctx.zoom, coverW, line.height + PAD * 2),
        background: el.bg,
      }}
    >
      <span
        style={{
          fontSize: size * ctx.zoom,
          ...cssFontFor(font),
          color: el.color,
          lineHeight: `${(line.height + PAD * 2) * ctx.zoom}px`,
        }}
      >
        {tail}
      </span>
    </div>
  );
}

/** A committed paragraph replacement: the block is covered and re-flowed. */
export function BlockEditCover({ el, ctx }: { el: BlockEditElement; ctx: RenderCtx }) {
  const typedIn = useEditor(s => s.session?.kind === 'block' && s.session.blockId === el.blockId);
  const block = ctx.blocksById[el.blockId];
  if (!block) return null;
  if (typedIn) return null;

  const font = el.font ?? block.font;
  const size = el.size ?? block.fontHeight;
  const pitch = el.pitch ?? block.pitch;
  const rows = Math.max(block.lineIds.length, estimateRows(el.text, block, size));
  const height = Math.max(block.height, rows * pitch);
  const first = ctx.linesById[block.lineIds[0]];
  const above = first ? first.baseline - first.top : size * 0.8;

  return (
    <div
      className={`block-cover${ctx.selected ? ' selected' : ''}`}
      onPointerDown={e => ctx.on.pointerDown(e, el)}
      onDoubleClick={e => ctx.on.doubleClick(e, el)}
      style={{
        ...frameBoxStyle(block, block.x - PAD, block.top - PAD, ctx.zoom, block.width + PAD * 2, height + PAD * 2),
        background: el.bg,
      }}
    >
      <div
        style={{
          position: 'absolute',
          left: PAD * ctx.zoom,
          top: (PAD + above - size * 0.8) * ctx.zoom,
          width: block.width * ctx.zoom,
          fontSize: size * ctx.zoom,
          lineHeight: `${pitch * ctx.zoom}px`,
          textAlign: block.align,
          whiteSpace: 'pre-wrap',
          overflowWrap: 'break-word',
          ...cssFontFor(font),
          color: el.color,
        }}
      >
        {el.text}
      </div>
    </div>
  );
}

function estimateRows(text: string, block: TextBlock, size: number): number {
  const width = measureText(text, size, block.font);
  return Math.max(1, Math.ceil(width / Math.max(1, block.width)));
}
