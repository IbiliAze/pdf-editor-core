////////////////////////////////////////////////////////////////////////////////??CONTEXTS
import type { ElementBase, FontSpec, Point, Rotation } from '../../document/domain';
////////////////////////////////////////////////////////////////////////////////////////??

/** A user-added text box. */
export interface TextElement extends ElementBase {
  type: 'text';
  x: number;
  y: number;
  w: number;
  text: string;
  size: number;
  color: string;
  font: FontSpec;
  align?: 'left' | 'center' | 'right';
}

export interface WhiteoutElement extends ElementBase {
  type: 'whiteout';
  x: number;
  y: number;
  w: number;
  h: number;
  /** fill colour; white unless sampled from the page */
  color?: string;
}

export interface HighlightElement extends ElementBase {
  type: 'highlight';
  x: number;
  y: number;
  w: number;
  h: number;
  color: string;
}

export interface PathElement extends ElementBase {
  type: 'path';
  points: Point[];
  color: string;
  width: number;
  /** highlighter pens draw translucent and multiply */
  marker?: boolean;
}

export type ShapeKind = 'rect' | 'ellipse' | 'line' | 'arrow';

/**
 * A vector shape. `w`/`h` stay signed for lines and arrows, because their sign
 * is the direction the line was drawn in.
 */
export interface ShapeElement extends ElementBase {
  type: 'shape';
  shape: ShapeKind;
  x: number;
  y: number;
  w: number;
  h: number;
  color: string;
  strokeWidth: number;
  fill: string | null;
  opacity: number;
}

/** An imported image or a signature stamp. */
export interface ImageElement extends ElementBase {
  type: 'image';
  x: number;
  y: number;
  w: number;
  h: number;
  assetId: string;
  kind: 'image' | 'signature';
  opacity?: number;
  /** How far its page was turned since it was placed, in degrees clockwise. It turned along. */
  turn?: Rotation;
}

/** A sticky note: a real PDF text annotation in the exported file. */
export interface NoteElement extends ElementBase {
  type: 'note';
  x: number;
  y: number;
  text: string;
  color: string;
  author?: string;
  open?: boolean;
}

export type LinkTarget = { kind: 'url'; url: string } | { kind: 'page'; pageId: string };

/** A clickable area: a real PDF link annotation in the exported file. */
export interface LinkElement extends ElementBase {
  type: 'link';
  x: number;
  y: number;
  w: number;
  h: number;
  target: LinkTarget;
  /** draw a visible border around the link */
  border?: boolean;
}

export const HIGHLIGHT_COLOR = '#fde047';
/** Of a text box, as a multiple of its size. */
export const TEXT_LINE_HEIGHT = 1.25;
export const NOTE_COLOR = '#fde047';
/** A note's mark is a square this large, whatever it says. */
export const NOTE_SIZE = 20;

declare module '../../document/domain/elements' {
  interface ElementMap {
    text: TextElement;
    whiteout: WhiteoutElement;
    highlight: HighlightElement;
    path: PathElement;
    shape: ShapeElement;
    image: ImageElement;
    note: NoteElement;
    link: LinkElement;
  }
}

/** Typing in a text box that was added. */
export interface TextBoxSession {
  kind: 'element';
  id: number;
}

declare module '../../workspace/application/contracts' {
  interface SessionMap {
    element: TextBoxSession;
  }
}
