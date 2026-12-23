////////////////////////////////////////////////////////////////////////////////??PACKAGES
import { act, fireEvent, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
////////////////////////////////////////////////////////////////////////////////////??TEST
import { blankPages, editorWith } from '../../../test/editor';
import { renderApp } from '../../../test/harness';
////////////////////////////////////////////////////////////////////////////////??CONTEXTS
import { openDocument } from '../../document';
import { editor } from '../../workspace';
import { download } from '../../export/application/download';
import { insertPdf } from '../../workspace/application/files';
//////////////////////////////////////////////////////////////////////////////??COMPONENTS
import PagesPanel from './PagesPanel';
import SplitDialog from './SplitDialog';
////////////////////////////////////////////////////////////////////////////////////////??

vi.mock('../../export/application/download', async original => ({ ...(await original<object>()), download: vi.fn(async () => undefined) }));
vi.mock('../../workspace/application/files', async original => ({ ...(await original<object>()), insertPdf: vi.fn(async () => undefined) }));

const order = () => openDocument.get().pages.map(({ id }) => id);
const page = (n: number) => screen.getByRole('button', { name: `Page ${n}` });
/** A button beside a page. */
const beside = (n: number, name: string) => within(screen.getByRole('group', { name: `Page ${n}` })).getByRole('button', { name });
const press = (name: string) => userEvent.click(screen.getByRole('button', { name }));
const chosen = () => screen.getAllByRole('button', { pressed: true }).map(node => node.getAttribute('aria-label'));
const point = (type: 'pointerMove' | 'pointerUp' | 'pointerCancel', clientY: number) => fireEvent[type](window, { clientY });

beforeEach(() => {
  editorWith([], blankPages(4));
  vi.mocked(download).mockClear();
  vi.mocked(insertPdf).mockClear();
});

describe('choosing pages', () => {
  it('takes one, and shows it on the desk', () => {
    renderApp(<PagesPanel />);
    fireEvent.pointerDown(page(2));
    expect(chosen()).toEqual(['Page 2']);
    expect(editor.get().activePageId).toBe('p2');
    expect(page(2)).toHaveAttribute('aria-current', 'page');
    expect(page(1)).not.toHaveAttribute('aria-current');
  });

  it('takes all between two with Shift, in either direction', () => {
    renderApp(<PagesPanel />);
    fireEvent.pointerDown(page(3), { shiftKey: true });
    expect(chosen()).toEqual(['Page 3']);
    fireEvent.pointerDown(page(1), { shiftKey: true });
    expect(chosen()).toEqual(['Page 1', 'Page 2', 'Page 3']);
  });

  it('adds and takes back single ones with Control or Command', () => {
    renderApp(<PagesPanel />);
    fireEvent.pointerDown(page(1));
    fireEvent.pointerDown(page(3), { ctrlKey: true });
    fireEvent.pointerDown(page(4), { metaKey: true });
    expect(chosen()).toEqual(['Page 1', 'Page 3', 'Page 4']);
    fireEvent.pointerDown(page(3), { ctrlKey: true });
    expect(chosen()).toEqual(['Page 1', 'Page 4']);
    fireEvent.pointerDown(page(4), { ctrlKey: true });
    fireEvent.pointerDown(page(1), { ctrlKey: true });
    expect(screen.queryAllByRole('button', { pressed: true })).toEqual([]);
  });

  it('is done with the keyboard too', async () => {
    renderApp(<PagesPanel />);
    page(3).focus();
    await userEvent.keyboard('{Enter}');
    expect(chosen()).toEqual(['Page 3']);
  });

  it('happens once for a press of the mouse, so that Control does not take a page and give it back', () => {
    renderApp(<PagesPanel />);
    fireEvent.pointerDown(page(2), { ctrlKey: true });
    fireEvent.click(page(2), { detail: 1, ctrlKey: true });
    expect(chosen()).toEqual(['Page 2']);
  });

  it('forgets a page that is gone', () => {
    renderApp(<PagesPanel />);
    fireEvent.pointerDown(page(1));
    fireEvent.pointerDown(page(2), { ctrlKey: true });
    act(() => openDocument.set({ pages: blankPages(4).filter(({ id }) => id !== 'p2') }));
    expect(chosen()).toEqual(['Page 1']);
  });
});

describe('the buttons beside a page', () => {
  it('turn it', async () => {
    renderApp(<PagesPanel />);
    const turns = () => openDocument.get().pages.map(({ rotation }) => rotation);
    await userEvent.click(beside(2, 'Rotate right'));
    expect(turns()).toEqual([0, 90, 0, 0]);
    await userEvent.click(beside(2, 'Rotate left'));
    await userEvent.click(beside(1, 'Rotate left'));
    expect(turns()).toEqual([270, 0, 0, 0]);
  });

  it('move it one place, and stop at the ends', async () => {
    renderApp(<PagesPanel />);
    expect(beside(1, 'Move up')).toBeDisabled();
    expect(beside(4, 'Move down')).toBeDisabled();
    await userEvent.click(beside(1, 'Move down'));
    expect(order()).toEqual(['p2', 'p1', 'p3', 'p4']);
    await userEvent.click(beside(4, 'Move up'));
    expect(order()).toEqual(['p2', 'p1', 'p4', 'p3']);
  });

  it('copy it, and take it out', async () => {
    renderApp(<PagesPanel />);
    await userEvent.click(beside(1, 'Duplicate'));
    expect(order()).toHaveLength(5);
    expect(order()[0]).toBe('p1');
    expect(order()[2]).toBe('p2');
    await userEvent.click(beside(1, 'Delete'));
    expect(order()).not.toContain('p1');
    expect(order()).toHaveLength(4);
  });

  it('are for every chosen page when it is one of them, and for it alone when it is not', async () => {
    renderApp(<PagesPanel />);
    fireEvent.pointerDown(page(1));
    fireEvent.pointerDown(page(2), { shiftKey: true });
    await userEvent.click(beside(4, 'Rotate right'));
    expect(openDocument.get().pages.map(({ rotation }) => rotation)).toEqual([0, 0, 0, 90]);
    await userEvent.click(beside(1, 'Move down'));
    expect(order()).toEqual(['p3', 'p1', 'p2', 'p4']);
    await userEvent.click(beside(2, 'Delete'));
    expect(order()).toEqual(['p3', 'p4']);
  });

  it('leave a document at least one page', () => {
    renderApp(<PagesPanel />);
    fireEvent.pointerDown(page(1));
    expect(beside(1, 'Delete')).toBeEnabled();
    fireEvent.pointerDown(page(4), { shiftKey: true });
    expect(beside(1, 'Delete')).toBeDisabled();
  });
});

describe('dragging a page', () => {
  /** jsdom lays nothing out. Here each page is 100 high, one under another. */
  beforeEach(() => {
    vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function (this: Element) {
      const top = Number((this as HTMLElement).dataset.thumbIndex ?? 0) * 100;
      return { top, height: 100 } as DOMRect;
    });
  });
  const dropMarks = () => screen.getAllByRole('listitem').map(node => node.dataset.drop);

  it('puts it where it is let go, and shows that place on the way', () => {
    renderApp(<PagesPanel />);
    fireEvent.pointerDown(page(1), { clientY: 50 });
    point('pointerMove', 220);
    expect(dropMarks()).toEqual([undefined, undefined, 'before', undefined]);
    point('pointerMove', 390);
    expect(dropMarks()).toEqual([undefined, undefined, undefined, 'after']);
    point('pointerMove', 220);
    point('pointerUp', 220);
    expect(order()).toEqual(['p2', 'p1', 'p3', 'p4']);
    expect(dropMarks()).toEqual([undefined, undefined, undefined, undefined]);
  });

  it('takes the other chosen pages along', () => {
    renderApp(<PagesPanel />);
    fireEvent.pointerDown(page(1));
    point('pointerUp', 0);
    fireEvent.pointerDown(page(2), { ctrlKey: true, clientY: 150 });
    point('pointerMove', 390);
    point('pointerUp', 390);
    expect(order()).toEqual(['p3', 'p4', 'p1', 'p2']);
  });

  it('needs more than an unsteady hand', () => {
    renderApp(<PagesPanel />);
    fireEvent.pointerDown(page(2), { clientY: 150 });
    point('pointerMove', 146);
    expect(dropMarks()).toEqual([undefined, undefined, undefined, undefined]);
    point('pointerUp', 146);
    expect(order()).toEqual(['p1', 'p2', 'p3', 'p4']);
  });

  it('changes nothing when it is broken off', () => {
    renderApp(<PagesPanel />);
    fireEvent.pointerDown(page(1), { clientY: 50 });
    point('pointerMove', 390);
    point('pointerCancel', 390);
    point('pointerUp', 390);
    expect(order()).toEqual(['p1', 'p2', 'p3', 'p4']);
  });

  it('is not what a finger does: that scrolls the list', () => {
    renderApp(<PagesPanel />);
    fireEvent.pointerDown(page(1), { clientY: 50, pointerType: 'touch' });
    point('pointerMove', 390);
    point('pointerUp', 390);
    expect(order()).toEqual(['p1', 'p2', 'p3', 'p4']);
    expect(chosen()).toEqual(['Page 1']);
  });
});

