////////////////////////////////////////////////////////////////////////////////??PACKAGES
import { IconArrowUpRight, IconLetterCase, IconLine, IconLink, IconNote, IconPhoto, IconSignature, IconSquare } from '@eightmile/icons/dynamic';
import type { Icon } from '@eightmile/icons';
import { createElement } from 'react';
////////////////////////////////////////////////////////////////////////////////??CONTEXTS
import { addRotation, measureText, normRect, openDocument, sid, unionRect, wrapLines, type EditorElement, type FontSpec, type Point, type TextStyle } from '../document';
import {
  boxGeometry,
  editor,
  pageInView,
  type Command,
  type Contribution,
  type ElementKind,
  type PageInView,
  type SessionKind,
  type ToolDef,
} from '../workspace';
////////////////////////////////////////////////////////////////////////////////?USE-CASES
import { commentOnPage, selectedToComment, startWriting } from './application/commenting';
import { useSigning } from './application/images';
import { lineMarkTool } from './application/lineMarks';
import { MEASURE_TOOL, measureTool, measureWithKeys } from './application/measuring';
import { askForStamp, askToChange, selectedStamp, stampTool } from './application/stamps';
import { openTextBox, finishTextBox } from './application/textBoxes';
import { askWhereTo, highlightTool, imageTool, linkTool, noteTool, penTool, shapeTool, signTool, textBoxTool, whiteoutTool } from './application/tools';
//////////////////////////////////////////////////////////////////////////////////??DOMAIN
import {
  NOTE_SIZE,
  TEXT_LINE_HEIGHT,
  type HighlightElement,
  type ImageElement,
  type LineMarkElement,
  type LinkElement,
  type NoteElement,
  type PathElement,
  type ShapeElement,
  type ShapeKind,
  type StampElement,
  type TextBoxSession,
  type TextElement,
  type WhiteoutElement,
} from './domain/elements';
import { commentOf, copiedComment, withComment } from './domain/comments';
import type { MeasureElement } from './domain/measure';
import { isDirected } from './domain/shapes';
////////////////////////////////////////////////////////////////////////////////////?INFRA
import { drawLink, drawNote } from './infrastructure/drawAnnotations';
import { drawMeasure } from './infrastructure/drawMeasure';
import { drawImage, drawPath, drawShape, drawTextElement, drawWhiteout } from './infrastructure/drawMarkup';
import { drawHighlight, drawLineMark } from './infrastructure/drawMarks';
import { drawStamp } from './infrastructure/drawStamp';
import { imageHides, shapeHides, stampWords, textBoxWords } from './infrastructure/markupWords';
import { measureHides, measureWords } from './infrastructure/measureOnScreen';
import { boundsOfStamp } from './infrastructure/stampOnScreen';
//////////////////////////////////////////////////////////////////////////////??COMPONENTS
import { IconEllipse, IconHighlighter, IconPen, IconRuler, IconStamp, IconStrikeOut, IconUnderline, IconWhiteout } from '../../components/icons';
import { LinkView, NoteView } from './presentation/annotationViews';
import LinkDialog from './presentation/LinkDialog';
import MeasureBar from './presentation/MeasureBar';
import MeasureView from './presentation/MeasureView';
import SignatureDialog from './presentation/SignatureDialog';
import StampDialog from './presentation/StampDialog';
import StampView from './presentation/StampView';
import { HighlightView, ImageView, LineMarkView, PathView, ShapeView, TextElementView, WhiteoutView } from './presentation/views';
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

/** What somebody said about it, and that a copy of it is another comment, which nobody has answered yet. */
const said = <E extends EditorElement>(): Required<Pick<ElementKind<E>, 'speaks' | 'copied'>> => ({
  speaks: el => commentOf(el) !== undefined,
  copied: copies => copies.map(copy => withComment(copy, copiedComment(commentOf(copy), sid('comment'))) as E),
});

/** What is made of words takes all of it. */
const styled = <E extends EditorElement & { size: number; color: string; font: FontSpec }>(
  el: E,
  { size = el.size, color = el.color, family = el.font.family, bold = el.font.bold, italic = el.font.italic }: Partial<TextStyle>,
): E => ({ ...el, size, color, font: { family, bold, italic } });

