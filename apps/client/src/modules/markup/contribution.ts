////////////////////////////////////////////////////////////////////////////////??PACKAGES
import { createElement } from 'react';
////////////////////////////////////////////////////////////////////////////////??CONTEXTS
import { addRotation, measureText, normRect, wrapLines, type EditorElement, type FontSpec, type Point } from '../document';
import { boxGeometry, type Contribution, type ElementKind, type SessionKind, type ToolDef } from '../workspace';
////////////////////////////////////////////////////////////////////////////////?USE-CASES
import { openTextBox, finishTextBox } from './application/textBoxes';
import { askWhereTo, highlightTool, imageTool, linkTool, noteTool, penTool, shapeTool, signTool, textBoxTool, whiteoutTool } from './application/tools';
//////////////////////////////////////////////////////////////////////////////////??DOMAIN
import {
  NOTE_SIZE,
  TEXT_LINE_HEIGHT,
  type HighlightElement,
  type ImageElement,
  type LinkElement,
  type NoteElement,
  type PathElement,
  type ShapeElement,
  type ShapeKind,
  type TextBoxSession,
  type TextElement,
  type WhiteoutElement,
} from './domain/elements';
import { isDirected } from './domain/shapes';
////////////////////////////////////////////////////////////////////////////////////?INFRA
import { drawLink, drawNote } from './infrastructure/drawAnnotations';
import { drawHighlight, drawImage, drawPath, drawShape, drawTextElement, drawWhiteout } from './infrastructure/drawMarkup';
//////////////////////////////////////////////////////////////////////////////??COMPONENTS
import { LinkView, NoteView } from './presentation/annotationViews';
import LinkDialog from './presentation/LinkDialog';
import SignatureDialog from './presentation/SignatureDialog';
import { HighlightView, ImageView, PathView, ShapeView, TextElementView, WhiteoutView } from './presentation/views';
////////////////////////////////////////////////////////////////////////////////////////??

/** Moves something by its corner. */
const moved = <E extends EditorElement & Point>(el: E, dx: number, dy: number): E => ({ ...el, x: el.x + dx, y: el.y + dy });
/** Something with a corner and no extent of its own is turned by that corner. */
const turned = <E extends EditorElement & Point>(el: E, turn: (p: Point) => Point): E => ({ ...el, ...turn({ x: el.x, y: el.y }) });

/** What has a colour and no type takes the colour alone from the style controls. */
const coloured = <E extends EditorElement & { color: string }>(): Required<Pick<ElementKind<E>, 'style' | 'restyle'>> => ({
  style: ({ color }) => ({ color }),
  restyle: (el, { color = el.color }) => (color === el.color ? el : { ...el, color }),
});

const NARROWEST_TEXT = 24;

const textKind: ElementKind<TextElement> = {
  type: 'text',
  layer: 20,
  render: (el, ctx) => createElement(TextElementView, { el, ctx }),
  draw: drawTextElement,
  bounds: ({ x, y, w, size, font, text }) => ({ x, y, w, h: wrapLines(text, w, line => measureText(line, size, font)).length * size * TEXT_LINE_HEIGHT }),
  move: moved,
  resize: (el, { x, y, w }) => ({ ...el, x, y, w: Math.max(NARROWEST_TEXT, w) }),
  rotatePage: turned,
  open: el => openTextBox(el.id),
  style: ({ font, size, color }) => ({ ...font, size, color }),
  restyle: (el, { size = el.size, color = el.color, family = el.font.family, bold = el.font.bold, italic = el.font.italic }) => ({
    ...el,
    size,
    color,
    font: { family, bold, italic } satisfies FontSpec,
  }),
};

const whiteoutKind: ElementKind<WhiteoutElement> = {
  type: 'whiteout',
  layer: 5,
  render: (el, ctx) => createElement(WhiteoutView, { el, ctx }),
  draw: drawWhiteout,
  ...boxGeometry<WhiteoutElement>(),
};

const highlightKind: ElementKind<HighlightElement> = {
  type: 'highlight',
  layer: 15,
  render: (el, ctx) => createElement(HighlightView, { el, ctx }),
  draw: drawHighlight,
  ...boxGeometry<HighlightElement>(),
  ...coloured<HighlightElement>(),
};

const pathKind: ElementKind<PathElement> = {
  type: 'path',
  layer: 25,
  render: (el, ctx) => createElement(PathView, { el, ctx }),
  draw: drawPath,
  bounds: ({ points }) => {
    if (!points.length) return null;
    const xs = points.map(p => p.x);
    const ys = points.map(p => p.y);
    const [x, y] = [Math.min(...xs), Math.min(...ys)];
    return { x, y, w: Math.max(...xs) - x, h: Math.max(...ys) - y };
  },
  move: (el, dx, dy) => ({ ...el, points: el.points.map(p => ({ x: p.x + dx, y: p.y + dy })) }),
  rotatePage: (el, turn) => ({ ...el, points: el.points.map(turn) }),
  ...coloured<PathElement>(),
};

