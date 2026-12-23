////////////////////////////////////////////////////////////////////////////////??PACKAGES
import { create } from 'zustand';
////////////////////////////////////////////////////////////////////////////////??CONTEXTS
import { nid, openDocument, windowOf, type Page, type Point } from '../../document';
import { addElement, editor, pageInView, type ToolBehaviour } from '../../workspace';
//////////////////////////////////////////////////////////////////////////////////??DOMAIN
import { AS_DRAWN, crossesSides, MEASURE_COLOR, sizeFor, type MeasureElement, type Scale } from '../domain/measure';
import { constrained } from '../domain/shapes';
////////////////////////////////////////////////////////////////////////////////////////??

export const MEASURE_TOOL = 'measure';

/** Nearer than this, in px, a press is on the same corner, and a drag is a press with an unsteady hand. */
const NEAR = 8;
const STILL = 4;

interface Measuring {
  /** Where the pointer went down, until it is let go. */
  pressed: Point | null;
  /** The cross was moved with the arrow keys last, and not with the pointer. */
  isByKeys: boolean;
}

export const useMeasuring = create<Measuring>()(() => ({ pressed: null, isByKeys: false }));

/** What is being measured now. It is what is drawn, so that whatever takes that away ends the measuring too. */
const measuredNow = (): MeasureElement | null => {
  const live = editor.get().liveDraw;
  return live?.type === 'measure' ? live : null;
};
const openArea = (): MeasureElement | null => {
  const live = measuredNow();
  return live?.open ? live : null;
};
const draw = (el: MeasureElement | null): void => editor.set({ liveDraw: el });

const cornersOf = ({ points }: MeasureElement): Point[] => points.slice(0, -1);
const isWithin = (a: Point, b: Point, px: number): boolean => Math.hypot(a.x - b.x, a.y - b.y) * editor.get().zoom <= px;

const measureOn = (page: Page, points: Point[]): MeasureElement => ({
  id: nid(),
  type: 'measure',
  pageId: page.id,
  points,
  color: MEASURE_COLOR,
  size: sizeFor(page),
});

export const giveUpMeasuring = (): void => {
  useMeasuring.setState({ pressed: null });
  if (measuredNow()) draw(null);
};

const CROSSED = 'The sides of an area cannot cross. Press its corners in their order around it.';

/** Keeps what has been measured: the area within the corners that were set, or the distance between two. */
export const finishMeasuring = (): void => {
  const area = openArea();
  if (!area) return;
  const corners = cornersOf(area);
  if (corners.length > 1 && crossesSides(corners.slice(1), corners[0])) {
    editor.get().notify('info', CROSSED);
    return;
  }
  giveUpMeasuring();
  const { open: _open, ...el } = area;
  if (corners.length > 1) addElement({ ...el, points: corners }, { select: false });
};

/** Sets a corner where the cross is. On the first one, or on the last one again, it is the end. */
export const placeCorner = (): void => {
  const area = openArea();
  if (!area) return;
  const corners = cornersOf(area);
  const at = area.points[area.points.length - 1];
  const near = useMeasuring.getState().isByKeys ? 0 : NEAR;
  const isAgain = corners.length > 0 && isWithin(at, corners[corners.length - 1], near);
  if (isAgain || (corners.length > 1 && isWithin(at, corners[0], near))) {
    if (corners.length > 1) finishMeasuring();
  } else if (crossesSides(corners, at)) editor.get().notify('info', CROSSED);
  else draw({ ...area, points: [...corners, at, at] });
};

/** Takes the last corner back. */
export const takeCornerBack = (): void => {
  const area = openArea();
  if (area && area.points.length > 2) draw({ ...area, points: area.points.toSpliced(-2, 1) });
};

/** Moves the cross, no further than what is shown of the page. */
export const moveCross = (dx: number, dy: number): void => {
  const area = openArea();
  const page = openDocument.get().pages.find(({ id }) => id === area?.pageId);
  if (!area || !page) return;
  const { x, y, w, h } = windowOf(page);
  const from = area.points[area.points.length - 1];
  const to = { x: Math.min(x + w, Math.max(x, from.x + dx)), y: Math.min(y + h, Math.max(y, from.y + dy)) };
  useMeasuring.setState({ isByKeys: true });
  draw({ ...area, points: [...cornersOf(area), to] });
};

/** Takes up the tool with a cross in the middle of what is in view, for the arrow keys. */
export const measureWithKeys = (): void => {
  editor.get().setTool(MEASURE_TOOL);
  const seen = pageInView();
  if (!seen) return;
  useMeasuring.setState({ isByKeys: true });
  editor.set({ introduced: null, liveDraw: { ...measureOn(seen.page, [seen.middle]), open: true } });
  // A button that still has the focus would take Enter for itself.
  document.querySelector('main')?.focus({ preventScroll: true });
};

/** Where the pointer means, with Shift held: on a line at a multiple of 45 degrees from the last corner. */
const meant = (from: Point | undefined, to: Point, isStraight: boolean): Point => (from && isStraight ? constrained(from, to, 'line') : to);

export const measureTool: ToolBehaviour = {
  cursor: 'crosshair',
  draws: true,
  pointerDown: ({ page, point, event }) => {
    const area = openArea();
    if (area && area.pageId !== page.id) {
      const number = openDocument.get().pages.findIndex(({ id }) => id === area.pageId) + 1;
      editor.get().notify('info', `The area you began is on page ${number}. Finish it there, or press Escape to give it up.`);
      return;
    }
    useMeasuring.setState({ pressed: point, isByKeys: false });
    if (area) draw({ ...area, points: [...cornersOf(area), meant(cornersOf(area).at(-1), point, event.shiftKey)] });
    else draw(measureOn(page, [point, point]));
  },
  pointerMove: ({ page, point, event }) => {
    const live = measuredNow();
    if (live?.pageId !== page.id) return;
    const corners = cornersOf(live);
    useMeasuring.setState({ isByKeys: false });
    draw({ ...live, points: [...corners, meant(corners.at(-1), point, event.shiftKey)] });
  },
  // The page hears of this too when the pointer leaves it.
  pointerUp: () => {
    const live = measuredNow();
    if (!live || !useMeasuring.getState().pressed) return;
    useMeasuring.setState({ pressed: null });
    if (live.open) {
      placeCorner();
      return;
    }
    const [from, to] = live.points;
    if (isWithin(from, to, STILL)) draw({ ...live, points: [from, from], open: true });
    else {
      draw(null);
      addElement(live, { select: false });
    }
  },
};

export const scaleNow = (): Scale => openDocument.get().parts.measure ?? AS_DRAWN;

/** What the page is a drawing of. Everything that was measured goes by it, also what was measured before. */
export const setScale = (patch: Partial<Scale>): void => openDocument.get().setParts({ measure: { ...scaleNow(), ...patch } });