const NARROWEST_TEXT = 24;

const textKind: ElementKind<TextElement> = {
  type: 'text',
  layer: 20,
  render: (el, ctx) => createElement(TextElementView, { el, ctx }),
  draw: drawTextElement,
  words: textBoxWords,
  bounds: ({ x, y, w, size, font, text }) => ({ x, y, w, h: wrapLines(text, w, line => measureText(line, size, font)).length * size * TEXT_LINE_HEIGHT }),
  move: moved,
  resize: (el, { x, y, w }) => ({ ...el, x, y, w: Math.max(NARROWEST_TEXT, w) }),
  rotatePage: turned,
  open: el => openTextBox(el.id),
  style: ({ font, size, color }) => ({ ...font, size, color }),
  restyle: styled,
};

const whiteoutKind: ElementKind<WhiteoutElement> = {
  type: 'whiteout',
  layer: 5,
  render: (el, ctx) => createElement(WhiteoutView, { el, ctx }),
  draw: drawWhiteout,
  hides: ({ x, y, w, h }) => [normRect({ x, y, w, h })],
  ...boxGeometry<WhiteoutElement>(),
};

const highlightKind: ElementKind<HighlightElement> = {
  type: 'highlight',
  layer: 15,
  render: (el, ctx) => createElement(HighlightView, { el, ctx }),
  draw: drawHighlight,
  open: ({ id }) => startWriting(id),
  ...said<HighlightElement>(),
  ...boxGeometry<HighlightElement>(),
  ...coloured<HighlightElement>(),
};

const lineMarkKind: ElementKind<LineMarkElement> = {
  type: 'linemark',
  layer: 15,
  render: (el, ctx) => createElement(LineMarkView, { el, ctx }),
  draw: drawLineMark,
  open: ({ id }) => startWriting(id),
  ...said<LineMarkElement>(),
  bounds: ({ rects }) => unionRect([...rects]),
  move: (el, dx, dy) => ({ ...el, rects: el.rects.map(rect => ({ ...rect, x: rect.x + dx, y: rect.y + dy })) }),
  rotatePage: (el, turn, degrees) => ({
    ...el,
    rects: el.rects.map(({ x, y, w, h }) => {
      const [a, b] = [turn({ x, y }), turn({ x: x + w, y: y + h })];
      return normRect({ ...a, w: b.x - a.x, h: b.y - a.y });
    }),
    turn: addRotation(el.turn ?? 0, degrees),
  }),
  ...coloured<LineMarkElement>(),
};

/** What is made of points goes where they go. */
const pointGeometry = <E extends EditorElement & { points: Point[] }>(): Required<Pick<ElementKind<E>, 'bounds' | 'move' | 'rotatePage'>> => ({
  bounds: ({ points }) => {
    if (!points.length) return null;
    const xs = points.map(p => p.x);
    const ys = points.map(p => p.y);
    const [x, y] = [Math.min(...xs), Math.min(...ys)];
    return { x, y, w: Math.max(...xs) - x, h: Math.max(...ys) - y };
  },
  move: (el, dx, dy) => ({ ...el, points: el.points.map(p => ({ x: p.x + dx, y: p.y + dy })) }),
  rotatePage: (el, turn) => ({ ...el, points: el.points.map(turn) }),
});

const pathKind: ElementKind<PathElement> = {
  type: 'path',
  layer: 25,
  render: (el, ctx) => createElement(PathView, { el, ctx }),
  draw: drawPath,
  ...pointGeometry<PathElement>(),
  ...coloured<PathElement>(),
};

const measureKind: ElementKind<MeasureElement> = {
  type: 'measure',
  layer: 27,
  render: (el, ctx) => createElement(MeasureView, { el, ctx }),
  draw: drawMeasure,
  words: measureWords,
  hides: measureHides,
  ...pointGeometry<MeasureElement>(),
  style: ({ size, color }) => ({ size, color }),
  restyle: (el, { size = el.size, color = el.color }) => (size === el.size && color === el.color ? el : { ...el, size, color }),
};

