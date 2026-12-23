////////////////////////////////////////////////////////////////////////////////??PACKAGES
import { act, fireEvent, screen, waitFor } from '@testing-library/react';
////////////////////////////////////////////////////////////////////////////////////??TEST
import { blankPages, editorWith, elements } from '../../../test/editor';
import { canvasOf, fileOf, installEngine, written } from '../../../test/engine';
import { renderApp } from '../../../test/harness';
import { element } from '../../../test/pdfs';
////////////////////////////////////////////////////////////////////////////////??CONTEXTS
import { openDocument, useDocument, type Page, type Rect } from '../../document';
import { CONTEXTS } from '../../all';
////////////////////////////////////////////////////////////////////////////////?USE-CASES
import { editor } from '../application/editorStore';
import { installContexts } from '../application/registry';
//////////////////////////////////////////////////////////////////////////////??COMPONENTS
import Desk from './Desk';
import PageView from './PageView';
////////////////////////////////////////////////////////////////////////////////////////??

const CROP: Rect = { x: 100, y: 50, w: 200, h: 120 };
const box = element({ id: 1, type: 'whiteout', pageId: 'p1', x: 110, y: 60, w: 40, h: 40 });
const cropped = (): Page[] => blankPages(1).map(page => ({ ...page, crop: CROP }));

const FirstPage = () => {
  const page = useDocument(s => s.pages[0]);
  return <PageView page={page} index={0} />;
};

const show = () => {
  const { container } = renderApp(<FirstPage />);
  const overlay = container.querySelector<HTMLElement>('[data-tool]')!;
  return { overlay, sheet: container.querySelector<HTMLElement>('[data-page]')!, canvas: container.querySelector('canvas')! };
};

describe('a page that was cropped', () => {
  it('is as large as its window, with everything on it where it was', () => {
    editorWith([box], cropped());
    editor.set({ tool: 'select', zoom: 2 });
    const { sheet, overlay, canvas } = show();
    expect(sheet).toHaveStyle({ width: '400px', height: '240px' });
    expect(sheet).toHaveAttribute('data-cropped');
    expect(canvas).toHaveStyle({ width: '400px', height: '240px' });
    // The layer that everything lies on is the whole page, moved behind the window.
    expect(overlay).toHaveStyle({ left: '-200px', top: '-100px', width: '800px', height: '600px' });
    expect(overlay.firstElementChild).toHaveStyle({ left: '220px', top: '120px' });
  });

  it('takes a press where it is seen, in the coordinates of the whole page', () => {
    editorWith([], cropped());
    editor.set({ tool: 'whiteout', zoom: 2 });
    const { overlay } = show();
    // As the browser has it: the window begins at 30, 40 on the screen, and the layer that far before it.
    overlay.getBoundingClientRect = () => new DOMRect(30 - 200, 40 - 100, 800, 600);
    fireEvent.pointerDown(overlay, { clientX: 50, clientY: 60 });
    fireEvent.pointerMove(overlay, { clientX: 130, clientY: 100 });
    fireEvent.pointerUp(overlay, { clientX: 130, clientY: 100 });
    expect(elements()).toMatchObject([{ x: 110, y: 60, w: 40, h: 20 }]);
  });

  it('is shown whole while a tool is in hand that has to show what is hidden', () => {
    editorWith([box], cropped());
    installContexts([
      ...CONTEXTS,
      { name: 'test', tools: [{ id: 'whole', label: 'W', icon: (() => null) as never, hint: '', group: 'insert', order: 99, behaviour: { wholePage: true } }] },
    ]);
    const { sheet, overlay } = show();
    act(() => editor.set({ tool: 'whole' }));
    expect(sheet).toHaveStyle({ width: '400px', height: '300px' });
    expect(sheet).not.toHaveAttribute('data-cropped');
    expect(overlay).toHaveStyle({ left: '0px', top: '0px' });
  });

  it('is drawn no larger than its window, and what is drawn is that part of the page', async () => {
    editorWith([], blankPages(1));
    installEngine();
    await openDocument.get().openFile(fileOf(await (await written([{ lines: [['Hello there', 120, 200, 24]] }])).save()));
    const isOnPage = () => document.querySelector('canvas') !== null;
    vi.mocked(document.createElement).mockImplementation(((tag: string) =>
      tag === 'canvas' && isOnPage() ? canvasOf(1, 1) : Document.prototype.createElement.call(document, tag)) as typeof document.createElement);
    editor.set({ zoom: 1 });
    const { canvas } = show();
    const copied: { width: number; height: number; row: number[] }[] = [];
    canvas.getContext = (() => ({
      drawImage: (from: HTMLCanvasElement) => {
        const { width, height } = from;
        const y = height === 300 ? 92 : 92 - CROP.y;
        const x = height === 300 ? CROP.x : 0;
        copied.push({ width, height, row: [...from.getContext('2d')!.getImageData(x, y, CROP.w, 1).data] });
      },
    })) as never;
    act(() => openDocument.get().commit(s => ({ ...s, pages: s.pages.map(page => ({ ...page })) })));
    await waitFor(() => expect(copied).toMatchObject([{ width: 400, height: 300 }]));
    act(() => openDocument.get().commit(s => ({ ...s, pages: s.pages.map(page => ({ ...page, crop: CROP })) })));
    await waitFor(() => expect(copied.at(-1)).toMatchObject({ width: 200, height: 120 }));
    expect(copied[0].row.some((value, i) => i % 4 === 0 && value < 80)).toBe(true);
    expect(copied.at(-1)!.row).toEqual(copied[0].row);
  });
});

