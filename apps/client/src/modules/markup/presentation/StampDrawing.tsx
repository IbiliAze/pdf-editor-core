////////////////////////////////////////////////////////////////////////////////??PACKAGES
import type { PointerEventHandler, MouseEventHandler } from 'react';
//////////////////////////////////////////////////////////////////////////////////??DOMAIN
import type { StampElement } from '../domain/elements';
////////////////////////////////////////////////////////////////////////////////////?INFRA
import { layOnScreen, stampCss } from '../infrastructure/stampOnScreen';
////////////////////////////////////////////////////////////////////////////////////////??

interface Props {
  stamp: Pick<StampElement, 'text' | 'date' | 'size' | 'color' | 'font' | 'turn'>;
  /** Pixels to a point of the page. */
  scale: number;
  className?: string;
  style?: { left: number; top: number };
  'data-selected'?: boolean;
  onPointerDown?: PointerEventHandler;
  onDoubleClick?: MouseEventHandler;
}

/** A stamp as it is on paper. The file draws the same frame and the same words, from the same layout. */
const StampDrawing = ({ stamp, scale, ...rest }: Props) => {
  const { text, date, color, font, turn = 0 } = stamp;
  const { w, h, frame, stroke, lines } = layOnScreen(stamp);
  const [across, down] = turn % 180 ? [h, w] : [w, h];
  return (
    <svg
      role="img"
      aria-label={['Stamp', text, date].filter(Boolean).join(', ')}
      width={across * scale}
      height={down * scale}
      viewBox={`0 0 ${across} ${down}`}
      {...rest}
    >
      <g transform={`translate(${across / 2} ${down / 2}) rotate(${turn}) translate(${-w / 2} ${-h / 2})`}>
        <path d={frame} fill="none" stroke={color} strokeWidth={stroke} />
        {/* As the file has it: no letters moved together, and no weight or slant that the font does not have. */}
        <g fill={color} style={{ ...stampCss(font), fontKerning: 'none', fontVariantLigatures: 'none', fontSynthesis: 'none' }}>
          {lines.map(line => (
            <text key={line.baseline} x={line.x} y={line.baseline} fontSize={line.size}>
              {line.text}
            </text>
          ))}
        </g>
      </g>
    </svg>
  );
};

export default StampDrawing;
