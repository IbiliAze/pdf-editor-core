////////////////////////////////////////////////////////////////////////////////??PACKAGES
import { act, fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { HANDOVER, TASK_PARAM } from '@pdf-editor/contracts';
////////////////////////////////////////////////////////////////////////////////////??TEST
import { blankPages, editorWith, elements, freshEditor } from '../../../test/editor';
import { createFakeApi, refusal } from '../../../test/fakeApi';
import { renderApp } from '../../../test/harness';
import { element } from '../../../test/pdfs';
////////////////////////////////////////////////////////////////////////////////??CONTEXTS
import { openDocument } from '../../document';
import { loadLocks } from '../../document/infrastructure/locks';
////////////////////////////////////////////////////////////////////////////////?USE-CASES
import { editor } from '../application/editorStore';
import { openPdf } from '../application/files';
import { installContexts } from '../application/registry';
////////////////////////////////////////////////////////////////////////////////////?INFRA
import { takeLeftFile } from '../infrastructure/handover';
//////////////////////////////////////////////////////////////////////////////??COMPONENTS
import Editor from './Editor';
////////////////////////////////////////////////////////////////////////////////////////??

vi.mock('../application/files', async original => ({ ...(await original<object>()), openPdf: vi.fn(async () => undefined) }));
vi.mock('../../document/infrastructure/locks', () => ({ loadLocks: vi.fn(async () => undefined) }));
vi.mock('../infrastructure/handover', () => ({ takeLeftFile: vi.fn(async () => null) }));

const box = element({ id: 1, type: 'whiteout', pageId: 'p1', x: 10, y: 10, w: 90, h: 40 });
const pdf = new File(['%PDF'], 'letter.pdf', { type: 'application/pdf' });

/** A window as wide as a phone's. jsdom lays nothing out, so this is the media query and no more. */
const onPhone = (): void => {
  vi.stubGlobal('matchMedia', (query: string) => ({
    matches: query.startsWith('not all'),
    media: query,
    addEventListener: () => undefined,
    removeEventListener: () => undefined,
  }));
};
const show = () => renderApp(<Editor />);
const button = (name: string | RegExp) => screen.getByRole('button', { name });
const press = (name: string | RegExp) => userEvent.click(button(name));
const desk = () => screen.getByRole('main');
const leaveFor = (relatedTarget: Element) => fireEvent.dragLeave(desk(), { relatedTarget });
const drop = (...files: File[]) => fireEvent.drop(desk(), { dataTransfer: { files } });

beforeEach(() => {
  createFakeApi()
    .install()
    .on('getAccount', refusal(401, 'unauthenticated', 'Sign in first.'));
  freshEditor();
  vi.mocked(openPdf).mockClear();
  vi.mocked(takeLeftFile).mockReset().mockResolvedValue(null);
});

it('fetches what a password needs soon after a document is open, and not before, and bears it when that fails', () => {
  vi.useFakeTimers();
  vi.mocked(loadLocks).mockReset().mockRejectedValue(new Error('gone'));
  show();
  act(() => void vi.advanceTimersByTime(60_000));
  expect(loadLocks).not.toHaveBeenCalled();
  act(() => void editorWith());
  expect(loadLocks).not.toHaveBeenCalled();
  act(() => void vi.advanceTimersByTime(2_000));
  expect(loadLocks).toHaveBeenCalledOnce();
  vi.useRealTimers();
});

describe('before a document is open', () => {
  it('says what to do, and holds the tools back', async () => {
    show();
    expect(screen.getByRole('heading', { name: 'Open a PDF to start editing' })).toBeInTheDocument();
    expect(button('Edit text')).toBeDisabled();
    // Nothing in the list of tools takes the focus yet, and it may be higher than the window.
    expect(screen.getByRole('group', { name: 'List of tools' })).toHaveAttribute('tabindex', '0');
    expect(screen.queryByRole('button', { name: 'Download PDF' })).not.toBeInTheDocument();
    const input = screen.getByLabelText<HTMLInputElement>('Open a PDF');
    const asked = vi.spyOn(input, 'click');
    await press('Choose a PDF');
    expect(asked).toHaveBeenCalledOnce();
    fireEvent.change(input, { target: { files: [pdf] } });
    expect(vi.mocked(openPdf).mock.calls[0][0]).toBe(pdf);
    fireEvent.change(input, { target: { files: [] } });
    expect(openPdf).toHaveBeenCalledOnce();
  });

  it('opens the panel beside the first document where there is room, and leaves it shut where there is none', () => {
    vi.stubGlobal('innerWidth', 1440);
    show();
    drop(pdf);
    expect(editor.get().panel).toBe('style');
    act(freshEditor);
    vi.stubGlobal('innerWidth', 1000);
    drop(pdf);
    expect(editor.get().panel).toBeNull();
  });

  it('takes a PDF that is dropped, and says why it takes nothing else', () => {
    const { container } = show();
    const card = () => container.querySelector('[data-dropping]');
    fireEvent.dragOver(desk());
    expect(card()).not.toBeNull();
    leaveFor(button('Choose a PDF'));
    expect(card()).not.toBeNull();
    leaveFor(document.body);
    expect(card()).toBeNull();
    drop();
    drop(new File([''], 'photo.png'));
    expect(openPdf).not.toHaveBeenCalled();
    expect(screen.getByText('Only PDF files can be opened here. Choose a file that ends in .pdf.')).toBeInTheDocument();
    drop(pdf);
    expect(openPdf).toHaveBeenCalledOnce();
  });

  it('puts in hand what somebody came for', () => {
    window.history.replaceState(null, '', `/app?${TASK_PARAM}=redact`);
    show();
    expect(editor.get().tool).toBe('redact');
    window.history.replaceState(null, '', '/app');
  });

  describe('with a file that was dropped on a page of the site', () => {
    const arrive = (query: string) => window.history.replaceState({ kept: true }, '', `/app?${query}`);
    afterEach(() => window.history.replaceState(null, '', '/app'));

    it('opens it as if it had been dropped here, with the tool in hand that it was brought for', async () => {
      arrive(`${TASK_PARAM}=redact&${HANDOVER.param}=1&utm_source=x`);
      vi.stubGlobal('innerWidth', 1440);
      vi.mocked(takeLeftFile).mockResolvedValue(pdf);
      show();
      await waitFor(() => expect(openPdf).toHaveBeenCalledOnce());
      expect(takeLeftFile).toHaveBeenCalledExactlyOnceWith(true);
      expect(vi.mocked(openPdf).mock.calls[0][0]).toBe(pdf);
      expect(editor.get()).toMatchObject({ tool: 'redact', panel: 'style', notice: null });
      // A reload must not ask for the file again. What Next keeps in the history stays there.
      expect(window.location.search).toBe(`?${TASK_PARAM}=redact&utm_source=x`);
      expect(window.history.state).toEqual({ kept: true });
    });

    it('opens empty when it did not arrive, and says to choose it again', async () => {
      arrive(`${HANDOVER.param}=1`);
      show();
      await waitFor(() => expect(editor.get().notice).toEqual({ type: 'error', msg: 'Your file did not reach the editor. Choose it again to open it.' }));
      expect(openPdf).not.toHaveBeenCalled();
      expect(window.location.href).toMatch(/\/app$/);
    });

    it('only clears away an old one when nothing was dropped', async () => {
      arrive('');
      show();
      expect(takeLeftFile).toHaveBeenCalledExactlyOnceWith(false);
      await act(async () => undefined);
      expect(editor.get().notice).toBeNull();
      expect(openPdf).not.toHaveBeenCalled();
    });
  });

  it('says that a document is on its way', () => {
    openDocument.set({ loading: true });
    show();
    expect(screen.getByText('Opening the PDF…')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Choose a PDF' })).not.toBeInTheDocument();
  });
});

describe('beside a document', () => {
  beforeEach(() => editorWith([box], blankPages(2)));

  it('can be scrolled with the keyboard, and only then stands in its way', () => {
    show();
    expect(screen.getByRole('main', { name: 'Document' })).toHaveAttribute('tabindex', '0');
    act(() => openDocument.get().closeDocument());
    expect(desk()).not.toHaveAttribute('tabindex');
  });

  it('says what it is called and how much there is of it', () => {
    openDocument.set({ fileName: 'letter' });
    show();
    expect(screen.getByRole('heading', { name: 'letter' })).toBeInTheDocument();
    expect(screen.getByText('2 pages · 1 edit')).toBeInTheDocument();
  });

  it('counts the answers of a form as edits, and what else a context says is one', () => {
    act(() => openDocument.set({ formValues: { name: 'Ada', news: true } }));
    show();
    expect(screen.getByText('2 pages · 3 edits')).toBeInTheDocument();
    installContexts([{ name: 'counts', editsIn: () => 4 }]);
    act(() => openDocument.set({ parts: {} }));
    expect(screen.getByText('2 pages · 7 edits')).toBeInTheDocument();
  });

  it('has every tool in its group, and marks the one in hand', async () => {
    show();
    const insert = within(screen.getByRole('group', { name: 'Insert' }));
    expect(insert.getAllByRole('button').map(({ textContent }) => textContent)).toEqual(['Image', 'Sign', 'Stamp', 'Form field']);
    await press('Highlight');
    expect(editor.get().tool).toBe('highlight');
    expect(button('Highlight')).toHaveAttribute('aria-pressed', 'true');
    expect(button('Edit text')).toHaveAttribute('aria-pressed', 'false');
  });

  it('says what a tool does as it is taken up, until it is used or told to stop', async () => {
    show();
    await press('Pen');
    const hint = screen.getByText('Draw freehand on the page.');
    expect(hint).toBeInTheDocument();
    await press('Close the hint');
    expect(hint).not.toBeInTheDocument();
    await press('Highlight');
    expect(screen.getByText('Drag over text to highlight it.')).toBeInTheDocument();
    fireEvent.pointerDown(document.querySelector('[data-tool]')!);
    expect(screen.queryByText('Drag over text to highlight it.')).not.toBeInTheDocument();
  });

  it('says it once: the style panel has it for as long as the tool is in hand', async () => {
    show();
    act(() => editor.get().openPanel('style'));
    await press('Pen');
    expect(screen.getAllByText('Draw freehand on the page.')).toHaveLength(2);
    expect(screen.queryByRole('button', { name: 'Close the hint' })).not.toBeInTheDocument();
  });

  it('folds its sidebar to icons, keeps their names, and leaves the focus on the button that folds it', async () => {
    show();
    button('Fold the sidebar').focus();
    await userEvent.keyboard('{Enter}');
    expect(button('Open the sidebar')).toHaveFocus();
    expect(button('Highlight')).toBeInTheDocument();
    await press('Open the sidebar');
    expect(button('Fold the sidebar')).toBeInTheDocument();
  });

  it('steps back and forth', async () => {
    show();
    expect(button('Undo')).toBeDisabled();
    act(() => editor.set({ selectedIds: [1] }));
    fireEvent.keyDown(window, { key: 'Delete' });
    expect(elements()).toEqual([]);
    await press('Undo');
    expect(elements()).toHaveLength(1);
    await press('Redo');
    expect(elements()).toEqual([]);
  });

  it('is made larger and smaller, fitted, or set to a size', async () => {
    show();
    await press('Zoom in');
    expect(button('125%')).toBeInTheDocument();
    await press('Zoom out');
    await press('100%');
    await userEvent.click(screen.getByRole('menuitem', { name: '200%' }));
    expect(editor.get()).toMatchObject({ zoom: 2, fitMode: 'none' });
    await press('200%');
    await userEvent.click(screen.getByRole('menuitem', { name: 'Fit' }));
    expect(editor.get().fitMode).toBe('width');
  });

  it('is fitted to the desk again when that changes its width', async () => {
    let changed = () => undefined as void;
    vi.stubGlobal(
      'ResizeObserver',
      class {
        constructor(tell: () => void) {
          changed = tell;
        }
        observe(): void {}
        unobserve(): void {}
        disconnect(): void {}
      },
    );
    const width = vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockReturnValue(848);
    editor.set({ fitMode: 'width' });
    show();
    expect(editor.get().zoom).toBe(2);
    width.mockReturnValue(448);
    changed();
    changed();
    await waitFor(() => expect(editor.get().zoom).toBe(1));
  });

  it('shows one panel at a time, and the same one when it is opened again', async () => {
    show();
    expect(screen.queryByRole('complementary', { name: 'Side panel' })).not.toBeInTheDocument();
    await press('Side panel');
    expect(screen.getByRole('tab', { name: 'Style' })).toHaveAttribute('aria-selected', 'true');
    await userEvent.click(screen.getByRole('tab', { name: 'Document' }));
    expect(screen.getByRole('checkbox', { name: 'Watermark' })).toBeInTheDocument();
    await press('Close the panel');
    await press('Side panel');
    expect(screen.getByRole('tab', { name: 'Document' })).toHaveAttribute('aria-selected', 'true');
    await press('Side panel');
    expect(editor.get().panel).toBeNull();
  });

  it('is gone through by its tabs with the arrow keys, and opened with Enter', async () => {
    show();
    act(() => editor.get().openPanel('style'));
    screen.getByRole('tab', { name: 'Style' }).focus();
    await userEvent.keyboard('{ArrowRight}{ArrowRight}{ArrowRight}');
    expect(screen.getByRole('tab', { name: 'Document' })).toHaveFocus();
    expect(editor.get().panel).toBe('style');
    await userEvent.keyboard('{Enter}');
    expect(editor.get().panel).toBe('document');
  });

  it('brings a page that was chosen elsewhere into view', () => {
    show();
    const scrolled: (string | undefined)[] = [];
    vi.spyOn(Element.prototype, 'scrollIntoView').mockImplementation(function (this: Element) {
      scrolled.push((this as HTMLElement).dataset.pageId);
    });
    act(() => editor.set({ activePageId: 'p2' }));
    act(() => editor.set({ zoom: 2 }));
    act(() => editor.set({ activePageId: null }));
    expect(scrolled).toEqual(['p2']);
    // Asked for again after somebody has scrolled away.
    act(() => editor.get().showPage('p2'));
    act(() => editor.get().showPage('p2'));
    expect(scrolled).toEqual(['p2', 'p2', 'p2']);
  });

  it('opens another document, and downloads this one', async () => {
    show();
    const asked = vi.spyOn(screen.getByLabelText<HTMLInputElement>('Open a PDF'), 'click');
    await press('Open');
    expect(asked).toHaveBeenCalledOnce();
    await press('Download PDF');
    expect(await screen.findByRole('dialog', { name: 'Download' })).toBeInTheDocument();
  });

  it('explains itself', async () => {
    show();
    await press('Help');
    const help = within(screen.getByRole('dialog', { name: 'Shortcuts and tools' }));
    expect(help.getByRole('row', { name: /^Redact/ })).toBeInTheDocument();
    await userEvent.click(help.getByRole('button', { name: 'Close' }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('shows one notice at a time, until it is closed or has been there long enough to read', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    show();
    act(() => editor.get().notify('info', 'First.'));
    act(() => editor.get().notify('error', 'Second. Try again.'));
    await waitFor(() => expect(screen.queryByText('First.')).not.toBeInTheDocument());
    fireEvent.click(within(screen.getByRole('alert')).getByRole('button', { name: 'Close' }));
    expect(editor.get().notice).toBeNull();
    act(() => editor.get().notify('success', 'Third.'));
    act(() => void vi.advanceTimersByTime(5_100));
    expect(editor.get().notice).toBeNull();
  });
});

describe('on a phone', () => {
  beforeEach(onPhone);
  const tab = (name: string) => within(screen.getByRole('navigation', { name: 'Tools and panels' })).getByRole('button', { name });

  it('has the tools behind a tab before there is a document, and the panels only after', async () => {
    show();
    expect(screen.queryByRole('complementary')).not.toBeInTheDocument();
    expect(tab('Pages')).toBeDisabled();
    await userEvent.click(tab('Tools'));
    const sheet = within(screen.getByRole('region', { name: 'Tools' }));
    const asked = vi.spyOn(screen.getByLabelText<HTMLInputElement>('Open a PDF'), 'click');
    await userEvent.click(sheet.getByRole('button', { name: 'Open' }));
    expect(asked).toHaveBeenCalledOnce();
    drop(pdf);
    expect(editor.get().panel).toBe('tools');
  });

  it('opens a sheet for each tab, and closes it with the same tab, its cross or Escape', async () => {
    editorWith([], blankPages(1));
    show();
    const sheet = (name: string) => screen.queryByRole('region', { name });
    await userEvent.click(tab('Style'));
    expect(sheet('Style')).toBeInTheDocument();
    await userEvent.click(tab('Document'));
    expect(sheet('Style')).not.toBeInTheDocument();
    expect(tab('Document')).toHaveAttribute('aria-expanded', 'true');
    await userEvent.click(tab('Document'));
    expect(sheet('Document')).not.toBeInTheDocument();
    await userEvent.click(tab('Style'));
    await press('Close Style');
    expect(sheet('Style')).not.toBeInTheDocument();
    await userEvent.click(tab('Style'));
    await userEvent.keyboard('a{Escape}');
    expect(sheet('Style')).not.toBeInTheDocument();
  });

  it('keeps its sheet when Escape was for a dialog over it, which is gone by the time the sheet hears of it', async () => {
    editorWith([], blankPages(1));
    show();
    await userEvent.click(tab('Style'));
    const dialog = document.body.appendChild(document.createElement('div'));
    dialog.setAttribute('role', 'dialog');
    const field = dialog.appendChild(document.createElement('input'));
    window.addEventListener('keydown', () => dialog.remove(), { capture: true, once: true });
    fireEvent.keyDown(field, { key: 'Escape' });
    expect(dialog).not.toBeInTheDocument();
    expect(screen.getByRole('region', { name: 'Style' })).toBeInTheDocument();
  });

  it('has no panel open when it is turned and grows wide with its tools open', async () => {
    const turned = new Set<() => void>();
    let isNarrow = true;
    vi.stubGlobal('matchMedia', (query: string) => ({
      get matches() {
        return isNarrow && query.startsWith('not all');
      },
      media: query,
      addEventListener: (_: string, tell: () => void) => turned.add(tell),
      removeEventListener: (_: string, tell: () => void) => turned.delete(tell),
    }));
    editorWith([], blankPages(1));
    show();
    await userEvent.click(tab('Tools'));
    isNarrow = false;
    act(() => turned.forEach(tell => (tell as (event: object) => void)({ matches: false })));
    expect(button('Side panel')).toHaveAttribute('aria-pressed', 'false');
    await press('Side panel');
    expect(screen.getByRole('complementary', { name: 'Side panel' })).toBeInTheDocument();
  });

  it('gives the page back as soon as a tool is taken', async () => {
    editorWith([], blankPages(1));
    show();
    await userEvent.click(tab('Tools'));
    await userEvent.click(within(screen.getByRole('region', { name: 'Tools' })).getByRole('button', { name: 'Pen' }));
    expect(editor.get()).toMatchObject({ tool: 'pen', panel: null });
    await press('Download PDF');
    expect(await screen.findByRole('dialog', { name: 'Download' })).toBeInTheDocument();
  });
});