const shapeKind: ElementKind<ShapeElement> = {
  type: 'shape',
  layer: 24,
  render: (el, ctx) => createElement(ShapeView, { el, ctx }),
  draw: drawShape,
  hides: shapeHides,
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
  hides: (el, { assets }) => imageHides(el, assets),
  ...imageBox,
  rotatePage: (el, turn, degrees) => ({ ...imageBox.rotatePage(el, turn), turn: addRotation(el.turn ?? 0, degrees) }),
};

const tenth = (n: number): number => Math.round(n * 10) / 10;

const stampKind: ElementKind<StampElement> = {
  type: 'stamp',
  layer: 26,
  inProportion: true,
  render: (el, ctx) => createElement(StampView, { el, ctx }),
  draw: drawStamp,
  words: stampWords,
  bounds: boundsOfStamp,
  move: moved,
  resize: (el, { x, y, w, h }) => ({ ...el, x: x + w / 2, y: y + h / 2, size: (el.size * w) / boundsOfStamp(el).w }),
  rotatePage: (el, turn, degrees) => ({ ...turned(el, turn), turn: addRotation(el.turn ?? 0, degrees) }),
  open: askToChange,
  style: ({ font, size, color }) => ({ ...font, size: tenth(size), color }),
  restyle: styled,
};

