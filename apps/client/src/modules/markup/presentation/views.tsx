////////////////////////////////////////////////////////////////////////////////??PACKAGES
import type { CSSProperties } from 'react';
////////////////////////////////////////////////////////////////////////////////??CONTEXTS
import { cssFontFor, normRect, unionRect, useDocument } from '../../document';
import { goesToStyling, typingField, useEditor, type RenderCtx } from '../../workspace';
////////////////////////////////////////////////////////////////////////////////?USE-CASES
import { finishTextBox, typeInTextBox } from '../application/textBoxes';
//////////////////////////////////////////////////////////////////////////////////??DOMAIN
import {
  HIGHLIGHT_COLOR,
  TEXT_LINE_HEIGHT,
  WHITEOUT_COLOR,
  type HighlightElement,
  type ImageElement,
  type LineMarkElement,
  type PathElement,
  type ShapeElement,
  type TextElement,
  type WhiteoutElement,
} from '../domain/elements';
import { strokeOf } from '../domain/lineMarks';
//////////////////////////////////////////////////////////////////////////////////??STYLES
import classes from './markup.module.css';
//////////////////////////////////////////////////////////////////////////////??COMPONENTS
import { CommentTools } from './CommentPaper';
////////////////////////////////////////////////////////////////////////////////////////??

export function WhiteoutView({ el, ctx }: { el: WhiteoutElement; ctx: RenderCtx }) {
  return (
    <div
      className={classes.movable}
      data-selected={ctx.selected || undefined}
      style={{
        left: el.x * ctx.zoom,
        top: el.y * ctx.zoom,
        width: el.w * ctx.zoom,
        height: el.h * ctx.zoom,
        background: el.color ?? WHITEOUT_COLOR,
      }}
      onPointerDown={e => ctx.on.pointerDown(e, el)}
    />
  );
}

export function HighlightView({ el, ctx }: { el: HighlightElement; ctx: RenderCtx }) {
  return (
    <>
      <div
        className={`${classes.movable} ${classes.highlight}`}
        data-selected={ctx.selected || undefined}
        style={{
          left: el.x * ctx.zoom,
          top: el.y * ctx.zoom,
          width: el.w * ctx.zoom,
          height: el.h * ctx.zoom,
          background: el.color || HIGHLIGHT_COLOR,
        }}
        onPointerDown={e => ctx.on.pointerDown(e, el)}
        onDoubleClick={e => ctx.on.doubleClick(e, el)}
      />
      <CommentTools el={el} ctx={ctx} box={el} />
    </>
  );
}

/** A line under words or through them. All of their box can be pressed: the line alone is too thin for that. */
export function LineMarkView({ el, ctx }: { el: LineMarkElement; ctx: RenderCtx }) {
  const z = ctx.zoom;
  const box = unionRect([...el.rects]);
  if (!box) return null;
  return (
    <>
      <svg
        className={`${classes.movable} ${classes.lineMark}`}
        data-selected={ctx.selected || undefined}
        style={{ left: box.x * z, top: box.y * z, width: box.w * z, height: box.h * z }}
        viewBox={`${box.x} ${box.y} ${box.w} ${box.h}`}
        preserveAspectRatio="none"
      >
        {el.rects.map((rect, i) => {
          const { from, to, width } = strokeOf(rect, el.kind, el.turn);
          return (
            <g key={i}>
              <rect x={rect.x} y={rect.y} width={rect.w} height={rect.h} onPointerDown={e => ctx.on.pointerDown(e, el)} onDoubleClick={e => ctx.on.doubleClick(e, el)} />
              <line x1={from.x} y1={from.y} x2={to.x} y2={to.y} stroke={el.color} strokeWidth={width} />
            </g>
          );
        })}
      </svg>
      <CommentTools el={el} ctx={ctx} box={box} />
    </>
  );
}

export function PathView({ el, ctx }: { el: PathElement; ctx: RenderCtx }) {
  return (
    <svg className={classes.drawing} width={ctx.page.width * ctx.zoom} height={ctx.page.height * ctx.zoom}>
      <polyline
        points={el.points.map(p => `${p.x * ctx.zoom},${p.y * ctx.zoom}`).join(' ')}
        fill="none"
        stroke={el.color}
        strokeWidth={Math.max(1, el.width * ctx.zoom)}
        strokeLinecap="round"
        strokeLinejoin="round"
        opacity={el.marker ? 0.45 : 1}
        data-selected={ctx.selected ? 'line' : undefined}
        style={{ pointerEvents: ctx.tool === 'select' ? 'stroke' : 'none' }}
        onPointerDown={e => ctx.on.pointerDown(e, el)}
      />
    </svg>
  );
}

