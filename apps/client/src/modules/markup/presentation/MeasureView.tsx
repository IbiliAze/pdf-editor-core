////////////////////////////////////////////////////////////////////////////////??PACKAGES
import { useEffect, useRef } from 'react';
////////////////////////////////////////////////////////////////////////////////??CONTEXTS
import { cssFontFor, useDocument, type Point } from '../../document';
import type { RenderCtx } from '../../workspace';
////////////////////////////////////////////////////////////////////////////////?USE-CASES
import { useMeasuring } from '../application/measuring';
//////////////////////////////////////////////////////////////////////////////////??DOMAIN
import { AREA_WASH, MEASURE_FONT, type MeasureElement } from '../domain/measure';
////////////////////////////////////////////////////////////////////////////////////?INFRA
import { layMeasureOnScreen } from '../infrastructure/measureOnScreen';
//////////////////////////////////////////////////////////////////////////////////??STYLES
import classes from './markup.module.css';
////////////////////////////////////////////////////////////////////////////////////////??

/** In px, however large the page is shown. */
const CORNER = 3.5;
const CROSS = 12;
/** A line is thin, and is taken hold of beside it as well. */
const HOLD = 12;

const placesOf = (points: readonly Point[]): string => points.map(({ x, y }) => `${x},${y}`).join(' ');

/** Where the arrow keys have brought the cross. It stays in sight. */
const Cross = ({ at, zoom, color }: { at: Point; zoom: number; color: string }) => {
  const cross = useRef<SVGPathElement>(null);
  const { x, y } = at;
  const arm = CROSS / zoom;
  useEffect(() => {
    void cross.current?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  }, [x, y]);
  return (
    <path
      ref={cross}
      data-cross
      className={classes.cross}
      d={`M ${x - arm} ${y} H ${x + arm} M ${x} ${y - arm} V ${y + arm}`}
      stroke={color}
      strokeWidth={1.5 / zoom}
    />
  );
};

/** A distance or an area with its number, in the coordinates of the page. The file is drawn from the same layout. */
const MeasureView = ({ el, ctx }: { el: MeasureElement; ctx: RenderCtx }) => {
  const scale = useDocument(s => s.parts.measure);
  const isByKeys = useMeasuring(s => s.isByKeys);
  const { points, color, open } = el;
  const { page, zoom, selected, tool, on } = ctx;
  const { stroke, ends, label } = layMeasureOnScreen(el, scale, page);
  const isArea = points.length > 2;
  const Line = isArea && !open ? 'polygon' : 'polyline';
  const hold = { pointerEvents: tool === 'select' ? 'all' : 'none' } as const;

  return (
    <svg
      role="img"
      aria-label={label ? `${isArea ? 'Area' : 'Distance'} ${label.text}` : 'Measuring'}
      className={classes.drawing}
      width={page.width * zoom}
      height={page.height * zoom}
      viewBox={`0 0 ${page.width} ${page.height}`}
    >
      {isArea && <polygon points={placesOf(points)} fill={color} fillOpacity={AREA_WASH} />}
      <g
        data-selected={selected ? 'line' : undefined}
        fill="none"
        stroke={color}
        strokeWidth={stroke}
        strokeMiterlimit={10}
        onPointerDown={event => on.pointerDown(event, el)}
      >
        <Line points={placesOf(points)} />
        {ends.map(([from, to]) => (
          <line key={`${from.x} ${from.y}`} x1={from.x} y1={from.y} x2={to.x} y2={to.y} />
        ))}
        <Line points={placesOf(points)} stroke="transparent" strokeWidth={HOLD / zoom} style={{ pointerEvents: tool === 'select' ? 'stroke' : 'none' }} />
        {label && (
          <>
            <rect
              {...{ x: label.ground.x, y: label.ground.y, width: label.ground.w, height: label.ground.h }}
              className={classes.ground}
              stroke="none"
              style={hold}
            />
            <text x={label.x} y={label.baseline} fontSize={el.size} fill={color} stroke="none" style={cssFontFor(MEASURE_FONT)}>
              {label.text}
            </text>
          </>
        )}
      </g>
      {open && points.slice(0, -1).map(({ x, y }, i) => <circle key={i} cx={x} cy={y} r={CORNER / zoom} fill={color} />)}
      {open && isByKeys && <Cross at={points[points.length - 1]} zoom={zoom} color={color} />}
    </svg>
  );
};

export default MeasureView;
