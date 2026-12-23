////////////////////////////////////////////////////////////////////////////////??PACKAGES
import { act, fireEvent, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
////////////////////////////////////////////////////////////////////////////////////??TEST
import { blankPages, editorWith, elements } from '../../../test/editor';
import { renderApp } from '../../../test/harness';
////////////////////////////////////////////////////////////////////////////////??CONTEXTS
import { openDocument, useDocument } from '../../document';
import { boundsOf, editor, runCommand, type RenderCtx } from '../../workspace';
import { applyStyle, shownStyle } from '../../workspace/application/style';
import PageView from '../../workspace/presentation/PageView';
import { rotatePages } from '../../pages/application/pageActions';
////////////////////////////////////////////////////////////////////////////////?USE-CASES
import { finishMeasuring, measureWithKeys, moveCross, placeCorner, takeCornerBack } from '../application/measuring';
//////////////////////////////////////////////////////////////////////////////////??DOMAIN
import type { MeasureElement } from '../domain/measure';
//////////////////////////////////////////////////////////////////////////////??COMPONENTS
import MeasureBar from './MeasureBar';
import MeasureView from './MeasureView';
////////////////////////////////////////////////////////////////////////////////////////??

/** On the page, in centimetres. */
const CM = 72 / 2.54;
type Place = [x: number, y: number];

const Desk = () => (
  <main tabIndex={0}>
    {useDocument(s => s.pages).map((page, index) => (
      <PageView key={page.id} page={page} index={index} />
    ))}
    <MeasureBar />
  </main>
);

const show = (tool = 'measure', count = 1) => {
  editorWith([], blankPages(count));
  editor.set({ tool });
  renderApp(<Desk />);
};
const layer = (page = 0) => document.querySelectorAll<HTMLElement>('[data-tool]')[page];
const at = ([x, y]: Place, more = {}) => ({ clientX: x * CM, clientY: y * CM, ...more });
const drag = (from: Place, to: Place, more = {}) => {
  fireEvent.pointerDown(layer(), at(from, more));
  fireEvent.pointerMove(layer(), at(to, more));
  fireEvent.pointerUp(layer(), at(to, more));
};
const press = (place: Place, { page = 0, ...more }: { page?: number; shiftKey?: boolean } = {}) => {
  fireEvent.pointerMove(layer(page), at(place, more));
  fireEvent.pointerDown(layer(page), at(place, more));
  fireEvent.pointerUp(layer(page), at(place, more));
};
const measured = () => elements() as MeasureElement[];
const said = () => screen.queryAllByRole('img').map(node => node.getAttribute('aria-label'));
const live = () => editor.get().liveDraw as MeasureElement | null;
const inCm = ({ points }: MeasureElement) => points.map(({ x, y }) => [Math.round((x / CM) * 100) / 100, Math.round((y / CM) * 100) / 100]);
const notice = () => editor.get().notice?.msg;

describe('measuring a distance', () => {
  it('is dragging from one end to the other, with the number on the page all the while', () => {
    show();
    fireEvent.pointerDown(layer(), at([1, 1]));
    expect(said()).toEqual(['Measuring']);
    fireEvent.pointerMove(layer(), at([4, 5]));
    expect(said()).toEqual(['Distance 5.00 cm']);
    fireEvent.pointerUp(layer(), at([4, 5]));
    expect(live()).toBeNull();
    expect(measured()).toMatchObject([{ type: 'measure', pageId: 'p1', size: 10 }]);
    expect(said()).toEqual(['Distance 5.00 cm']);
    // The tool stays in hand, for the next one.
    expect(editor.get().tool).toBe('measure');
  });

  it('is on a straight line with Shift', () => {
    show();
    drag([1, 1], [5, 1.4], { shiftKey: true });
    expect(inCm(measured()[0])).toEqual([
      [1, 1],
      [5.02, 1],
    ]);
  });

  it('ends where the pointer leaves the page, once', () => {
    show();
    fireEvent.pointerDown(layer(), at([1, 1]));
    fireEvent.pointerMove(layer(), at([3, 1]));
    fireEvent.pointerLeave(layer());
    fireEvent.pointerUp(layer(), at([3, 1]));
    expect(measured()).toHaveLength(1);
  });

  it('is of no pointer that only passes', () => {
    show();
    fireEvent.pointerMove(layer(), at([3, 1]));
    fireEvent.pointerUp(layer(), at([3, 1]));
    expect([live(), measured()]).toEqual([null, []]);
  });
});

describe('measuring an area', () => {
  const SQUARE: Place[] = [
    [1, 1],
    [4, 1],
    [4, 4],
    [1, 4],
  ];

  it('is pressing its corners, and the first one again', () => {
    show();
    SQUARE.forEach(place => press(place));
    expect(said()).toEqual(['Area 9.00 cm²']);
    expect(screen.getByRole('group', { name: 'Measuring' })).toHaveTextContent('Side 3.00 cm · Area 9.00 cm²');
    fireEvent.pointerMove(layer(), at([1, 2]));
    expect(screen.getByRole('group', { name: 'Measuring' })).toHaveTextContent('Side 2.00 cm · Area');
    press([1.1, 1.1]);
    expect(live()).toBeNull();
    expect(measured()).toHaveLength(1);
    expect(measured()[0]).not.toHaveProperty('open');
    expect(inCm(measured()[0])).toEqual(SQUARE);
    // One step to undo.
    expect(openDocument.get().past).toHaveLength(1);
  });

  it.each([
    ['with the button', () => userEvent.click(screen.getByRole('button', { name: 'Finish' }))],
    ['with Enter', () => userEvent.keyboard('{Enter}')],
    ['with a second press on the last corner', async () => press([4, 4])],
  ])('can be ended %s', async (_, end) => {
    show();
    SQUARE.slice(0, 3).forEach(place => press(place));
    await end();
    expect(said()).toEqual(['Area 4.50 cm²']);
    expect(measured()).toHaveLength(1);
  });

  it('is a distance when it ends with two', async () => {
    show();
    press([1, 1]);
    expect(screen.getByRole('button', { name: 'Finish' })).toBeDisabled();
    expect(screen.getByText('Press the next corner.')).toBeInTheDocument();
    press([1, 1]);
    expect(live()?.points).toHaveLength(2);
    press([3, 1]);
    await userEvent.keyboard('{Enter}');
    expect(said()).toEqual(['Distance 2.00 cm']);
  });

  it('is given up with Escape, with the button, and when there is only one corner', async () => {
    show();
    SQUARE.forEach(place => press(place));
    await userEvent.keyboard('{Escape}');
    expect(live()).toBeNull();
    press([1, 1]);
    await userEvent.click(screen.getByRole('button', { name: 'Give up this measurement' }));
    expect(live()).toBeNull();
    press([1, 1]);
    await userEvent.keyboard('{Enter}');
    expect([live(), measured()]).toEqual([null, []]);
  });

  it('takes a corner back with Backspace, but not the first', async () => {
    show();
    SQUARE.forEach(place => press(place));
    await userEvent.keyboard('{Backspace}');
    expect(inCm(live()!).slice(0, -1)).toEqual(SQUARE.slice(0, 3));
    await userEvent.keyboard('{Backspace}{Backspace}{Backspace}{Backspace}');
    expect(inCm(live()!).slice(0, -1)).toEqual([[1, 1]]);
  });

  it('goes by what is seen: a press is on a corner when it is near it on the screen', () => {
    show();
    act(() => editor.set({ zoom: 4 }));
    /** In points of the page. */
    const pressAt = (x: number, y: number) => press([(x * 4) / CM, (y * 4) / CM]);
    pressAt(10, 10);
    pressAt(50, 10);
    pressAt(50, 40);
    pressAt(14, 10);
    expect(live()?.points).toHaveLength(5);
    pressAt(11, 11);
    expect(measured()[0].points).toHaveLength(4);
  });

  it('has corners at 45 degrees with Shift', () => {
    show();
    press([1, 1]);
    press([5, 1.4], { shiftKey: true });
    expect(inCm(live()!)[1][1]).toBe(1);
  });

  it('has no sides that cross, and says so', async () => {
    show();
    [SQUARE[0], SQUARE[2], SQUARE[1]].forEach(place => press(place));
    press([2, 4]);
    expect(notice()).toMatch(/cannot cross/);
    expect(live()?.points).toHaveLength(4);
    // The side that would close it crosses another.
    editor.set({ notice: null });
    await userEvent.keyboard('{Escape}');
    (
      [
        [1, 1],
        [3, 1],
        [3, 3],
        [0, 3],
        [0, 0],
        [5, 0],
        [5, 2],
      ] as Place[]
    ).forEach(place => press(place));
    expect(notice()).toBeUndefined();
    await userEvent.keyboard('{Enter}');
    expect(notice()).toMatch(/cannot cross/);
    expect(live()?.points).toHaveLength(8);
    expect(measured()).toEqual([]);
  });

  it('is on one page, and says on which', () => {
    show('measure', 2);
    press([1, 1]);
    press([2, 2], { page: 1 });
    expect(notice()).toMatch(/is on page 1\./);
    expect(live()).toMatchObject({ pageId: 'p1' });
    fireEvent.pointerMove(layer(1), at([5, 5]));
    expect(inCm(live()!)[1]).toEqual([1, 1]);
  });

  it('is given up when its page is turned, or another tool is taken up', () => {
    show();
    press([1, 1]);
    act(() => rotatePages(['p1'], 90));
    expect(live()).toBeNull();
    press([1, 1]);
    act(() => editor.get().setTool('select'));
    expect(live()).toBeNull();
    expect(screen.queryByRole('group')).toBeNull();
  });
});

describe('measuring with the arrow keys', () => {
  it('moves a cross from the middle of the page, and Enter sets a corner', async () => {
    // The cross stays in sight. A newer browser answers with a promise, which is nothing to clean up with.
    const scrolled = vi.spyOn(Element.prototype, 'scrollIntoView').mockImplementation((() => Promise.resolve()) as never);
    show('select');
    act(() => runCommand('measure-with-keys'));
    expect(editor.get()).toMatchObject({ tool: 'measure', introduced: null });
    expect(screen.getByRole('main')).toHaveFocus();
    expect(screen.getByText(/Move the cross with the arrow keys/)).toBeInTheDocument();
    expect(document.querySelector('[data-cross]')).not.toBeNull();
    expect(live()?.points).toEqual([{ x: 200, y: 150 }]);
    await userEvent.keyboard('{ArrowLeft}{ArrowUp}{Shift>}{ArrowLeft}{ArrowUp}{/Shift}{Enter}');
    await userEvent.keyboard('{Shift>}{ArrowRight}{ArrowRight}{/Shift}{Enter}{Shift>}{ArrowDown}{/Shift}{Enter}{Enter}');
    expect(measured()[0].points).toEqual([
      { x: 189, y: 139 },
      { x: 209, y: 139 },
      { x: 209, y: 149 },
    ]);
    expect(scrolled.mock.contexts.every(node => (node as Element).matches('[data-cross]'))).toBe(true);
    expect(scrolled.mock.calls.length).toBeGreaterThan(5);
    // With nothing under way the keys are the page's again.
    await userEvent.keyboard('{ArrowLeft}{Enter}');
    expect(live()).toBeNull();
  });

  it('does not leave what is shown of the page', () => {
    editorWith([], [{ ...blankPages(1)[0], crop: { x: 100, y: 100, w: 50, h: 40 } }]);
    measureWithKeys();
    expect(live()?.points).toEqual([{ x: 125, y: 120 }]);
    moveCross(-500, 500);
    expect(live()?.points).toEqual([{ x: 100, y: 140 }]);
  });

  it('leaves a button and a field their keys, and other keys to the editor', async () => {
    show();
    act(measureWithKeys);
    const heard = vi.fn();
    window.addEventListener('keydown', heard);
    screen.getByRole('button', { name: 'Give up this measurement' }).focus();
    await userEvent.keyboard('{ArrowLeft}');
    expect(live()?.points).toEqual([{ x: 200, y: 150 }]);
    screen.getByRole('main').focus();
    await userEvent.keyboard('{ArrowLeft}a');
    expect(heard.mock.calls.map(([event]) => (event as KeyboardEvent).key)).toEqual(['ArrowLeft', 'a']);
    window.removeEventListener('keydown', heard);
  });

  it('does nothing without a document, or with nothing under way', () => {
    editorWith([], []);
    measureWithKeys();
    finishMeasuring();
    placeCorner();
    takeCornerBack();
    moveCross(1, 1);
    expect(live()).toBeNull();
  });
});

describe('the scale', () => {
  const field = (name: string) => screen.getByLabelText(name);

  it('is set once, and what was measured before goes by it', async () => {
    show();
    drag([1, 1], [4, 1]);
    const bar = within(screen.getByRole('group', { name: 'Scale' }));
    expect(bar.getByText('on the page is')).toBeInTheDocument();
    await userEvent.selectOptions(field('Length in reality, unit'), 'm');
    await userEvent.clear(field('Length in reality'));
    await userEvent.type(field('Length in reality'), '2');
    expect(said()).toEqual(['Distance 6.00 m']);
    await userEvent.selectOptions(field('Length on the page, unit'), 'mm');
    expect(said()).toEqual(['Distance 60.00 m']);
    fireEvent.change(field('Length on the page'), { target: { value: '10' } });
    expect(said()).toEqual(['Distance 6.00 m']);
    expect(openDocument.get().parts.measure).toEqual({ paper: 10, paperUnit: 'mm', real: 2, realUnit: 'm' });
    act(() => void openDocument.get().undo());
    expect(said()).toEqual(['Distance 60.00 m']);
  });

  it('comes after what the tool does was said', () => {
    show('select');
    act(() => editor.get().setTool('measure'));
    expect(screen.queryByRole('group')).toBeNull();
    // The style panel says it as well, and then the place is free.
    act(() => editor.get().openPanel('style'));
    expect(screen.getByRole('group', { name: 'Scale' })).toBeInTheDocument();
    act(() => editor.get().openPanel(null));
    act(() => editor.set({ introduced: null }));
    expect(screen.getByRole('group', { name: 'Scale' })).toBeInTheDocument();
  });
});

describe('a measurement on the page', () => {
  it('is moved, turned, and given another colour and size', () => {
    show();
    drag([1, 1], [4, 1]);
    const [{ id }] = measured();
    act(() => editor.set({ tool: 'select', selectedIds: [id] }));
    expect(shownStyle(editor.get(), openDocument.get())).toMatchObject({ size: 10, color: '#1d4ed8' });
    act(() => applyStyle({ color: '#dc2626' }));
    act(() => applyStyle({ size: 14 }));
    act(() => applyStyle({ bold: true }));
    expect(measured()[0]).toMatchObject({ color: '#dc2626', size: 14 });
    expect(openDocument.get().past).toHaveLength(3);
    act(() => runCommand('nudge-right'));
    expect(boundsOf(measured()[0])?.x).toBeCloseTo(CM + 1);
    act(() => rotatePages(['p1'], 90));
    const { w, h } = boundsOf(measured()[0])!;
    expect([w, h].map(Math.round)).toEqual([0, Math.round(3 * CM)]);
    expect(said()).toEqual(['Distance 3.00 cm']);
  });

  it('is taken hold of by its line and by its number, with the tool for that alone', () => {
    editorWith([], blankPages(1));
    const el: MeasureElement = {
      id: 1,
      type: 'measure',
      pageId: 'p1',
      points: [
        { x: 10, y: 10 },
        { x: 90, y: 10 },
      ],
      color: '#1d4ed8',
      size: 10,
    };
    const pointerDown = vi.fn();
    const ctx = { page: blankPages(1)[0], zoom: 2, tool: 'select', selected: true, linesById: {}, blocksById: {}, on: { pointerDown } } as unknown as RenderCtx;
    const { container, rerender } = renderApp(<MeasureView el={el} ctx={ctx} />);
    const line = () => container.querySelector('polyline[stroke="transparent"]')!;
    expect(line()).toHaveStyle({ pointerEvents: 'stroke' });
    fireEvent.pointerDown(container.querySelector('rect')!);
    fireEvent.pointerDown(line());
    expect(pointerDown).toHaveBeenCalledTimes(2);
    expect(container.querySelector('[data-selected="line"]')).not.toBeNull();
    rerender(<MeasureView el={el} ctx={{ ...ctx, tool: 'measure', selected: false }} />);
    expect(line()).toHaveStyle({ pointerEvents: 'none' });
  });
});