describe('under the pages', () => {
  it('adds a blank page after the chosen one, and after the one on the desk when none is', async () => {
    renderApp(<PagesPanel />);
    act(() => editor.set({ activePageId: 'p3' }));
    await press('Blank page');
    expect(order().slice(0, 3)).toEqual(['p1', 'p2', 'p3']);
    expect(order()[4]).toBe('p4');
    fireEvent.pointerDown(page(1));
    await press('Blank page');
    expect(order()[0]).toBe('p1');
    expect(order()[2]).toBe('p2');
    expect(order()).toHaveLength(6);
  });

  it('inserts another PDF after the chosen page', async () => {
    renderApp(<PagesPanel />);
    fireEvent.pointerDown(page(2));
    const input = screen.getByLabelText<HTMLInputElement>('Insert a PDF');
    const asked = vi.spyOn(input, 'click');
    await press('Insert PDF');
    expect(asked).toHaveBeenCalledOnce();
    const file = new File(['%PDF'], 'more.pdf', { type: 'application/pdf' });
    fireEvent.change(input, { target: { files: [file] } });
    expect(insertPdf).toHaveBeenCalledExactlyOnceWith(file, 'p2');
    fireEvent.change(input, { target: { files: [] } });
    expect(insertPdf).toHaveBeenCalledOnce();
  });

  it('downloads the chosen pages as a file of their own, once there are any', async () => {
    openDocument.set({ fileName: 'letter' });
    renderApp(<PagesPanel />);
    expect(screen.getByRole('button', { name: 'Extract' })).toBeDisabled();
    fireEvent.pointerDown(page(3));
    fireEvent.pointerDown(page(1), { ctrlKey: true });
    await press('Extract');
    expect(download).toHaveBeenCalledExactlyOnceWith([{ pageIds: ['p1', 'p3'], fileName: 'letter-extract' }]);
  });
});