describe('what is looked at', () => {
  it('stays where it is when a tool shows pages whole, and when it is put down', () => {
    editorWith([], [...cropped(), ...blankPages(2).slice(1)]);
    editor.set({ tool: 'select', zoom: 1, activePageId: 'p2' });
    renderApp(<Desk ref={null} onOpen={() => undefined} onPick={() => undefined} />);
    const desk = screen.getByRole('main');
    // The second page is lower by what the first shows more of: 300 high as a whole, and 120 cropped.
    const { getBoundingClientRect } = Element.prototype;
    vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function rect(this: Element) {
      if (!this.matches('[data-page-id="p2"] [data-tool]')) return getBoundingClientRect.call(this);
      const [first] = desk.querySelectorAll<HTMLElement>('[data-page]');
      return new DOMRect(0, Number.parseFloat(first.style.height) - desk.scrollTop, 400, 300);
    });
    desk.scrollTop = 100;
    act(() => editor.get().setTool('crop'));
    expect(desk.scrollTop).toBe(280);
    act(() => editor.get().setTool('pen'));
    expect(desk.scrollTop).toBe(100);
    act(() => editor.get().setTool('note'));
    expect(desk.scrollTop).toBe(100);
  });

  it('is the place on a page that was asked for, or its beginning where its window hides that', () => {
    editorWith([], cropped());
    editor.set({ zoom: 2 });
    renderApp(<Desk ref={null} onOpen={() => undefined} onPick={() => undefined} />);
    const shell = document.querySelector<HTMLElement>('[data-page-id="p1"]')!;
    const overlay = shell.querySelector<HTMLElement>('[data-tool]')!;
    // The name of the page is over it, 20 high, and the whole page begins above its window.
    vi.spyOn(shell, 'getBoundingClientRect').mockReturnValue(new DOMRect(0, 50, 400, 20 + CROP.h * 2));
    vi.spyOn(overlay, 'getBoundingClientRect').mockReturnValue(new DOMRect(0, 70 - CROP.y * 2, 800, 600));
    const margins: string[] = [];
    vi.spyOn(Element.prototype, 'scrollIntoView').mockImplementation(function scroll(this: Element) {
      margins.push((this as HTMLElement).style.scrollMarginTop);
    });
    for (const top of [CROP.y + 50, CROP.y + 1, CROP.y - 20, CROP.y + CROP.h + 1, undefined]) act(() => editor.get().showPage('p1', top));
    expect(margins).toEqual(['-96px', '0px', '0px', '0px', '0px']);
    expect(shell.style.scrollMarginTop).toBe('');
  });

  it('does not move under the pointer that presses it, and is brought into view when it is chosen elsewhere', () => {
    editorWith([], blankPages(2));
    editor.set({ tool: 'whiteout', zoom: 1, activePageId: 'p1' });
    const { container } = renderApp(<Desk ref={null} onOpen={() => undefined} onPick={() => undefined} />);
    const scrolled = vi.spyOn(Element.prototype, 'scrollIntoView').mockImplementation(() => undefined);
    const second = container.querySelector('[data-page-id="p2"] [data-tool]')!;
    fireEvent.pointerDown(second, { clientX: 5, clientY: 5 });
    expect(editor.get().activePageId).toBe('p2');
    expect(scrolled).not.toHaveBeenCalled();
    act(() => editor.set({ activePageId: 'p1' }));
    act(() => editor.set({ activePageId: 'p2' }));
    expect(scrolled).toHaveBeenCalledTimes(2);
  });
});
