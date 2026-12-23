////////////////////////////////////////////////////////////////////////////////??PACKAGES
import { act, fireEvent, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
////////////////////////////////////////////////////////////////////////////////////??TEST
import { freshEditor } from '../../../test/editor';
import { renderApp } from '../../../test/harness';
////////////////////////////////////////////////////////////////////////////////??CONTEXTS
import type { PDFDocumentProxy, Rect } from '../../document';
////////////////////////////////////////////////////////////////////////////////?USE-CASES
import { comparison, NOTHING_COMPARED, type Comparison } from '../application/comparison';
import { goTo } from '../application/goTo';
//////////////////////////////////////////////////////////////////////////////////??DOMAIN
import type { Change } from '../domain/change';
//////////////////////////////////////////////////////////////////////////////??COMPONENTS
import ComparisonHost from './ComparisonHost';
import PageCanvas from './PageCanvas';
////////////////////////////////////////////////////////////////////////////////////////??

const { drawOnScreen } = vi.hoisted(() => ({ drawOnScreen: vi.fn(async (..._given: unknown[]): Promise<void> => undefined) }));
vi.mock('../infrastructure/drawOnScreen', () => ({ drawOnScreen }));

const [ONE, OTHER] = [{ name: 'one' }, { name: 'other' }] as unknown as PDFDocumentProxy[];
const sheet = { width: 600, height: 800 };
const box = (x: number, y: number): Rect => ({ x, y, w: 60, h: 20 });
const part = (page: number, ...boxes: Rect[]) => ({ text: 'thirty', places: [{ page, boxes }] });

/** The open document has a page put in after its first, and the last page of each stands beside the other's. */
const FOUND: Partial<Comparison> = {
  stage: 'done',
  a: { name: 'lease', doc: ONE, sheets: [sheet, sheet, { width: 800, height: 600 }] },
  b: { name: 'draft', doc: OTHER, sheets: [sheet, sheet] },
  pairs: [
    { a: 0, b: 0 },
    { a: 1, b: null },
    { a: 2, b: 1 },
  ],
  changes: [
    { id: 'word', kind: 'words', row: 0, a: part(0, box(60, 80)), b: part(0, box(90, 80), box(0, 100)) },
    { id: 'page', kind: 'page', row: 1, a: part(1), b: null },
    { id: 'gone', kind: 'words', row: 2, a: null, b: part(1, box(300, 400)) },
  ] as Change[],
};

const show = (more: Partial<Comparison> = {}) => {
  freshEditor();
  comparison.set({ ...NOTHING_COMPARED, ...FOUND, ...more });
  return renderApp(<ComparisonHost />);
};
const pages = () => screen.getByRole('region', { name: 'Pages' });
const desk = () => screen.getByRole('group', { name: 'The pages of both PDFs' });
const marks = (kind = '') => [...desk().querySelectorAll<HTMLElement>(`[aria-hidden][data-role]${kind}`)].filter(({ tagName }) => tagName === 'SPAN');

beforeEach(() => void drawOnScreen.mockClear());

describe('the pages of both', () => {
  it('stand beside each other, each with its name and with what has changed marked on it', () => {
    show();
    const [first, second, third] = within(desk()).getAllByRole('region');
    expect(first).toHaveAccessibleName('Page 1');
    expect(within(first).getByRole('img', { name: 'Page 1 of the earlier PDF' })).toBeInTheDocument();
    expect(within(first).getByRole('img', { name: 'Page 1 of the later PDF' })).toBeInTheDocument();
    expect(second).toHaveTextContent('The earlier PDF has no such page.');
    expect(third).toHaveAccessibleName('Page 3, page 2 before');
    // The smaller of two pages is as much smaller as it is on paper.
    expect(third.querySelector<HTMLElement>('[data-sheet="b-1"]')?.style.width).toBe('75%');
    expect(marks().map(({ dataset: { role }, style: { left, top, width, height } }) => [role, left, top, width, height])).toEqual([
      ['earlier', '15%', '10%', '10%', '2.5%'],
      ['earlier', '0%', '12.5%', '10%', '2.5%'],
      ['later', '10%', '10%', '10%', '2.5%'],
      ['earlier', '50%', '50%', '10%', '2.5%'],
    ]);
  });

  it('are gone to from a mark, and all marks of the change are shown as the one', async () => {
    show();
    await userEvent.click(marks()[1]);
    expect(comparison.get().current).toBe('word');
    expect(marks('[data-current]')).toHaveLength(3);
    act(() => goTo('page'));
    expect(marks('[data-current]')).toHaveLength(0);
  });

  it('scroll to a change, so that it is in the middle', () => {
    show();
    const scrolled = vi.spyOn(desk(), 'scrollTo').mockImplementation(() => undefined);
    Object.defineProperties(desk(), { clientWidth: { value: 900 }, clientHeight: { value: 500 }, scrollTop: { value: 100 }, scrollLeft: { value: 0 } });
    vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function (this: Element) {
      const at = this.getAttribute('data-sheet') ?? this.getAttribute('data-row') ?? '';
      const [left, top, width] = { 'a-0': [450, 60, 400], 'b-0': [10, 60, 400], 'b-1': [10, 1300, 300], '1': [0, 700, 900] }[at] ?? [0, 50, 900];
      return { left, top, width } as DOMRect;
    });
    const last = () => scrolled.mock.lastCall?.[0];
    // At 400 points for 600 of the page, the middle of the word is at (60, 60) on the page of the later one.
    act(() => goTo('word'));
    expect(last()).toEqual({ top: 100 + 10 + 60 - 250, left: 450 + 60 - 450 });
    // What only the earlier one has is shown there.
    act(() => goTo('gone'));
    expect(last()).toEqual({ top: 100 + 1250 + 205 - 250, left: 10 + 165 - 450 });
    // A whole page has no place on it, and is shown from its top.
    act(() => goTo('page'));
    expect(last()).toEqual({ top: 100 + 650 - 48 });
    act(() => comparison.set({ later: 'b' }));
    act(() => goTo('word'));
    expect(last()).toEqual({ top: 100 + 10 + 60 - 250, left: 10 + 80 - 450 });
    const { length } = scrolled.mock.calls;
    act(() => goTo('word'));
    expect(scrolled).toHaveBeenCalledTimes(length + 1);
    act(() => goTo('nothing of that name'));
    expect(scrolled).toHaveBeenCalledTimes(length + 1);
  });

  it('are laid over each other, with a slider for how much of the later one is seen', async () => {
    show();
    await userEvent.click(screen.getByRole('radio', { name: 'Overlaid' }));
    const own = () => desk().querySelector<HTMLElement>('[data-way]') as HTMLElement;
    expect(own().dataset.way).toBe('over');
    expect(own().style.getPropertyValue('--compare-blend')).toBe('0.5');
    // A page that has no other is not made paler by one that is not there.
    expect([...desk().querySelectorAll<HTMLElement>('[data-row="1"] canvas')].map(({ parentElement }) => parentElement?.dataset.role)).toEqual([undefined]);
    const slider = within(pages()).getByRole('slider', { name: 'How much of the later PDF is shown over the earlier one' });
    fireEvent.keyDown(slider, { key: 'End' });
    expect(own().style.getPropertyValue('--compare-blend')).toBe('1');
    await userEvent.click(within(pages()).getByRole('switch', { name: 'In two colours' }));
    expect(own()).toHaveAttribute('data-coloured');
    expect(within(pages()).queryByRole('slider')).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole('radio', { name: 'Side by side' }));
    expect(own()).not.toHaveAttribute('data-coloured');
  });

  it('are made larger and smaller in steps, and stop at both ends', async () => {
    show();
    const [out, more] = [within(pages()).getByRole('button', { name: 'Zoom out' }), within(pages()).getByRole('button', { name: 'Zoom in' })];
    expect(out).toBeDisabled();
    for (const size of ['150%', '200%', '300%', '400%']) {
      await userEvent.click(more);
      expect(pages()).toHaveTextContent(size);
    }
    expect(more).toBeDisabled();
    await userEvent.click(out);
    expect(pages()).toHaveTextContent('300%');
  });
});