describe('splitting', () => {
  /** The dialog stands beside the panels, because the palette opens it as well. */
  const show = () =>
    renderApp(
      <>
        <PagesPanel />
        <SplitDialog />
      </>,
    );
  const ranges = () => screen.getByRole('textbox', { name: 'Page ranges' });
  const asking = async (what: string) => {
    show();
    await press('Split');
    await userEvent.clear(ranges());
    if (what) await userEvent.type(ranges(), what);
  };

  it('starts with the whole document in one file', async () => {
    show();
    await press('Split');
    expect(ranges()).toHaveValue('1-4');
    expect(screen.getByText('1 file, 4 pages in total.')).toBeInTheDocument();
    await press('Cancel');
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(download).not.toHaveBeenCalled();
  });

  it('downloads a file for each range, and says how many that will be', async () => {
    openDocument.set({ fileName: 'letter' });
    await asking('1-2, 4');
    expect(screen.getByText('2 files, 3 pages in total.')).toBeInTheDocument();
    await press('Download 2 files');
    expect(download).toHaveBeenCalledExactlyOnceWith([
      { pageIds: ['p1', 'p2'], fileName: 'letter-1-2' },
      { pageIds: ['p4'], fileName: 'letter-4' },
    ]);
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('puts them all in one file when that is asked for', async () => {
    openDocument.set({ fileName: 'letter' });
    await asking('1, 3');
    await userEvent.click(screen.getByRole('checkbox', { name: 'One file per range' }));
    expect(screen.getByText('One file with 2 pages.')).toBeInTheDocument();
    await press('Download');
    expect(download).toHaveBeenCalledExactlyOnceWith([{ pageIds: ['p1', 'p3'], fileName: 'letter-1,3' }]);
  });

  it('says what to do about a range without pages, and downloads nothing', async () => {
    await asking('9');
    expect(screen.getByText('That range does not match any pages. Check the numbers.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Download' })).toBeDisabled();
    expect(screen.queryByText(/in total/)).not.toBeInTheDocument();
  });
});
