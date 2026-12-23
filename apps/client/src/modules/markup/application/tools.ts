////////////////////////////////////////////////////////////////////////////////??PACKAGES
import { create } from 'zustand';
////////////////////////////////////////////////////////////////////////////////??CONTEXTS
import { nid, normRect, type Point } from '../../document';
import { addElement, boxTool, editor, type ToolBehaviour } from '../../workspace';
////////////////////////////////////////////////////////////////////////////////?USE-CASES
import { offerComment, startWriting } from './commenting';
import { chooseImage, useSigning } from './images';
import { placeTextBox } from './textBoxes';
//////////////////////////////////////////////////////////////////////////////////??DOMAIN
import {
  HIGHLIGHT_COLOR,
  NOTE_COLOR,
  type HighlightElement,
  type LinkElement,
  type PathElement,
  type ShapeElement,
  type ShapeKind,
  type WhiteoutElement,
} from '../domain/elements';
import { constrained, isDirected } from '../domain/shapes';
////////////////////////////////////////////////////////////////////////////////////////??

export const textBoxTool: ToolBehaviour = {
  cursor: 'text',
  pointerDown: ({ page, point, event }) => {
    placeTextBox(page, point);
    // Otherwise the browser moves the focus as well, away from the box that just opened.
    event.preventDefault();
  },
};

/** What a drag has to come to in both directions before it counts. */
const larger = (least: number) => (width: number, height: number) => width > least && height > least;

export const whiteoutTool = boxTool<WhiteoutElement>({
  type: 'whiteout',
  make: ({ page, point }) => ({ id: nid(), type: 'whiteout', pageId: page.id, ...point, w: 0, h: 0 }),
  meant: larger(2),
});

export const highlightTool = boxTool<HighlightElement>({
  type: 'highlight',
  make: ({ page, point }) => ({ id: nid(), type: 'highlight', pageId: page.id, ...point, w: 0, h: 0, color: HIGHLIGHT_COLOR }),
  meant: larger(2),
  added: offerComment,
});

/** Movements smaller than this would make the file larger and the line no better. */
const PEN_STEP = 0.6;

export const penTool: ToolBehaviour = {
  cursor: 'crosshair',
  draws: true,
  pointerDown: ({ page, point }) => {
    const el: PathElement = { id: nid(), type: 'path', pageId: page.id, points: [point], color: editor.get().textStyle.color, width: 2 };
    editor.set({ liveDraw: el });
  },
  pointerMove: ({ page, point }) => {
    const live = editor.get().liveDraw;
    if (live?.type !== 'path' || live.pageId !== page.id) return;
    const last = live.points[live.points.length - 1];
    if (Math.hypot(point.x - last.x, point.y - last.y) < PEN_STEP) return;
    editor.set({ liveDraw: { ...live, points: [...live.points, point] } });
  },
  pointerUp: () => {
    const live = editor.get().liveDraw;
    editor.set({ liveDraw: null });
    if (live?.type === 'path' && live.points.length > 1) addElement(live, { select: false });
  },
};

/** What the next shape looks like. */
const SHAPE_STYLE = { color: '#dc2626', strokeWidth: 2, fill: null, opacity: 1 } satisfies Partial<ShapeElement>;
const SHAPE_LEAST = 3;

export const shapeTool = (shape: ShapeKind): ToolBehaviour =>
  boxTool<ShapeElement>({
    type: 'shape',
    make: ({ page, point }) => ({ id: nid(), type: 'shape', pageId: page.id, shape, ...point, w: 0, h: 0, ...SHAPE_STYLE }),
    end: (el, { point, event }) => (event.shiftKey ? constrained(el, point, shape) : point),
    // A line may be level, so one direction is enough.
    meant: (width, height) => width >= SHAPE_LEAST || height >= SHAPE_LEAST,
    finish: el => (isDirected(el.shape) ? el : normRect(el)),
  });

export const imageTool: ToolBehaviour = {
  cursor: 'copy',
  pointerDown: ({ page, point, event }) => {
    event.preventDefault();
    chooseImage(page, point);
  },
};

export const signTool: ToolBehaviour = {
  cursor: 'copy',
  pointerDown: ({ page, point, event }) => {
    event.preventDefault();
    useSigning.setState({ spot: { page, at: point } });
  },
};

export const noteTool: ToolBehaviour = {
  cursor: 'copy',
  pointerDown: ({ page, point, event }) => {
    event.preventDefault();
    const id = nid();
    addElement({ id, type: 'note', pageId: page.id, ...point, text: '', color: NOTE_COLOR });
    startWriting(id);
  },
};

/** The link that is being asked about: where should it lead? */
export const useLinkDialog = create<{ link: LinkElement | null }>()(() => ({ link: null }));

export const askWhereTo = (link: LinkElement): void => useLinkDialog.setState({ link });

export const linkTool = boxTool<LinkElement>({
  type: 'link',
  make: ({ page, point }: { page: { id: string }; point: Point }) => ({
    id: nid(),
    type: 'link',
    pageId: page.id,
    ...point,
    w: 0,
    h: 0,
    target: { kind: 'url', url: '' },
  }),
  meant: (width, height) => width >= 4 && height >= 4,
  added: askWhereTo,
  select: true,
});