describe('while it works', () => {
  it('says what it does, how far it is, and that it can be closed', async () => {
    show({ stage: 'working', pairs: [], changes: [], a: null, b: null, doing: 'Reading the pages', share: 0.25 });
    expect(screen.getByRole('status')).toHaveTextContent('Reading the pages…');
    expect(screen.getByRole('progressbar', { name: 'How much is done' })).toHaveAttribute('aria-valuenow', '25');
    await userEvent.click(screen.getByRole('button', { name: 'Close the comparison' }));
    expect(comparison.get().stage).toBe('closed');
  });

  it('shows what was found so far, and what could not be written of the open document', () => {
    show({ stage: 'working', doing: 'Comparing how the pages look: 1 of 3', share: 0.5, missing: ['A note on page 2 could not be written.'] });
    const list = within(screen.getByRole('complementary', { name: 'Changes' }));
    expect(list.getByRole('heading', { name: '3 changes so far' })).toBeInTheDocument();
    expect(list.getByText('Comparing how the pages look: 1 of 3')).toBeInTheDocument();
    expect(list.getByRole('alert')).toHaveTextContent('A note on page 2 could not be written.');
    expect(list.queryByRole('button', { name: 'Copy the list' })).not.toBeInTheDocument();
    act(() => comparison.set({ changes: [] }));
    expect(list.getByRole('heading', { name: 'No changes so far' })).toBeInTheDocument();
  });

  it('shows no pages without the two documents', () => {
    show({ a: null });
    expect(screen.queryByRole('group', { name: 'The pages of both PDFs' })).not.toBeInTheDocument();
  });
});

