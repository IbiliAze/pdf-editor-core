////////////////////////////////////////////////////////////////////////////////??PACKAGES
import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
////////////////////////////////////////////////////////////////////////////////////??TEST
import { blankPages, editorWith } from '../../../test/editor';
import { renderApp } from '../../../test/harness';
import { element, formField } from '../../../test/pdfs';
////////////////////////////////////////////////////////////////////////////////??CONTEXTS
import { CONTEXTS } from '../../all';
import { openDocument, type EditorElement } from '../../document';
import { installContexts, type DownloadField, type Exporter } from '../../workspace';
////////////////////////////////////////////////////////////////////////////////?USE-CASES
import { exporting } from '../contribution';
import { download, useDownloads } from '../application/download';
//////////////////////////////////////////////////////////////////////////////??COMPONENTS
import ExportDialog from './ExportDialog';
////////////////////////////////////////////////////////////////////////////////////////??

vi.mock('../application/download', async original => ({ ...(await original<object>()), download: vi.fn(async () => undefined) }));

/** Three pages of one file, as they are after opening it. */
const openThree = (elements: EditorElement[] = []): void => {
  editorWith(
    elements,
    blankPages(3).map((page, pageIndex) => ({ ...page, source: { kind: 'pdf', docId: 's', pageIndex } })),
  );
  openDocument.set({
    fileName: 'letter',
    sources: { s: { id: 's', name: 'letter', bytes: new ArrayBuffer(0), pdfjs: null as never, pageCount: 3, encrypted: false } },
  });
};
const redaction = (id: number, pageId: string) => element({ id, type: 'redact', pageId, x: 10, y: 10, w: 90, h: 20 });

const show = () => {
  useDownloads.setState({ dialogOpen: true });
  return renderApp(<ExportDialog />);
};
const field = (name: RegExp) => screen.getByRole('textbox', { name });
const fill = async (name: RegExp, value: string): Promise<void> => {
  await userEvent.clear(field(name));
  if (value) await userEvent.type(field(name), value);
};
const button = (name: string) => screen.getByRole('button', { name });
const press = (name: string) => userEvent.click(button(name));
const asked = () => vi.mocked(download).mock.calls.at(-1)?.[0][0];
const LEFT_BEHIND = /new file: attachments and the original's properties are left behind/;

beforeEach(() => {
  vi.mocked(download).mockClear();
  openThree();
});