const noteKind: ElementKind<NoteElement> = {
  type: 'note',
  layer: 30,
  annotation: true,
  render: (el, ctx) => createElement(NoteView, { el, ctx }),
  draw: drawNote,
  ...said<NoteElement>(),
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

const SHAPES: { shape: ShapeKind; label: string; icon: Icon; hint: string }[] = [
  { shape: 'rect', label: 'Rectangle', icon: IconSquare, hint: 'Drag to draw a rectangle. Hold Shift for a square.' },
  { shape: 'ellipse', label: 'Ellipse', icon: IconEllipse, hint: 'Drag to draw an ellipse. Hold Shift for a circle.' },
  { shape: 'line', label: 'Line', icon: IconLine, hint: 'Drag to draw a line. Hold Shift to snap to 45 degrees.' },
  { shape: 'arrow', label: 'Arrow', icon: IconArrowUpRight, hint: 'Drag to draw an arrow. Hold Shift to snap to 45 degrees.' },
];

const tools: ToolDef[] = [
  {
    id: 'text',
    label: 'Add text',
    icon: IconLetterCase,
    group: 'text',
    order: 12,
    behaviour: textBoxTool,
    hint: 'Click anywhere on a page to place a new text box. Drag its right edge to set the column width.',
  },
  {
    id: 'image',
    label: 'Image',
    icon: IconPhoto,
    group: 'insert',
    order: 21,
    behaviour: imageTool,
    hint: 'Click where the image should go, then choose a PNG or JPEG. Drag its handles to resize.',
  },
  {
    id: 'signature',
    label: 'Sign',
    icon: IconSignature,
    group: 'insert',
    order: 22,
    task: 'sign',
    behaviour: signTool,
    hint: 'Click where the signature goes, then draw it, type it, or upload a photo of it.',
  },
  {
    id: 'stamp',
    label: 'Stamp',
    icon: IconStamp,
    group: 'insert',
    order: 23,
    behaviour: stampTool,
    hint: 'Click where the stamp goes, then choose what it says. Double-click a stamp to change it.',
  },
  {
    id: 'whiteout',
    label: 'Whiteout',
    icon: IconWhiteout,
    group: 'protect',
    order: 31,
    behaviour: whiteoutTool,
    hint: 'Drag over content to cover it. This hides content visually; use Redact to remove it.',
  },
  { id: 'highlight', label: 'Highlight', icon: IconHighlighter, group: 'markup', order: 40, behaviour: highlightTool, hint: 'Drag over text to highlight it.' },
  {
    id: 'underline',
    label: 'Underline',
    icon: IconUnderline,
    group: 'markup',
    order: 40.3,
    behaviour: lineMarkTool('underline'),
    hint: 'Drag over words to underline them. You can then say something about them.',
  },
  {
    id: 'strikeout',
    label: 'Strike out',
    icon: IconStrikeOut,
    group: 'markup',
    order: 40.6,
    behaviour: lineMarkTool('strikeout'),
    hint: 'Drag over words to draw a line through them. They stay in the file; use Redact to remove them.',
  },
  { id: 'pen', label: 'Pen', icon: IconPen, group: 'markup', order: 41, behaviour: penTool, hint: 'Draw freehand on the page.' },
  {
    id: 'note',
    label: 'Note',
    icon: IconNote,
    group: 'markup',
    order: 42,
    behaviour: noteTool,
    hint: 'Click to drop a sticky note. It is written as a real PDF comment, not drawn on the page.',
  },
  {
    id: 'link',
    label: 'Link',
    icon: IconLink,
    group: 'markup',
    order: 43,
    behaviour: linkTool,
    hint: 'Drag over the area that should be clickable, then give it a web address or a page.',
  },
  ...SHAPES.map(({ shape, ...shown }, i): ToolDef => ({ id: shape, ...shown, group: 'shapes', order: 50 + i, behaviour: shapeTool(shape) })),
  {
    id: MEASURE_TOOL,
    label: 'Measure',
    icon: IconRuler,
    group: 'page',
    order: 61,
    behaviour: measureTool,
    hint: 'Drag to measure a distance, or press the corners of an area one by one. Set the scale under the pages.',
  },
];

/** About how large a signature is when it is put down, to have it in the middle. */
const SIGNATURE = { w: 160, h: 60 };

/** Puts something in the middle of what is in view, and lets go of the tool in hand, so that it can be moved from there. */
const onThisPage = (put: (seen: PageInView) => void) => (): void => {
  const seen = pageInView();
  if (!seen) return;
  editor.get().setTool('select');
  put(seen);
};
const hasDocument = (): boolean => openDocument.get().pages.length > 0;

/** What the tools do where the page is pressed, for somebody who cannot press it, and what a double click does. */
const commands: Command[] = [
  {
    id: 'sign-page',
    label: 'Sign this page',
    words: 'signature signing name',
    order: 30,
    enabled: hasDocument,
    run: onThisPage(({ page, middle }) =>
      useSigning.setState({ spot: { page, at: { x: Math.max(0, middle.x - SIGNATURE.w / 2), y: Math.max(0, middle.y - SIGNATURE.h / 2) } } }),
    ),
  },
  {
    id: 'stamp-page',
    label: 'Stamp this page',
    words: 'approved draft confidential paid received copy date',
    order: 30,
    enabled: hasDocument,
    run: onThisPage(({ page, middle }) => askForStamp(page, middle)),
  },
  {
    id: 'comment-page',
    label: 'Comment on this page',
    words: 'note remark review sticky',
    order: 31,
    enabled: hasDocument,
    run: commentOnPage,
  },
  {
    id: 'comment-selection',
    label: 'Comment on the selection',
    words: 'note remark review highlight underline',
    order: 21,
    enabled: () => selectedToComment() !== undefined,
    run: () => {
      const el = selectedToComment();
      if (el) startWriting(el.id);
    },
  },
  {
    id: 'measure-with-keys',
    label: 'Measure with the arrow keys',
    words: 'distance area ruler scale length',
    order: 44,
    enabled: hasDocument,
    run: measureWithKeys,
  },
  {
    id: 'change-stamp',
    label: 'Change the stamp',
    words: 'edit words date',
    order: 21,
    enabled: () => selectedStamp() !== null,
    run: () => {
      const stamp = selectedStamp();
      if (stamp) askToChange(stamp);
    },
  },
];

export const markup: Contribution = {
  name: 'markup',
  elements: [textKind, whiteoutKind, highlightKind, lineMarkKind, pathKind, shapeKind, imageKind, noteKind, linkKind, stampKind, measureKind],
  sessions: [textBoxSession],
  commands,
  tools,
  hosts: [
    { name: 'signature', Component: SignatureDialog },
    { name: 'link', Component: LinkDialog },
    { name: 'stamp', Component: StampDialog },
    { name: 'measure', over: 'desk', Component: MeasureBar },
  ],
};
