////////////////////////////////////////////////////////////////////////////////??PACKAGES
import { act, fireEvent, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
////////////////////////////////////////////////////////////////////////////////////??TEST
import { blankPages, editorWith } from '../../../test/editor';
import { renderApp } from '../../../test/harness';
////////////////////////////////////////////////////////////////////////////////??CONTEXTS
import { openDocument, useDocument, type Rect } from '../../document';
import { editor, runCommand } from '../../workspace';
import PageView from '../../workspace/presentation/PageView';
////////////////////////////////////////////////////////////////////////////////?USE-CASES
import { askToCrop, cropThese } from '../application/crop';
import { rotatePages } from '../application/pageActions';
//////////////////////////////////////////////////////////////////////////////??COMPONENTS
import CropBar from './CropBar';
import CropDialog from './CropDialog';
import PagesPanel from './PagesPanel';
////////////////////////////////////////////////////////////////////////////////////////??

const MM = 72 / 25.4;
const CROP: Rect = { x: 50, y: 40, w: 150, h: 110 };
const crops = () => openDocument.get().pages.map(({ crop }) => crop);
const press = (name: string) => userEvent.click(screen.getByRole('button', { name }));
const bar = () => screen.queryByRole('group', { name: 'Crop' });

const Desk = () => {
  const pages = useDocument(s => s.pages);
  return (
    <>
      {pages.map((page, index) => (
        <PageView key={page.id} page={page} index={index} />
      ))}
      <CropBar />
      <CropDialog />
    </>
  );
};
const show = () => {
  const { container } = renderApp(<Desk />);
  const overlay = (n = 1) => container.querySelectorAll<HTMLElement>('[data-tool]')[n - 1];
  const layer = (n = 1) => overlay(n).querySelector<HTMLElement>('[data-crop-layer]');
  const frame = (n = 1) => layer(n)?.firstElementChild as HTMLElement | null | undefined;
  /** From one place of the first page to another, begun on this. */
  const drag = ([x, y]: [number, number], [toX, toY]: [number, number], on: Element = layer()!) => {
    fireEvent.pointerDown(on, { clientX: x, clientY: y });
    fireEvent.pointerMove(overlay(), { clientX: toX, clientY: toY });
    fireEvent.pointerUp(overlay(), { clientX: toX, clientY: toY });
  };
  return { container, overlay, layer, frame, drag };
};
const takeUp = () => act(() => editor.get().setTool('crop'));

beforeEach(() => {
  editorWith([], blankPages(3));
  editor.set({ tool: 'select', zoom: 1 });
});

describe('the crop tool', () => {
  it('shows nothing on a page until a frame is drawn, and then what can be done with it', async () => {
    const { frame, layer, drag } = show();
    expect(layer()).toBeNull();
    takeUp();
    expect(frame()).toBeNull();
    expect(bar()).toBeNull();
    drag([50, 40], [50 + 40 * MM, 40 + 30 * MM]);
    expect(frame()).toHaveStyle({ left: '50px', top: '40px' });
    expect(within(bar()!).getByText('40 × 30 mm')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Show the whole page' })).not.toBeInTheDocument();
    await press('Crop this page');
    expect(crops()).toMatchObject([{ x: 50, y: 40 }, undefined, undefined]);
    expect(bar()).toBeNull();
    expect(layer()).toBeNull();
  });

  it('is pulled by a handle, which goes on to the page', () => {
    const { frame, drag, layer } = show();
    takeUp();
    drag([50, 40], [200, 150]);
    drag([200, 150], [250, 170], layer()!.querySelector('[data-grip="se"]')!);
    expect(frame()).toHaveStyle({ left: '50px', top: '40px', width: '200px', height: '130px' });
  });

  it('shows the crop a page has, over the whole of it, and takes it away', async () => {
    cropThese(['p1'], { left: 50, top: 40, right: 200, bottom: 150 });
    const { container, frame, drag, layer } = show();
    expect(container.querySelector('[data-page]')).toHaveStyle({ width: '150px', height: '110px' });
    takeUp();
    expect(container.querySelector('[data-page]')).toHaveStyle({ width: '400px', height: '300px' });
    expect(frame()).toHaveStyle({ left: '50px', top: '40px', width: '150px', height: '110px' });
    expect(bar()).toBeNull();
    drag([60, 60], [60, 60], layer()!);
    await press('Show the whole page');
    expect(crops()).toEqual([undefined, undefined, undefined]);
    expect(container.querySelector('[data-page]')).toHaveStyle({ width: '400px', height: '300px' });
  });

  it('gives a frame up with Escape, with its cross, and with the tool', async () => {
    const { drag, frame } = show();
    takeUp();
    drag([50, 40], [200, 150]);
    fireEvent.keyDown(window, { key: 'a' });
    expect(bar()).not.toBeNull();
    fireEvent.keyDown(window, { key: 'Escape' });
    expect([bar(), frame()]).toEqual([null, null]);
    drag([50, 40], [200, 150]);
    await press('Give up the frame');
    expect(bar()).toBeNull();
    drag([50, 40], [200, 150]);
    act(() => editor.get().setTool('select'));
    takeUp();
    expect(bar()).toBeNull();
    expect(crops()).toEqual([undefined, undefined, undefined]);
  });

  it('has no frame left when the page was turned under it', () => {
    const { drag } = show();
    takeUp();
    drag([50, 40], [200, 150]);
    act(() => rotatePages(['p1'], 90));
    expect(bar()).toBeNull();
  });

  it('asks for more with what the frame says, which is still there when nothing came of it', async () => {
    const { drag } = show();
    takeUp();
    drag([10 * MM, 20 * MM], [10 * MM + 100, 20 * MM + 100]);
    await press('Other pages or exact margins');
    expect(screen.getByRole('textbox', { name: 'Pages' })).toHaveValue('1');
    expect(screen.getByRole('textbox', { name: 'Off the left' })).toHaveValue('10 mm');
    expect(screen.getByRole('textbox', { name: 'Off the top' })).toHaveValue('20 mm');
    fireEvent.keyDown(screen.getByRole('textbox', { name: 'Pages' }), { key: 'Escape' });
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(bar()).not.toBeNull();
  });
});

describe('the margins', () => {
  const ask = (...ids: string[]) => {
    renderApp(<CropDialog />);
    act(() => askToCrop(ids));
  };
  const field = (name: string) => screen.getByRole('textbox', { name });
  const fill = (name: string, value: string) => fireEvent.change(field(name), { target: { value } });
  const said = () => screen.getByRole('status').textContent;
  const crop = () => screen.getByRole('button', { name: 'Crop' });

  it('are typed in millimetres, for one page', async () => {
    ask('p2');
    expect(field('Pages')).toHaveValue('2');
    fill('Off the top', '10');
    fill('Off the left', '5.5');
    expect(said()).toBe('Leaves 136 × 96 mm.');
    expect(screen.getByText(/hides what is outside and removes nothing.*use Redact/)).toBeInTheDocument();
    await userEvent.click(crop());
    const [first, second] = crops();
    expect(first).toBeUndefined();
    expect(second?.x).toBeCloseTo(5.5 * MM);
    expect(second?.y).toBeCloseTo(10 * MM);
    expect(second?.h).toBeCloseTo(300 - 10 * MM);
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('are cut off all pages, or off some', async () => {
    ask('p1');
    fill('Off the right', '20');
    fill('Pages', 'all');
    expect(said()).toBe('Leaves 121 × 106 mm of page 1.');
    fill('Pages', '1, 3');
    await userEvent.click(crop());
    expect(crops().map(Boolean)).toEqual([true, false, true]);
  });

  it('say when a page is too small for them, and when all are', async () => {
    openDocument.set({ pages: [...blankPages(1, { width: 60, height: 60 }), ...blankPages(3).slice(1)] });
    ask('p1', 'p2', 'p3');
    expect(field('Pages')).toHaveValue('1-3');
    fill('Off the top', '19');
    expect(said()).toBe('Leaves 141 × 87 mm of page 2. 1 of these pages will stay as they are, because they are too small for that.');
    fill('Off the bottom', '100');
    expect(said()).toBe('Nothing would be left. Cut off less.');
    expect(crop()).toBeDisabled();
    fill('Pages', '9');
    expect(screen.getByText('That range does not match any pages. Check the numbers.')).toBeInTheDocument();
    expect(crop()).toBeDisabled();
  });

  it('begin as those that the page has, and the whole page can be shown again', async () => {
    cropThese(['p1', 'p2'], { left: 10 * MM, top: 0, right: 0, bottom: 0 });
    ask('p1');
    expect(field('Off the left')).toHaveValue('10 mm');
    await press('Show the whole page');
    expect(crops().map(Boolean)).toEqual([false, true, false]);
    act(() => askToCrop(['p1', 'p2']));
    await press('Show whole pages');
    expect(crops()).toEqual([undefined, undefined, undefined]);
  });

  it('are asked for from the Pages panel, for all the pages that are chosen there', async () => {
    renderApp(<PagesPanel />);
    fireEvent.pointerDown(screen.getByRole('button', { name: 'Page 1' }));
    fireEvent.pointerDown(screen.getByRole('button', { name: 'Page 3' }), { ctrlKey: true });
    await userEvent.click(within(screen.getByRole('group', { name: 'Page 3' })).getByRole('button', { name: 'Crop' }));
    renderApp(<CropDialog />);
    expect(field('Pages')).toHaveValue('1, 3');
  });
});

describe('by name', () => {
  it('the page in view is cropped, and shown whole again only when it is cropped', () => {
    editor.set({ activePageId: 'p2' });
    renderApp(<CropDialog />);
    act(() => runCommand('crop-page'));
    expect(screen.getByRole('textbox', { name: 'Pages' })).toHaveValue('2');
    act(() => {
      runCommand('show-whole-page');
      cropThese(['p1', 'p2'], { left: CROP.x, top: 0, right: 0, bottom: 0 });
    });
    act(() => runCommand('show-whole-page'));
    expect(crops().map(Boolean)).toEqual([true, false, false]);
  });
});
