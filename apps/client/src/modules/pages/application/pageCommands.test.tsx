////////////////////////////////////////////////////////////////////////////////??PACKAGES
import { act, screen } from '@testing-library/react';
////////////////////////////////////////////////////////////////////////////////////??TEST
import { blankPages, editorWith } from '../../../test/editor';
import { renderApp } from '../../../test/harness';
////////////////////////////////////////////////////////////////////////////////??CONTEXTS
import { openDocument } from '../../document';
import { editor, insertPdf, runCommand } from '../../workspace';
//////////////////////////////////////////////////////////////////////////////??COMPONENTS
import SplitDialog from '../presentation/SplitDialog';
////////////////////////////////////////////////////////////////////////////////////////??

vi.mock('../../workspace/application/files', async original => ({ ...(await original<object>()), insertPdf: vi.fn(async () => undefined) }));

const pages = () => openDocument.get().pages;

beforeEach(() => {
  editorWith([], blankPages(3));
  // Nothing is laid out here, so the page that was pressed last is the one in view.
  editor.set({ activePageId: 'p2' });
});

describe('what can be done to the page that is in view', () => {
  it('is a blank page after it, of its own size', () => {
    runCommand('blank-page');
    expect(pages()).toHaveLength(4);
    expect(pages()[2]).toMatchObject({ source: { kind: 'blank' }, width: 400, height: 300 });
    expect(
      pages()
        .map(({ id }) => id)
        .filter(id => /^p\d$/.test(id)),
    ).toEqual(['p1', 'p2', 'p3']);
  });

  it('is a turn to either side', () => {
    runCommand('rotate-right');
    expect(pages().map(({ rotation }) => rotation)).toEqual([0, 90, 0]);
    runCommand('rotate-left');
    expect(pages().map(({ rotation }) => rotation)).toEqual([0, 0, 0]);
    runCommand('rotate-left');
    expect(pages().map(({ rotation }) => rotation)).toEqual([0, 270, 0]);
  });

  it('is another PDF after it, once one was chosen', () => {
    const asked: HTMLInputElement[] = [];
    vi.spyOn(HTMLInputElement.prototype, 'click').mockImplementation(function click(this: HTMLInputElement) {
      asked.push(this);
    });
    runCommand('insert-pdf');
    const [input] = asked;
    expect(input.accept).toBe('application/pdf');
    input.onchange?.(new Event('change'));
    expect(insertPdf).not.toHaveBeenCalled();
    const file = new File(['%PDF'], 'more.pdf', { type: 'application/pdf' });
    Object.defineProperty(input, 'files', { value: [file] });
    input.onchange?.(new Event('change'));
    expect(insertPdf).toHaveBeenCalledExactlyOnceWith(file, 'p2');
  });

  it('is nothing without a document', () => {
    editorWith([], []);
    renderApp(<SplitDialog />);
    for (const id of ['blank-page', 'rotate-right', 'insert-pdf', 'split']) act(() => runCommand(id));
    expect(pages()).toEqual([]);
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });
});

it('asks where to split, whatever panel is open', () => {
  renderApp(<SplitDialog />);
  act(() => runCommand('split'));
  expect(screen.getByRole('dialog', { name: 'Split into separate files' })).toBeInTheDocument();
});
