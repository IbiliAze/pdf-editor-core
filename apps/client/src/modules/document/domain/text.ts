//////////////////////////////////////////////////////////////////////////////////??DOMAIN
import type { FontSpec } from './fonts';
import { DEG, type Rect } from './geometry';
////////////////////////////////////////////////////////////////////////////////////////??

/** One pdf.js text item inside a line, kept so edits can keep a prefix. */
export interface Span {
  str: string;
  /** x in the line's own (unrotated) frame, display units */
  x: number;
  width: number;
  pdfX: number;
  pdfY: number;
  fontName: string;
}

/**
 * An editable native text run. Geometry is in scale-1 display units of the
 * page at its current rotation; for angled runs it is expressed in the run's
 * own frame, which `angle` rotates into place around (x, baseline).
 */
export interface Line {
  id: string;
  pageId: string;
  text: string;
  spans: Span[];
  x: number;
  width: number;
  top: number;
  height: number;
  baseline: number;
  fontHeight: number;
  /** display-space rotation of the run in degrees, 0 for horizontal text */
  angle: number;
  font: FontSpec;
  /** raw pdf.js font id, used to look up the embedded font bytes */
  fontName: string;
  /** raw PDF text-space origin of the run, for exact export placement */
  pdfX: number;
  pdfBaseline: number;
  /** run rotation in PDF space, degrees */
  pdfAngle: number;
  blockId?: string;
}

/** A paragraph: consecutive lines that can be re-flowed together. */
export interface TextBlock {
  id: string;
  pageId: string;
  lineIds: string[];
  x: number;
  top: number;
  width: number;
  height: number;
  /** baseline-to-baseline distance */
  pitch: number;
  fontHeight: number;
  font: FontSpec;
  align: 'left' | 'center' | 'right';
  angle: number;
}

/** What was read off one page. */
export interface PageText {
  lines: Line[];
  blocks: TextBlock[];
}

/** Map a point from a rotated run's own frame into page display space. */
export function framePoint(anchor: { angle: number }, u: number, v: number): { x: number; y: number } {
  if (!anchor.angle) return { x: u, y: v };
  const a = anchor.angle * DEG;
  const c = Math.cos(a);
  const s = Math.sin(a);
  return { x: u * c - v * s, y: u * s + v * c };
}

/** Axis-aligned display-space bounding box of a run. */
export function lineBBox(line: Line): Rect {
  if (!line.angle) {
    return { x: line.x, y: line.top, w: line.width, h: line.height };
  }
  const pts = [
    framePoint(line, line.x, line.top),
    framePoint(line, line.x + line.width, line.top),
    framePoint(line, line.x, line.top + line.height),
    framePoint(line, line.x + line.width, line.top + line.height),
  ];
  const xs = pts.map(p => p.x);
  const ys = pts.map(p => p.y);
  return {
    x: Math.min(...xs),
    y: Math.min(...ys),
    w: Math.max(...xs) - Math.min(...xs),
    h: Math.max(...ys) - Math.min(...ys),
  };
}
