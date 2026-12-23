////////////////////////////////////////////////////////////////////////////////////??TEST
import { blankPages, editorWith } from '../../../test/editor';
////////////////////////////////////////////////////////////////////////////////??CONTEXTS
import { openDocument } from '../../document';
////////////////////////////////////////////////////////////////////////////////?USE-CASES
import { editor, TOOLS_PANEL } from './editorStore';
import { pageInView, showFoot } from './view';
////////////////////////////////////////////////////////////////////////////////////////??

/** The desk from 100 to 700, and pages of 400 by 300 on it, each beginning where it is said to. */
const layOut = (tops: Record<string, number>, zoom = 1): void => {
  const rect = (left: number, top: number, width: number, height: number) => () => new DOMRect(left, top, width, height);
  const desk = document.createElement('main');
  desk.getBoundingClientRect = rect(0, 100, 600, 600);
  for (const [id, top] of Object.entries(tops)) {
    const shell = document.createElement('div');
    shell.dataset.pageId = id;
    const page = document.createElement('div');
    page.dataset.page = '';
    page.getBoundingClientRect = rect(100, top, 400 * zoom, 300 * zoom);
    shell.append(page);
    desk.append(shell);
  }
  document.body.replaceChildren(desk);
};

beforeEach(() => editorWith([], blankPages(3)));
afterEach(() => document.body.replaceChildren());

describe('the page that is in view', () => {
  it('is the one that most can be seen of, and its middle is that of the part that is seen', () => {
    layOut({ p1: -100, p2: 220, p3: 540 });
    editor.set({ activePageId: 'p1' });
    expect(pageInView()).toMatchObject({ page: { id: 'p2' }, middle: { x: 200, y: 150 } });
    layOut({ p1: -320, p2: 0, p3: 640 });
    // From 100 to 300 on the window: from 100 to 300 of the page.
    expect(pageInView()).toMatchObject({ page: { id: 'p2' }, middle: { x: 200, y: 200 } });
  });

  it('is, of two that can be seen whole, the one that was pressed last', () => {
    layOut({ p1: 100, p2: 400 });
    editor.set({ activePageId: 'p2' });
    expect(pageInView()?.page.id).toBe('p2');
    editor.set({ activePageId: 'p1' });
    expect(pageInView()?.page.id).toBe('p1');
  });

  it('is told in the page’s own units, however large it is shown', () => {
    layOut({ p1: 100 }, 2);
    editor.set({ zoom: 2 });
    // It is wider than the desk: 500 of its 800 are seen.
    expect(pageInView()?.middle).toEqual({ x: 125, y: 150 });
  });

  it('is told in the units of the whole page when it was cropped, by the part that is shown', () => {
    openDocument.set({ pages: blankPages(3).map(page => ({ ...page, crop: { x: 200, y: 100, w: 100, h: 50 } })) });
    layOut({ p1: 100 });
    document.querySelector('[data-page]')!.getBoundingClientRect = () => new DOMRect(100, 100, 100, 50);
    expect(pageInView()?.middle).toEqual({ x: 250, y: 125 });
    document.body.replaceChildren();
    expect(pageInView()?.middle).toEqual({ x: 250, y: 125 });
  });

  it('is the one that was pressed last, or the first, where nothing is laid out, and none without a document', () => {
    editor.set({ activePageId: 'p3' });
    expect(pageInView()).toMatchObject({ page: { id: 'p3' }, middle: { x: 200, y: 150 } });
    editor.set({ activePageId: 'gone' });
    expect(pageInView()?.page.id).toBe('p1');
    editorWith([], []);
    expect(pageInView()).toBeNull();
  });
});

describe('what is kept under the tools', () => {
  const onWindow = (isNarrow: boolean) => vi.stubGlobal('matchMedia', () => ({ matches: isNarrow }));

  it('is in a sheet on a phone, which is opened to show it, and in sight elsewhere', () => {
    onWindow(false);
    showFoot();
    expect(editor.get().panel).not.toBe(TOOLS_PANEL);
    onWindow(true);
    showFoot();
    expect(editor.get().panel).toBe(TOOLS_PANEL);
  });
});
