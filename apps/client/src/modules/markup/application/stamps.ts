////////////////////////////////////////////////////////////////////////////////??PACKAGES
import { create } from 'zustand';
////////////////////////////////////////////////////////////////////////////////??CONTEXTS
import { nid, openDocument, windowOf, type Page, type Point } from '../../document';
import { addElement, editor, type ToolBehaviour } from '../../workspace';
//////////////////////////////////////////////////////////////////////////////////??DOMAIN
import type { StampElement } from '../domain/elements';
import { STAMP_FONT, STAMP_SIZE } from '../domain/stamp';
////////////////////////////////////////////////////////////////////////////////////?INFRA
import { layOnScreen } from '../infrastructure/stampOnScreen';
////////////////////////////////////////////////////////////////////////////////////////??

/** What was chosen in the dialog. */
export interface StampChoice {
  /** The name of one of the usual ones, or null for one's own words. */
  usual: string | null;
  own: string;
  dated: boolean;
  /** Null for the colour that goes with the words. */
  color: string | null;
}

export type StampWords = Pick<StampElement, 'text' | 'date' | 'color'>;

interface Stamping {
  /** Where a stamp is about to go, or the one that is about to be changed. Null when nothing is asked. */
  asked: { page: Page; at: Point } | { stamp: StampElement } | null;
  /** What was stamped last, to begin with for the next one. It is kept for as long as this tab is open, and nowhere else. */
  last: StampChoice;
}

export const useStamping = create<Stamping>()(() => ({ asked: null, last: { usual: 'Approved', own: '', dated: false, color: null } }));

export const askForStamp = (page: Page, at: Point): void => useStamping.setState({ asked: { page, at } });
export const askToChange = (stamp: StampElement): void => useStamping.setState({ asked: { stamp } });

/** How much of a page's width or height a stamp may take when it is put down. */
const ROOM = 0.9;

/** Its middle where the page was pressed, all of it on what is shown of the page, and smaller when it would not fit there. */
const placed = (words: StampWords, page: Page, at: Point): StampElement => {
  const look = { ...words, font: STAMP_FONT, size: STAMP_SIZE };
  const full = layOnScreen(look);
  const shown = windowOf(page);
  const scale = Math.min(1, (shown.w * ROOM) / full.w, (shown.h * ROOM) / full.h);
  const within = (middle: number, extent: number, from: number, room: number) =>
    Math.min(Math.max(middle, from + (extent * scale) / 2), from + room - (extent * scale) / 2);
  return {
    id: nid(),
    type: 'stamp',
    pageId: page.id,
    ...look,
    x: within(at.x, full.w, shown.x, shown.w),
    y: within(at.y, full.h, shown.y, shown.h),
    size: STAMP_SIZE * scale,
  };
};

/** Puts the stamp on the page, or its new words into the one that was asked about. */
export const stampWith = (words: StampWords, last: StampChoice): void => {
  const { asked } = useStamping.getState();
  useStamping.setState({ asked: null, last });
  if (!asked) return;
  if ('page' in asked) {
    addElement(placed(words, asked.page, asked.at));
    return;
  }
  openDocument.get().updateElement(asked.stamp.id, el => (el.type === 'stamp' ? { ...el, date: undefined, ...words } : el));
};

/** The one stamp that is selected, when nothing else is. */
export const selectedStamp = (): StampElement | null => {
  const { selectedIds } = editor.get();
  const only = selectedIds.length === 1 ? openDocument.get().elements.find(({ id }) => id === selectedIds[0]) : undefined;
  return only?.type === 'stamp' ? only : null;
};

export const stampTool: ToolBehaviour = {
  cursor: 'copy',
  pointerDown: ({ page, point, event }) => {
    event.preventDefault();
    askForStamp(page, point);
  },
};