describe('downloading', () => {
  it('asks for the whole file under its own name, and closes', async () => {
    show();
    expect(field(/^File name/)).toHaveValue('letter-edited');
    expect(screen.getByText('3 of 3 pages. Write all, or for example 1-3, 7.')).toBeInTheDocument();
    expect(screen.queryByText(LEFT_BEHIND)).not.toBeInTheDocument();
    await press('Download');
    // All of the pages are none in particular: that is how the original file is kept.
    expect(asked()).toEqual({ fileName: 'letter-edited', exporter: 'pdf', pageIds: undefined, flattenForms: false, redactDpi: 200 });
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('begins with what was asked for already, and the next time with nothing', async () => {
    editorWith();
    openThree();
    useDownloads.setState({ dialogOpen: true, startWith: { exporter: 'pdf', options: { smaller: 'strong' } } });
    renderApp(<ExportDialog />);
    expect(screen.getByRole('combobox', { name: 'Make the file smaller' })).toHaveValue('strong');
    await press('Download');
    expect(asked()).toMatchObject({ exporter: 'pdf', smaller: 'strong', redactDpi: 200 });
    expect(useDownloads.getState()).toMatchObject({ dialogOpen: false, startWith: {} });
  });

  it('can be left without a file', async () => {
    show();
    await press('Cancel');
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(download).not.toHaveBeenCalled();
  });

  it('is not asked about without a document', () => {
    editorWith([], []);
    show();
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('starts each time from the document as it is', async () => {
    openDocument.set({ fileName: '' });
    show();
    expect(field(/^File name/)).toHaveValue('document-edited');
    await fill(/^File name/, '  ');
    await press('Download');
    expect(asked()).toMatchObject({ fileName: 'document' });
  });

  it('takes some of the pages, and says that they are written as a new file', async () => {
    show();
    await fill(/^Pages/, '1, 3');
    expect(screen.getByText(/^2 of 3 pages\./)).toBeInTheDocument();
    expect(screen.getByText(LEFT_BEHIND)).toBeInTheDocument();
    await press('Download');
    expect(asked()).toMatchObject({ pageIds: ['p1', 'p3'] });
  });

  it('waits for a range that is in the document', async () => {
    show();
    await fill(/^Pages/, '9');
    expect(screen.getByText('That range does not match any pages. Check the numbers.')).toBeInTheDocument();
    expect(button('Download')).toBeDisabled();
    expect(screen.queryByText(LEFT_BEHIND)).not.toBeInTheDocument();
  });
});

describe('the kind of file', () => {
  const kinds = () => screen.queryByRole('combobox', { name: 'Kind of file' });
  const exporter = (id: string, order: number, hint?: string) => ({ id, label: id, extension: id, mime: '', order, hint, write: vi.fn() });
  const install = (...exporters: Exporter[]) =>
    installContexts([
      ...CONTEXTS.filter(({ name }) => name !== 'export' && name !== 'convert'),
      { ...exporting, exporters: [...exporting.exporters!, ...exporters], downloadFields: [...exporting.downloadFields!, SHARP] },
    ]);
  const SHARP: DownloadField = {
    name: 'sharp',
    order: 1,
    exporters: ['png'],
    ready: ({ redactDpi }) => redactDpi !== 200,
    Component: ({ options, change, pageIds }) => (
      <button type="button" onClick={() => change({ redactDpi: 72 })}>
        {`${pageIds.length} at ${options.redactDpi}`}
      </button>
    ),
  };

  it('is not asked while there is one', () => {
    installContexts([exporting]);
    show();
    expect(kinds()).not.toBeInTheDocument();
  });

  it('brings its own questions, and the download waits for their answers', async () => {
    install(exporter('png', 20, 'A picture of each page.'));
    show();
    await userEvent.selectOptions(kinds()!, 'png');
    expect(screen.getByText('A picture of each page.')).toBeInTheDocument();
    expect(screen.queryByRole('checkbox', { name: 'Protect with a password' })).not.toBeInTheDocument();
    expect(button('Download')).toBeDisabled();
    await press('3 at 200');
    await press('Download');
    expect(asked()).toMatchObject({ exporter: 'png', redactDpi: 72 });
  });

  it('has answers of its own, so that a password for a PDF goes with no picture', async () => {
    install(exporter('png', 20));
    show();
    await userEvent.click(screen.getByRole('checkbox', { name: 'Protect with a password' }));
    await userEvent.type(screen.getByLabelText(/^Password/), 'abcd');
    await userEvent.selectOptions(kinds()!, 'png');
    await press('3 at 200');
    await userEvent.selectOptions(kinds()!, 'pdf');
    expect(screen.getByLabelText(/^Password/)).toHaveValue('abcd');
    await userEvent.selectOptions(kinds()!, 'png');
    await press('Download');
    expect(asked()).toEqual({ fileName: 'letter-edited', exporter: 'png', pageIds: undefined, flattenForms: false, redactDpi: 72 });
  });

  it('is told that what was redacted is not in it, and no kind but a PDF is asked how fine such a page should be', async () => {
    openThree([redaction(1, 'p1')]);
    install(exporter('txt', 20));
    show();
    expect(screen.getByRole('alert')).toBeInTheDocument();
    await userEvent.selectOptions(kinds()!, 'txt');
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    expect(screen.getByText(/^What is under your redaction boxes is not in this file\./)).toBeInTheDocument();
  });

  it('says that a new file leaves things behind only of a PDF', async () => {
    install(exporter('png', 20));
    show();
    await fill(/^Pages/, '1');
    expect(screen.getByText(LEFT_BEHIND)).toBeInTheDocument();
    await userEvent.selectOptions(kinds()!, 'png');
    expect(screen.queryByText(LEFT_BEHIND)).not.toBeInTheDocument();
  });
});

describe('a form in it', () => {
  it('can be made so that nobody changes the answers, which is offered only where there is one', async () => {
    const flatten = () => screen.queryByRole('checkbox', { name: 'Flatten form fields so they cannot be changed' });
    openDocument.set({ formFields: { p1: [] } });
    const { unmount } = show();
    expect(flatten()).not.toBeInTheDocument();
    unmount();
    openDocument.set({ formFields: { p1: [], p2: [formField({ pageId: 'p2' })] } });
    show();
    await userEvent.click(flatten()!);
    await press('Download');
    expect(asked()).toMatchObject({ flattenForms: true });
  });
});

describe('a password for it', () => {
  it('has to be long enough to be one', async () => {
    show();
    expect(screen.queryByLabelText(/^Password/)).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole('checkbox', { name: 'Protect with a password' }));
    expect(screen.getByText(/it cannot be recovered/)).toBeInTheDocument();
    await userEvent.type(screen.getByLabelText(/^Password/), 'abc');
    expect(button('Download')).toBeDisabled();
    await userEvent.type(screen.getByLabelText(/^Password/), 'd');
    await press('Download');
    expect(asked()).toMatchObject({ password: { userPassword: 'abcd' } });
  });

  it('is dropped again when the box is cleared', async () => {
    show();
    const protect = screen.getByRole('checkbox', { name: 'Protect with a password' });
    await userEvent.click(protect);
    await userEvent.type(screen.getByLabelText(/^Password/), 'abcd');
    await userEvent.click(protect);
    await press('Download');
    expect(asked()).toMatchObject({ password: undefined });
  });
});

describe('something in it to remove', () => {
  beforeEach(() => openThree([redaction(1, 'p1'), redaction(2, 'p1'), redaction(3, 'p2')]));

  it('says which pages become pictures, and that the same words elsewhere stay', async () => {
    show();
    const warning = screen.getByRole('alert');
    expect(warning).toHaveTextContent('2 pages will be flattened to an image');
    expect(warning).toHaveTextContent('The same words anywhere you did not mark stay in the file, so check the download.');
    expect(screen.getByText(LEFT_BEHIND)).toBeInTheDocument();
    await userEvent.selectOptions(screen.getByRole('combobox', { name: 'Quality' }), '300 dpi (sharper)');
    await press('Download');
    expect(asked()).toMatchObject({ redactDpi: 300 });
  });

  it('counts only the pages that are asked for', async () => {
    show();
    await fill(/^Pages/, '2-3');
    expect(screen.getByRole('alert')).toHaveTextContent('1 page will be flattened to an image');
    await fill(/^Pages/, '3');
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });
});
