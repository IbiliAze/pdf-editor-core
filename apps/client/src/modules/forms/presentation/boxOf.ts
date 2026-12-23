////////////////////////////////////////////////////////////////////////////////??PACKAGES
import type { CSSProperties } from 'react';
////////////////////////////////////////////////////////////////////////////////??CONTEXTS
import type { FormField } from '../../document';
//////////////////////////////////////////////////////////////////////////////////??DOMAIN
import { MULTILINE_SIZE } from '../domain/fields';
////////////////////////////////////////////////////////////////////////////////////////??

const LARGEST = 16;
const OF_HEIGHT = 0.62;

/** Where a field lies on its page, and how large and how turned its answer is. A turned one is laid out upright and turned about its middle. */
export const boxOf = ({ rect: { x, y, w, h }, angle = 0, size, multiline, color }: FormField, zoom: number): CSSProperties => {
  const [width, height] = angle % 180 ? [h, w] : [w, h];
  return {
    left: (x + (w - width) / 2) * zoom,
    top: (y + (h - height) / 2) * zoom,
    width: width * zoom,
    height: height * zoom,
    fontSize: (size ?? (multiline ? MULTILINE_SIZE : Math.min(LARGEST, height * OF_HEIGHT))) * zoom,
    ...(angle && { transform: `rotate(${angle}deg)` }),
    ...(color && { color }),
  };
};
