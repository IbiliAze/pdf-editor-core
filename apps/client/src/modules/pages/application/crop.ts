////////////////////////////////////////////////////////////////////////////////??PACKAGES
import { create } from 'zustand';
////////////////////////////////////////////////////////////////////////////////??CONTEXTS
import { openDocument, windowOf, type Page, type Point, type Rect } from '../../document';
import { editor, pageInView, type ToolBehaviour } from '../../workspace';
//////////////////////////////////////////////////////////////////////////////////??DOMAIN
import { cropPages, frameBetween, largeEnough, marginsOf, reframed, type Grip, type Margins } from '../domain/crop';
////////////////////////////////////////////////////////////////////////////////////////??

export const CROP_TOOL = 'crop';

interface Cropping {
  /**
   * What would be left of a page, while it is being set. It is held with the page as it was drawn on: once that was turned,
   * cropped or taken out it is another one, and the frame is of nothing.
   */
  frame: { page: Page; rect: Rect } | null;
  /** The pages somebody is being asked about, and what to begin with. */
  asking: { pageIds: readonly string[]; margins: Margins } | null;
}

export const useCropping = create<Cropping>()(() => ({ frame: null, asking: null }));

export const frameOn = (page: Page): Rect | null => {
  const { frame } = useCropping.getState();
  return frame?.page === page ? frame.rect : null;
};

export const clearFrame = (): void => useCropping.setState({ frame: null });

/** Nearer than this, in px, is a press with an unsteady hand. */
const THRESHOLD = 4;

/** The drag that is under way: from where, with what in hand, and the frame as it was. */
let drag: { page: Page; from: Point; grip: Grip | null; before: Rect | null; started: boolean } | null = null;

const contains = ({ x, y, w, h }: Rect, p: Point): boolean => p.x >= x && p.x <= x + w && p.y >= y && p.y <= y + h;

/** Which handle was pressed. They lie over the page, and the press on one goes on to it. */
const gripAt = (target: EventTarget | null): Grip | null =>
  target instanceof HTMLElement ? ((target.closest<HTMLElement>('[data-grip]')?.dataset.grip as Grip | undefined) ?? null) : null;

/** Drag for a frame; drag its handles, or all of it from inside. Nothing is cropped until somebody says so. */
export const cropTool: ToolBehaviour = {
  cursor: 'crosshair',
  draws: true,
  wholePage: true,
  pointerDown: ({ page, point, event }) => {
    // The page would otherwise take the pointer leaving it for the end of the drag, and an edge is where a frame often ends.
    event.currentTarget.setPointerCapture?.(event.pointerId);
    const before = frameOn(page) ?? page.crop ?? null;
    if (before) useCropping.setState({ frame: { page, rect: before } });
    drag = { page, from: point, before, grip: gripAt(event.target) ?? (before && contains(before, point) ? 'move' : null), started: false };
  },
  pointerMove: ({ page, point }) => {
    if (drag?.page !== page) return;
    const { from, grip, before } = drag;
    const by = { x: point.x - from.x, y: point.y - from.y };
    drag.started ||= Math.hypot(by.x, by.y) * editor.get().zoom >= THRESHOLD;
    if (!drag.started) return;
    const rect = grip && before ? reframed(before, grip, by, page) : largeEnough(frameBetween(from, point, page), page);
    useCropping.setState({ frame: { page, rect } });
  },
  pointerUp: () => {
    drag = null;
  },
};

const HIDDEN = 'Cropped. What is outside is hidden, not removed. To remove something, use Redact.';

const listed = new Intl.ListFormat('en-GB');

/** Which of the pages stayed as they were, by their numbers. */
const tooSmallFor = (pages: readonly Page[], ids: readonly string[]): string => {
  const numbers = pages.flatMap(({ id }, index) => (ids.includes(id) ? [String(index + 1)] : []));
  return numbers.length === 1
    ? `Page ${numbers[0]} is too small for that and stays as it was. The others were cropped.`
    : `Pages ${listed.format(numbers)} are too small for that and stay as they were. The others were cropped.`;
};

/** Cuts so much off each side of these pages, or off as many of them as are large enough. */
export const cropThese = (ids: readonly string[], margins: Margins): void => {
  const { pages: before, commit } = openDocument.get();
  const { pages, tooSmall } = cropPages(before, ids, margins);
  const { notify, tool, setTool } = editor.get();
  if (tooSmall.length === ids.length) {
    notify('error', `Nothing would be left of ${ids.length === 1 ? 'this page' : 'these pages'}. Cut off less.`);
    return;
  }
  clearFrame();
  // That tool shows pages whole, and what was done would not be seen. What the next one does is no news here.
  if (tool === CROP_TOOL) {
    setTool('select');
    editor.set({ introduced: null });
  }
  if (pages.every((page, index) => page === before[index])) return;
  commit(s => ({ ...s, pages }));
  if (tooSmall.length) notify('error', tooSmallFor(pages, tooSmall));
  else if (pages.some(page => ids.includes(page.id) && page.crop)) notify('info', HIDDEN);
};

/** Crops the page with the frame on it to that. */
export const cropToFrame = (): void => {
  const { frame } = useCropping.getState();
  if (frame) cropThese([frame.page.id], marginsOf(frame.page, frame.rect));
};

export const showWhole = (ids: readonly string[]): void => cropThese(ids, { top: 0, right: 0, bottom: 0, left: 0 });

/** Asks how much to cut off, and of which pages: these to begin with. What the first of them shows now, or its frame, is filled in. */
export const askToCrop = (pageIds: readonly string[]): void => {
  const page = openDocument.get().pages.find(({ id }) => id === pageIds.at(0));
  if (page) useCropping.setState({ asking: { pageIds, margins: marginsOf(page, frameOn(page) ?? windowOf(page)) } });
};

export const isPageInViewCropped = (): boolean => Boolean(pageInView()?.page.crop);