const shapeKind: ElementKind<ShapeElement> = {
  type: 'shape',
  layer: 24,
  render: (el, ctx) => createElement(ShapeView, { el, ctx }),
  draw: drawShape,
  bounds: ({ x, y, w, h }) => normRect({ x, y, w, h }),
  move: moved,
  // The handles set the box around it, and the signs of a line's size say which way it runs inside.
  resize: (el, { x, y, w, h }) => ({ ...el, x, y, ...(isDirected(el.shape) ? { w: Math.sign(el.w || 1) * w, h: Math.sign(el.h || 1) * h } : { w, h }) }),
  rotatePage: (el, turn) => {
    const from = turn({ x: el.x, y: el.y });
    const to = turn({ x: el.x + el.w, y: el.y + el.h });
    return { ...el, ...from, w: to.x - from.x, h: to.y - from.y };
  },
  ...coloured<ShapeElement>(),
};

const imageBox = boxGeometry<ImageElement>();
const imageKind: ElementKind<ImageElement> = {
  type: 'image',
  layer: 22,
  render: (el, ctx) => createElement(ImageView, { el, ctx }),
  draw: drawImage,
  ...imageBox,
  rotatePage: (el, turn, degrees) => ({ ...imageBox.rotatePage(el, turn), turn: addRotation(el.turn ?? 0, degrees) }),
};

const noteKind: ElementKind<NoteElement> = {
  type: 'note',
  layer: 30,
  annotation: true,
  render: (el, ctx) => createElement(NoteView, { el, ctx }),
  draw: drawNote,
  bounds: ({ x, y }) => ({ x, y, w: NOTE_SIZE, h: NOTE_SIZE }),
  move: moved,
  rotatePage: turned,
  ...coloured<NoteElement>(),
};

const linkKind: ElementKind<LinkElement> = {
  type: 'link',
  layer: 30,
  annotation: true,
  render: (el, ctx) => createElement(LinkView, { el, ctx }),
  draw: drawLink,
  open: askWhereTo,
  ...boxGeometry<LinkElement>(),
};

const textBoxSession: SessionKind<TextBoxSession> = { kind: 'element', commit: ({ id }) => finishTextBox(id) };

const SHAPES: { shape: ShapeKind; label: string; icon: string; hint: string }[] = [
  { shape: 'rect', label: 'Rectangle', icon: '▢', hint: 'Drag to draw a rectangle. Hold Shift for a square.' },
  { shape: 'ellipse', label: 'Ellipse', icon: '◯', hint: 'Drag to draw an ellipse. Hold Shift for a circle.' },
  { shape: 'line', label: 'Line', icon: '╱', hint: 'Drag to draw a line. Hold Shift to snap to 45 degrees.' },
  { shape: 'arrow', label: 'Arrow', icon: '↗', hint: 'Drag to draw an arrow. Hold Shift to snap to 45 degrees.' },
];

const tools: ToolDef[] = [
  {
    id: 'text',
    label: 'Add text',
    icon: '+T',
    group: 'insert',
    order: 20,
    behaviour: textBoxTool,
    hint: 'Click anywhere on a page to place a new text box. Drag its right edge to set the column width.',
  },
  {
    id: 'image',
    label: 'Image',
    icon: '▣',
    group: 'insert',
    order: 21,
    behaviour: imageTool,
    hint: 'Click where the image should go, then choose a PNG or JPEG. Drag its handles to resize.',
  },
  {
    id: 'signature',
    label: 'Sign',
    icon: '✍︎',
    group: 'insert',
    order: 22,
    task: 'sign',
    behaviour: signTool,
    hint: 'Click where the signature goes, then draw it, type it, or upload a photo of it.',
  },
  {
    id: 'whiteout',
    label: 'Whiteout',
    icon: '▭',
    group: 'annotate',
    order: 30,
    behaviour: whiteoutTool,
    hint: 'Drag over content to cover it. This hides content visually; use Redact to remove it.',
  },
  { id: 'highlight', label: 'Highlight', icon: 'H', group: 'annotate', order: 31, behaviour: highlightTool, hint: 'Drag over text to highlight it.' },
  { id: 'pen', label: 'Pen', icon: '✎', group: 'annotate', order: 32, behaviour: penTool, hint: 'Draw freehand on the page.' },
  {
    id: 'note',
    label: 'Note',
    icon: '☷',
    group: 'annotate',
    order: 33,
    behaviour: noteTool,
    hint: 'Click to drop a sticky note. It is written as a real PDF comment, not drawn on the page.',
  },
  {
    id: 'link',
    label: 'Link',
    icon: '⚭',
    group: 'annotate',
    order: 34,
    behaviour: linkTool,
    hint: 'Drag over the area that should be clickable, then give it a web address or a page.',
  },
  ...SHAPES.map(({ shape, ...shown }, i): ToolDef => ({ id: shape, ...shown, group: 'annotate', order: 40 + i, behaviour: shapeTool(shape) })),
];

export const markup: Contribution = {
  name: 'markup',
  elements: [textKind, whiteoutKind, highlightKind, pathKind, shapeKind, imageKind, noteKind, linkKind],
  sessions: [textBoxSession],
  tools,
  hosts: [
    { name: 'signature', Component: SignatureDialog },
    { name: 'link', Component: LinkDialog },
  ],
};