export function TextElementView({ el, ctx }: { el: TextElement; ctx: RenderCtx }) {
  const typedIn = useEditor(s => s.session?.kind === 'element' && s.session.id === el.id);
  const fontCss = cssFontFor(el.font);
  const common = {
    left: el.x * ctx.zoom,
    top: el.y * ctx.zoom,
    width: el.w * ctx.zoom,
    fontSize: el.size * ctx.zoom,
    lineHeight: TEXT_LINE_HEIGHT,
    textAlign: el.align ?? 'left',
    color: el.color,
    ...fontCss,
  } as const;

  if (typedIn) {
    return (
      <textarea
        autoFocus
        {...typingField}
        aria-label="Text"
        className={`${classes.text} ${classes.editing}`}
        data-text-box="typing"
        value={el.text}
        rows={Math.max(1, el.text.split('\n').length)}
        spellCheck={false}
        onChange={e => typeInTextBox(el.id, e.target.value)}
        onBlur={event => {
          if (!goesToStyling(event)) finishTextBox(el.id);
        }}
        onPointerDown={e => e.stopPropagation()}
        onKeyDown={e => {
          if (e.key === 'Escape') finishTextBox(el.id);
        }}
        style={common}
      />
    );
  }

  return (
    <div
      className={`${classes.text} ${classes.movable}`}
      data-text-box
      data-selected={ctx.selected || undefined}
      onPointerDown={e => ctx.on.pointerDown(e, el)}
      onDoubleClick={e => {
        e.stopPropagation();
        ctx.on.doubleClick(e, el);
      }}
      style={common}
    >
      {el.text || ' '}
    </div>
  );
}

/** Shapes draw as inline SVG so strokes and fills match the export. */
export function ShapeView({ el, ctx }: { el: ShapeElement; ctx: RenderCtx }) {
  const z = ctx.zoom;
  const pad = Math.max(2, el.strokeWidth * 3);
  const box = normRect({ x: el.x, y: el.y, w: el.w, h: el.h });
  const left = box.x - pad;
  const top = box.y - pad;
  const width = box.w + pad * 2;
  const height = box.h + pad * 2;
  const ox = (el.x - left) * z;
  const oy = (el.y - top) * z;

  const common = {
    stroke: el.color,
    strokeWidth: Math.max(0.5, el.strokeWidth * z),
    fill: el.fill ?? 'none',
    opacity: el.opacity,
    strokeLinecap: 'round' as const,
  };

  return (
    <svg
      className={`${classes.movable} ${classes.shape}`}
      data-selected={ctx.selected || undefined}
      style={{ left: left * z, top: top * z, width: width * z, height: height * z }}
      width={width * z}
      height={height * z}
      onPointerDown={e => ctx.on.pointerDown(e, el)}
    >
      {el.shape === 'rect' && <rect x={(box.x - left) * z} y={(box.y - top) * z} width={box.w * z} height={box.h * z} {...common} />}
      {el.shape === 'ellipse' && (
        <ellipse cx={(box.x - left + box.w / 2) * z} cy={(box.y - top + box.h / 2) * z} rx={(box.w / 2) * z} ry={(box.h / 2) * z} {...common} />
      )}
      {(el.shape === 'line' || el.shape === 'arrow') && (
        <>
          <line x1={ox} y1={oy} x2={ox + el.w * z} y2={oy + el.h * z} {...common} fill="none" />
          {el.shape === 'arrow' && <ArrowHead el={el} zoom={z} ox={ox} oy={oy} />}
        </>
      )}
    </svg>
  );
}

function ArrowHead({ el, zoom, ox, oy }: { el: ShapeElement; zoom: number; ox: number; oy: number }) {
  const dx = el.w * zoom;
  const dy = el.h * zoom;
  const len = Math.hypot(dx, dy);
  if (len < 1) return null;
  const ux = dx / len;
  const uy = dy / len;
  const size = Math.max(4, el.strokeWidth * 3.2) * zoom;
  const tipX = ox + dx;
  const tipY = oy + dy;
  const wing = (sign: number) => ({
    x: tipX - ux * size - sign * uy * size * 0.55,
    y: tipY - uy * size + sign * ux * size * 0.55,
  });
  const a = wing(1);
  const b = wing(-1);
  return (
    <>
      <line
        x1={tipX}
        y1={tipY}
        x2={a.x}
        y2={a.y}
        stroke={el.color}
        strokeWidth={Math.max(0.5, el.strokeWidth * zoom)}
        strokeLinecap="round"
        opacity={el.opacity}
      />
      <line
        x1={tipX}
        y1={tipY}
        x2={b.x}
        y2={b.y}
        stroke={el.color}
        strokeWidth={Math.max(0.5, el.strokeWidth * zoom)}
        strokeLinecap="round"
        opacity={el.opacity}
      />
    </>
  );
}

/** Lays a picture that was turned with its page on its side in its box. */
const turnedStyle = ({ w, h, turn }: ImageElement, zoom: number): CSSProperties | undefined => {
  if (!turn) return undefined;
  const [width, height] = turn % 180 ? [h, w] : [w, h];
  return { position: 'absolute', left: '50%', top: '50%', width: width * zoom, height: height * zoom, transform: `translate(-50%, -50%) rotate(${turn}deg)` };
};

export function ImageView({ el, ctx }: { el: ImageElement; ctx: RenderCtx }) {
  const asset = useDocument(s => s.assets[el.assetId]);
  return (
    <div
      className={`${classes.movable} ${classes.image}`}
      data-selected={ctx.selected || undefined}
      style={{
        left: el.x * ctx.zoom,
        top: el.y * ctx.zoom,
        width: el.w * ctx.zoom,
        height: el.h * ctx.zoom,
        opacity: el.opacity ?? 1,
      }}
      onPointerDown={e => ctx.on.pointerDown(e, el)}
    >
      {asset && <img src={asset.url} alt="" draggable={false} style={turnedStyle(el, ctx.zoom)} />}
    </div>
  );
}
