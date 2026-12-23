////////////////////////////////////////////////////////////////////////////////??PACKAGES
import { act, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
////////////////////////////////////////////////////////////////////////////////////??TEST
import { editorWith, elements } from '../../../test/editor';
import { renderApp } from '../../../test/harness';
import { formField } from '../../../test/pdfs';
////////////////////////////////////////////////////////////////////////////////??CONTEXTS
import { openDocument, type FormField } from '../../document';
import { editor, runCommand } from '../../workspace';
import { undo } from '../../workspace/application/elements';
////////////////////////////////////////////////////////////////////////////////?USE-CASES
import { holdField } from '../application/fileFields';
//////////////////////////////////////////////////////////////////////////////////??DOMAIN
import { newField, type FieldElement, type FieldKind } from '../domain/fieldElement';
//////////////////////////////////////////////////////////////////////////////??COMPONENTS
import FieldSection from './FieldSection';
////////////////////////////////////////////////////////////////////////////////////////??

const field = (kind: FieldKind, over: Partial<FieldElement> = {}): FieldElement => ({
  ...newField(kind),
  id: 1,
  pageId: 'p1',
  x: 20,
  y: 30,
  name: 'Town',
  ...over,
});
const [first, second] = [() => elements()[0] as FieldElement, () => elements()[1] as FieldElement];

/** Shows what can be set for the first of these. */
const open = (...added: FieldElement[]) => {
  editorWith(added);
  editor.set({ selectedIds: [added[0].id] });
  return renderApp(<FieldSection />);
};
const box = (name: string | RegExp) => screen.getByLabelText(name);
const write = async (name: string, words: string) => {
  await userEvent.clear(box(name));
  if (words) await userEvent.type(box(name), words);
};

describe('what can be set for a field', () => {
  it('is under the name of its kind, and nothing when no field is selected, or more than one', () => {
    open(field('dropdown'), field('text', { id: 2, name: 'Street' }));
    expect(screen.getByRole('heading', { name: 'Dropdown' })).toBeInTheDocument();
    act(() => editor.set({ selectedIds: [1, 2] }));
    expect(screen.queryByRole('heading')).toBeNull();
    act(() => editor.set({ selectedIds: [] }));
    expect(screen.queryByRole('heading')).toBeNull();
  });

  it('is its name, and says why one will not do, which is not kept', async () => {
    open(field('text'), field('text', { id: 2, name: 'Street' }));
    await write('Name', 'Street');
    expect(screen.getByText('Another field has this name. Choose another one.')).toBeInTheDocument();
    expect(first().name).toBe('Stree');
    await userEvent.tab();
    expect(box('Name')).toHaveValue('Stree');
    expect(screen.queryByText(/Another field has this name/)).toBeNull();
    await write('Name', 'City ');
    expect(first().name).toBe('City');
    act(() => undo());
    expect(first().name).toBe('Stree');
  });

  it('is what a screen reader says, and what it holds from the start', async () => {
    open(field('text'));
    await write('What it is for', 'Where you live');
    await write('What it says from the start', 'Cork');
    expect(first()).toMatchObject({ label: 'Where you live', start: 'Cork' });
  });

  it('is whether it has to be filled in, can be changed and has a line around it', async () => {
    open(field('text'));
    for (const name of ['Has to be filled in', 'Cannot be changed', 'A thin line around it']) await userEvent.click(box(name));
    expect(first()).toMatchObject({ required: true, readOnly: true, frame: false });
  });

  it('makes room for several lines, also in a field that lies on its side', async () => {
    open(field('text', { w: 180, h: 22 }));
    await userEvent.click(box('Several lines'));
    expect(first()).toMatchObject({ multiline: true, w: 180, h: 66 });
    expect(box('What it says from the start').tagName).toBe('TEXTAREA');
    await userEvent.click(box('Several lines'));
    expect(first()).toMatchObject({ multiline: false, h: 66 });
    act(() => openDocument.set({ elements: [field('text', { w: 22, h: 180, turn: 90 })] }));
    await userEvent.click(box('Several lines'));
    expect(first()).toMatchObject({ w: 66, h: 180 });
  });

  it('limits how much can be typed, and 0 does not', async () => {
    open(field('text'));
    await write('Characters at most', '12');
    expect(first().maxLen).toBe(12);
    await userEvent.tab();
    await write('Characters at most', '0');
    expect(first()).not.toHaveProperty('maxLen');
  });

  it('says how a date is written, and that nothing checks it', async () => {
    open(field('date'));
    await userEvent.selectOptions(box('How the date is written'), 'YYYY-MM-DD');
    expect(first().format).toBe('YYYY-MM-DD');
    expect(screen.getByText(/Nothing checks what somebody types/)).toBeInTheDocument();
  });

  it('gives a dropdown its choices, one on each line and each once', async () => {
    open(field('dropdown'));
    await write('Choices', '');
    expect(screen.getByText('Give it at least one choice.')).toBeInTheDocument();
    expect(first().options).toEqual(['Option 1', 'Option 2']);
    await userEvent.type(box('Choices'), 'Tea{Enter} Coffee {Enter}{Enter}Tea');
    expect(first().options).toEqual(['Tea', 'Coffee']);
    await userEvent.selectOptions(box('What it says from the start'), 'Coffee');
    expect(first().start).toBe('Coffee');
  });

  it('ticks a box from the start', async () => {
    open(field('checkbox'));
    await userEvent.click(box('Ticked from the start'));
    expect(first().start).toBe(true);
  });

  it('names a group of radio buttons once, and each of them by what it stands for', async () => {
    open(field('radio', { name: 'Pay', option: 'Card' }), field('radio', { id: 2, name: 'Pay', option: 'Cash' }));
    await write('Name of the group', 'How');
    expect([first().name, second().name]).toEqual(['How', 'How']);
    await write('What this button stands for', 'Cash');
    expect(screen.getByText('Another button of this group stands for that.')).toBeInTheDocument();
    expect(first().option).toBe('Cas');
    await userEvent.click(box('Chosen from the start'));
    expect(first().start).toBe(true);
  });

  it('promises nothing that a signature box does not do', () => {
    open(field('signature'));
    expect(screen.getByText('An empty box that somebody signs with another program. Nothing is signed here.')).toBeInTheDocument();
    expect(screen.queryByLabelText(/from the start/)).toBeNull();
  });

  it('moves and sizes it without the pointer, and each is a step of its own', async () => {
    open(field('text'));
    await write('From the left', '55.5');
    await write('Width', '90');
    expect(first()).toMatchObject({ x: 55.5, y: 30, w: 90, h: 22 });
    await userEvent.tab();
    act(() => undo());
    expect(first()).toMatchObject({ x: 55.5, w: 180 });
  });
});

describe('a field that came with the file', () => {
  const own = (over: Partial<FormField> = {}): FormField => formField({ name: 'topmostSubform[0].f1_01[0]', ...over });
  const openFile = (held: FormField | null, ...added: FieldElement[]) => {
    editorWith(added);
    const [page] = openDocument.get().pages;
    openDocument.set({
      pages: [{ ...page, source: { kind: 'pdf', docId: 'd1', pageIndex: 0 } }],
      formFields: { p1: [own(), own({ name: 'other' })] },
      formValues: { 'topmostSubform[0].f1_01[0]': 'Sam Patel', other: 'stays' },
    });
    holdField(held);
    return renderApp(<FieldSection />);
  };
  const removed = () => openDocument.get().parts.removedFields;

  it('is told by what it is for, and can be taken away with its answer, as one step', async () => {
    openFile(own({ label: 'Your first name' }));
    expect(screen.getByText('Your first name')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Take this field away' }));
    expect(removed()).toEqual({ d1: ['topmostSubform[0].f1_01[0]'] });
    expect(openDocument.get().formValues).toEqual({ other: 'stays' });
    expect(screen.queryByRole('heading')).toBeNull();
    act(() => undo());
    expect(removed()).toBeUndefined();
    expect(openDocument.get().formValues).toHaveProperty(['topmostSubform[0].f1_01[0]'], 'Sam Patel');
  });

  it('is told by its name when it says nothing of itself', () => {
    openFile(own());
    expect(screen.getByText('topmostSubform[0].f1_01[0]')).toBeInTheDocument();
  });

  it('can be taken away from the palette too, one after the other', () => {
    openFile(own());
    runCommand('take-field-away');
    runCommand('take-field-away');
    expect(removed()).toEqual({ d1: ['topmostSubform[0].f1_01[0]'] });
    act(() => holdField(own({ name: 'other' })));
    runCommand('take-field-away');
    expect(removed()).toEqual({ d1: ['topmostSubform[0].f1_01[0]', 'other'] });
  });

  it('gives way to what is selected, and is forgotten with its page and its document', () => {
    openFile(own(), field('text'));
    act(() => editor.set({ selectedIds: [1] }));
    expect(screen.getByRole('heading', { name: 'Text field' })).toBeInTheDocument();
    act(() => editor.set({ selectedIds: [] }));
    expect(screen.getByRole('heading', { name: 'A field of the file' })).toBeInTheDocument();
    act(() => openDocument.set({ pages: [] }));
    expect(screen.queryByRole('heading')).toBeNull();
  });
});
