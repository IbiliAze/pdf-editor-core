////////////////////////////////////////////////////////////////////////////////??CONTEXTS
import { openDocument, wholeOf, windowOf, type Page, type Point, type Rect } from '../../document';
////////////////////////////////////////////////////////////////////////////////?USE-CASES
import { editor, TOOLS_PANEL } from './editorStore';
import { toolById } from './registry';
////////////////////////////////////////////////////////////////////////////////////////??

/** Mantine's `md`, as the stylesheets have it: under it the tools and panels are sheets over the document. */
export const NARROW = 'not all and (min-width: 62em)';

export const showsWhole = (tool: string): boolean => toolById(tool)?.behaviour?.wholePage ?? false;

/** The part of a page that is on the desk: its window, or all of it for a tool that has to show what the window hides. */
export const shownPart = (page: Page, tool: string): Rect => (showsWhole(tool) ? wholeOf(page) : windowOf(page));

export interface PageInView {
  page: Page;
  /** The middle of what can be seen of it, in the page's display units. */
  middle: Point;
}

interface Seen {
  id: string;
  left: number;
  right: number;
  top: number;
  bottom: number;
}

/** The part of a page that is on the desk, from the page's own corner and at the size it is shown in. */
const seenOf = (shell: HTMLElement, desk: DOMRect): Seen => {
  const page = (shell.querySelector('[data-page]') ?? shell).getBoundingClientRect();
  return {
    id: shell.dataset.pageId ?? '',
    left: Math.max(page.left, desk.left) - page.left,
    right: Math.min(page.right, desk.right) - page.left,
    top: Math.max(page.top, desk.top) - page.top,
    bottom: Math.min(page.bottom, desk.bottom) - page.top,
  };
};

/**
 * The page that somebody is looking at, for what is done to "this page": the one that most can be seen of, and among
 * equals the one that was pressed last. Nothing when no document is open.
 */
export const pageInView = (): PageInView | null => {
  const { pages } = openDocument.get();
  const { activePageId, tool, zoom } = editor.get();
  const desk = document.querySelector('main');
  const area = desk?.getBoundingClientRect();
  const seen = area
    ? [...desk!.querySelectorAll<HTMLElement>('[data-page-id]')].map(shell => seenOf(shell, area)).filter(({ top, bottom }) => bottom > top)
    : [];
  seen.sort((a, b) => b.bottom - b.top - (a.bottom - a.top) || Number(b.id === activePageId) - Number(a.id === activePageId));

  const most = seen.at(0);
  const page = pages.find(({ id }) => id === (most?.id ?? activePageId)) ?? pages.at(0);
  if (!page) return null;
  const { x, y, w, h } = shownPart(page, tool);
  if (!most || most.id !== page.id) return { page, middle: { x: x + w / 2, y: y + h / 2 } };
  return { page, middle: { x: x + (most.left + most.right) / 2 / zoom, y: y + (most.top + most.bottom) / 2 / zoom } };
};

/** Brings into sight what the contexts keep under the tools. On a phone that is in the sheet of the tools. */
export const showFoot = (): void => {
  if (window.matchMedia(NARROW).matches) editor.get().openPanel(TOOLS_PANEL);
};
