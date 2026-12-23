////////////////////////////////////////////////////////////////////////////////??PACKAGES
import { act, fireEvent, screen, waitFor } from '@testing-library/react';
import { PDFDocument } from 'pdf-lib';
////////////////////////////////////////////////////////////////////////////////////??TEST
import { editorWith } from '../../../test/editor';
import { installEngine, openBytes } from '../../../test/engine';
import { renderApp } from '../../../test/harness';
import { MARKERS, talkative } from '../../../test/hidden';
////////////////////////////////////////////////////////////////////////////////??CONTEXTS
import { openDocument } from '../../document';
import { editor, runCommand } from '../../workspace';
//////////////////////////////////////////////////////////////////////////////??COMPONENTS
import DetailsSection from './DetailsSection';
////////////////////////////////////////////////////////////////////////////////////////??

const field = (name: string) => screen.getByRole('textbox', { name });
const remove = () => screen.getByRole('checkbox', { name: 'Remove all details when downloading' });
const type = (name: string, value: string) => fireEvent.change(field(name), { target: { value } });
const details = () => openDocument.get().parts.details;

beforeEach(async () => {
  installEngine();
  editorWith();
});

const show = async (bytes: Uint8Array): Promise<void> => {
  await openBytes(bytes);
  renderApp(<DetailsSection />);
  await screen.findByText(/not seen on its pages:|Nothing else was found/);
};

describe('the details of the document', () => {
  it('are shown with all that is hidden in the file, in plain words', async () => {
    await show(await talkative());
    await waitFor(() => expect(field('Title')).toHaveValue(MARKERS.title));
    expect(field('Author')).toHaveValue(MARKERS.author);
    expect(screen.getByText('Example Writer 4, Example Library 2')).toBeInTheDocument();
    expect(screen.getByText('3 May 2024 at 14:02')).toBeInTheDocument();
    expect(screen.getByText(MARKERS.company)).toBeInTheDocument();
    const lines = screen.getAllByRole('listitem').map(({ textContent }) => textContent);
    expect(lines).toHaveLength(8);
    expect(lines).toContain('One layer: Dimensions');
    expect(remove()).toHaveAccessibleDescription(/except the layers,/);
  });

  it('are nearly none in a file that says little', async () => {
    const doc = await PDFDocument.create({ updateMetadata: false });
    doc.addPage([200, 200]);
    await show(await doc.save());
    expect(screen.getByText('Nothing else was found in the file.')).toBeInTheDocument();
    expect(screen.queryByRole('list')).not.toBeInTheDocument();
    expect(remove()).not.toHaveAccessibleDescription(/layers/);
  });

  it('can be typed, a field in one step, and taken back', async () => {
    await show(await talkative());
    await waitFor(() => expect(field('Title')).toHaveValue(MARKERS.title));
    type('Title', 'H');
    type('Title', 'Harbour');
    type('Author', 'A. Example');
    expect(details()).toEqual({ title: 'Harbour', author: 'A. Example' });
    act(() => void openDocument.get().undo());
    expect(details()).toEqual({ title: 'Harbour' });
    act(() => void openDocument.get().undo());
    expect(details()).toBeUndefined();
    await waitFor(() => expect(field('Title')).toHaveValue(MARKERS.title));
  });

  it('begin another step when somebody comes back to a field', async () => {
    await show(await talkative());
    type('Subject', 'One');
    fireEvent.blur(field('Subject'));
    type('Subject', 'Two');
    act(() => void openDocument.get().undo());
    expect(details()).toEqual({ subject: 'One' });
  });

  it('can all be removed, and what was typed is still there when that is taken back', async () => {
    await show(await talkative());
    type('Title', 'Harbour');
    fireEvent.click(remove());
    expect(details()).toEqual({ title: 'Harbour', clean: true });
    expect(field('Title')).toBeDisabled();
    expect(field('Title')).toHaveValue('');
    fireEvent.click(remove());
    expect(field('Title')).toHaveValue('Harbour');
  });

  it('are what was typed alone, once the download is a new file', async () => {
    await show(await talkative());
    await waitFor(() => expect(field('Title')).toHaveValue(MARKERS.title));
    fireEvent.change(field('Author'), { target: { value: 'A. Example' } });
    act(() => openDocument.get().commit(s => ({ ...s, pages: [...s.pages, { ...s.pages[0], id: 'blank', source: { kind: 'blank' } }] })));
    await waitFor(() => expect(field('Title')).toHaveValue(''));
    expect(field('Author')).toHaveValue('A. Example');
    expect(screen.getByText(/written as a new file/)).toBeInTheDocument();
  });
});

it('is found from the palette', async () => {
  await openBytes(await talkative());
  runCommand('show-details');
  expect(editor.get().panel).toBe('document');
});
