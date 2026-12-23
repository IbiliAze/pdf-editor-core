////////////////////////////////////////////////////////////////////////////////??PACKAGES
import { act, cleanup, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { PDFDocument, StandardFonts } from 'pdf-lib';
////////////////////////////////////////////////////////////////////////////////////??TEST
import { elements, freshEditor } from '../../test/editor';
import { fileOf, installEngine } from '../../test/engine';
import { renderApp } from '../../test/harness';
import { contains } from '../../test/pdfs';
////////////////////////////////////////////////////////////////////////////////??CONTEXTS
import { openDocument } from '../document';
import { editor, registry, type ExportOptions } from '../workspace';
import { exportStateOf } from '../export/application/exportState';
import { findBy } from '../search/application/kindsStore';
import SearchPanel from '../search/presentation/SearchPanel';
//////////////////////////////////////////////////////////////////////////////////??DOMAIN
import { newField, type FieldElement, type FieldKind } from './domain/fieldElement';
//////////////////////////////////////////////////////////////////////////////??COMPONENTS
import FlattenField from './presentation/FlattenField';
////////////////////////////////////////////////////////////////////////////////////////??

/** What is typed in a field that was added here has to be treated as the answers in a file's own fields are, wherever those are looked at. */

const MARKER = 'zanzibar@example.com';

const field = (kind: FieldKind, over: Partial<FieldElement> = {}): FieldElement => ({
  ...newField(kind),
  id: 1,
  pageId: openDocument.get().pages[0].id,
  x: 40,
  y: 100,
  name: 'contact',
  ...over,
});

/** A form of one field with an answer, and under it these. */
const open = async (...added: Parameters<typeof field>[]): Promise<void> => {
  const doc = await PDFDocument.create();
  const page = doc.addPage([400, 300]);
  page.drawText('Contact details', { x: 40, y: 250, font: await doc.embedFont(StandardFonts.Helvetica), size: 12 });
  const own = doc.getForm().createTextField('own');
  own.setText('kept as it is');
  own.addToPage(page, { x: 40, y: 210, width: 200, height: 20 });
  await openDocument.get().openFile(fileOf(await doc.save()));
  await openDocument.get().ensureAllPageText();
  openDocument.get().setNow(s => ({ ...s, elements: added.map(([kind, over], i) => field(kind, { id: i + 1, ...over })) }));
};

const written = async (id: string, options: ExportOptions = {}): Promise<Uint8Array> => {
  const { bytes } = await registry()
    .exporters.find(exporter => exporter.id === id)!
    .write(exportStateOf(), options);
  return bytes instanceof Blob ? new Uint8Array(await bytes.arrayBuffer()) : bytes;
};
const words = async (): Promise<string> => new TextDecoder().decode(await written('text'));
const typed = (formValues: Record<string, string | boolean>): void => openDocument.set({ formValues });

beforeEach(() => {
  freshEditor();
  installEngine();
});

describe('what is typed in a field that was added', () => {
  it('is found by its words and marked for removal as a whole, and is nowhere in any file then', async () => {
    await open(['text']);
    typed({ contact: MARKER });
    editor.get().openPanel('search');
    renderApp(<SearchPanel />);
    await userEvent.type(screen.getByRole('searchbox', { name: 'Find in document' }), 'zanzibar');
    expect(screen.getByRole('status')).toHaveTextContent('1 of 1');
    expect(contains(await written('pdf'), MARKER)).toBe(true);
    await userEvent.click(screen.getByRole('button', { name: 'Redact all' }));
    expect(elements()[1]).toMatchObject({ type: 'redact', x: 39, y: 99, w: 182, h: 24 });
    expect(contains(await written('pdf'), MARKER)).toBe(false);
    expect(contains(await written('pdf', { flattenForms: true }), MARKER)).toBe(false);
    expect(await words()).not.toContain('zanzibar');
  });

  it('is found by its kind, also when it is what the field starts with', async () => {
    await open(['text', { start: MARKER }]);
    findBy('kinds');
    editor.get().openPanel('search');
    renderApp(<SearchPanel />);
    expect(screen.getByRole('checkbox', { name: MARKER })).toBeChecked();
    await userEvent.click(screen.getByRole('button', { name: 'Redact 1' }));
    expect(contains(await written('pdf'), MARKER)).toBe(false);
  });

  it('is told in a file of words, where a choice is told by its name and a tick as a tick', async () => {
    await open(
      ['text'],
      ['dropdown', { y: 140, name: 'town', options: ['Cork', 'Galway'] }],
      ['checkbox', { y: 180, name: 'news' }],
      ['signature', { y: 210, name: 'sign' }],
    );
    typed({ contact: 'Sam Patel', town: 'Galway', news: true });
    const text = await words();
    for (const part of ['kept as it is', 'Sam Patel', 'Galway', '[x]']) expect(text).toContain(part);
    openDocument.get().setParts({ removedFields: { [Object.keys(openDocument.get().sources)[0]]: ['own'] } });
    expect(await words()).not.toContain('kept as it is');
  });

  it('comes back with the field when the browser kept the document', async () => {
    await open(['text', { heard: [{ as: 'name', at: { x: 1, y: 2, w: 3, h: 4 } }] }]);
    typed({ contact: 'Sam Patel' });
    const [before, { sources, documentId }] = [openDocument.get().snapshot(), openDocument.get()];
    const kept = JSON.parse(JSON.stringify(before));
    await openDocument.get().openStored({
      documentId,
      fileName: 'form',
      assets: [],
      snapshot: kept,
      sources: Object.values(sources).map(({ id, name, bytes }) => ({ id, name, bytes })) as never,
    });
    expect(openDocument.get().snapshot()).toEqual(before);
    expect(contains(await written('pdf'), 'Sam Patel')).toBe(true);
  });

  it('is on the sheets when several pages go on one, where nothing can be filled in', async () => {
    await open(['text']);
    typed({ contact: 'Sam Patel' });
    const doc = await PDFDocument.load(await written('pdf', { sheets: { layout: 2, paper: 'A4', frames: false } }));
    expect(doc.catalog.getAcroForm()).toBeUndefined();
    expect(contains(await doc.save(), 'Sam Patel')).toBe(true);
  });
});

describe('the question whether the fields are to be flattened', () => {
  const asks = () => {
    cleanup();
    renderApp(<FlattenField options={{}} change={() => undefined} pageIds={[]} />);
    return screen.queryByRole('checkbox', { name: /Flatten form fields/ }) !== null;
  };

  it('is asked where there are any: the file’s own as long as they are there, or ones that were added', async () => {
    await open();
    expect(asks()).toBe(true);
    act(() => openDocument.get().setParts({ removedFields: { [Object.keys(openDocument.get().sources)[0]]: ['own'] } }));
    expect(asks()).toBe(false);
    act(() => openDocument.set({ elements: [field('checkbox')] }));
    expect(asks()).toBe(true);
  });
});
