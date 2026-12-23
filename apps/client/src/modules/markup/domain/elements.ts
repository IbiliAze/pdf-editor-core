////////////////////////////////////////////////////////////////////////////////??CONTEXTS
import type { ElementBase, FontSpec, Point, Rect, Rotation } from '../../document/domain';
//////////////////////////////////////////////////////////////////////////////////??DOMAIN
import type { Comment } from './comments';
import type { LineMarkKind } from './lineMarks';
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
  /** What is said about it. With one it is a real PDF comment in the exported file, and without one it is drawn on the page. */
  comment?: Comment;
}

/** A line under words, or through them. */
export interface LineMarkElement extends ElementBase {
  type: 'linemark';
  kind: LineMarkKind;
  /** The boxes of the words, one for each run of them. */
  rects: readonly Rect[];
  color: string;
  /** How far the words are turned on the page as it is shown, in degrees clockwise. */
  turn?: Rotation;
  /** As with a highlight. */
  comment?: Comment;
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
export interface NoteElement extends ElementBase, Comment {
  type: 'note';
  x: number;
  y: number;
  color: string;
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

/** Words in a rounded frame, as a rubber stamp leaves them. How large the frame is follows from the words. */
export interface StampElement extends ElementBase {
  type: 'stamp';
  /** Its middle, which stays where it is when the words or their font change. */
  x: number;
  y: number;
  text: string;
  /** Under the words, as it is written there. */
  date?: string;
  /** Of the words. All of the stamp goes by it. */
  size: number;
  color: string;
  font: FontSpec;
  /** How far its page was turned since it was placed, in degrees clockwise. It turned along. */
  turn?: Rotation;
}

export const HIGHLIGHT_COLOR = '#fde047';
export const LINE_MARK_COLORS: Record<LineMarkKind, string> = { underline: '#15803d', strikeout: '#dc2626' };
/** A cover that was given no colour is the paper's. */
export const WHITEOUT_COLOR = '#ffffff';
/** Of a text box, as a multiple of its size. */
export const TEXT_LINE_HEIGHT = 1.25;
export const NOTE_COLOR = '#fde047';
/** A note's mark is a square this large, whatever it says. */
export const NOTE_SIZE = 20;
/** The sign that a mark has a comment. It grows with the page, or it would lie on the words of a small one. */
export const badgeSize = (zoom: number): number => Math.max(11, Math.min(18 * zoom, 20));

declare module '../../document/domain/elements' {
  interface ElementMap {
    text: TextElement;
    whiteout: WhiteoutElement;
    highlight: HighlightElement;
    linemark: LineMarkElement;
    path: PathElement;
    shape: ShapeElement;
    image: ImageElement;
    note: NoteElement;
    link: LinkElement;
    stamp: StampElement;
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