describe('the picture of a page', () => {
  /** Calls what watches the page, as the browser does when it is scrolled to and laid out. */
  const watching = () => {
    const [near, sizes]: [((is: boolean) => void)[], ((width: number) => void)[]] = [[], []];
    class Near {
      constructor(tell: (entries: { isIntersecting: boolean }[]) => void) {
        near.push(isIntersecting => tell([{ isIntersecting }]));
      }
      observe() {}
      disconnect() {}
    }
    class Size {
      constructor(tell: (entries: { contentRect: { width: number } }[]) => void) {
        sizes.push(width => tell([{ contentRect: { width } }]));
      }
      observe() {}
      disconnect() {}
    }
    vi.stubGlobal('IntersectionObserver', Near);
    vi.stubGlobal('ResizeObserver', Size);
    return { scroll: (is: boolean) => act(() => near[0](is)), widen: (width: number) => act(() => (sizes[0](width), vi.advanceTimersByTime(200), undefined)) };
  };

  it('is drawn when it is near to what is shown, once for a new size, and is let go of when it is far', () => {
    vi.useFakeTimers();
    vi.stubGlobal('devicePixelRatio', 2);
    const { scroll, widen } = watching();
    const { unmount } = renderApp(<PageCanvas doc={ONE} index={3} name="Page 4 of the later PDF" />);
    const canvas = screen.getByRole<HTMLCanvasElement>('img', { name: 'Page 4 of the later PDF' });
    widen(300.4);
    expect(drawOnScreen).not.toHaveBeenCalled();
    scroll(true);
    expect(drawOnScreen).toHaveBeenLastCalledWith(ONE, 3, 600, canvas, expect.any(AbortSignal));
    const signal = () => drawOnScreen.mock.lastCall?.[4] as AbortSignal;
    const first = signal();
    widen(450);
    expect(first.aborted).toBe(true);
    expect(drawOnScreen).toHaveBeenCalledTimes(2);
    [canvas.width, canvas.height] = [900, 1200];
    scroll(false);
    expect(signal().aborted).toBe(true);
    expect([canvas.width, canvas.height]).toEqual([1, 1]);
    scroll(true);
    unmount();
    expect(signal().aborted).toBe(true);
  });

  it('stays as it is when it could not be drawn, as when the comparison was closed under it', async () => {
    vi.useFakeTimers();
    drawOnScreen.mockRejectedValueOnce(new Error('gone'));
    const { scroll, widen } = watching();
    renderApp(<PageCanvas doc={OTHER} index={0} name="Page 1" />);
    widen(300);
    scroll(true);
    await act(async () => undefined);
    expect(screen.getByRole('img', { name: 'Page 1' })).toBeInTheDocument();
  });
});
