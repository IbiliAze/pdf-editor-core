////////////////////////////////////////////////////////////////////////////////??PACKAGES
import { act, fireEvent, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
////////////////////////////////////////////////////////////////////////////////////??TEST
import { blankPages, editorWith, elements } from '../../../test/editor';
import { renderApp } from '../../../test/harness';
import { element, formField } from '../../../test/pdfs';
////////////////////////////////////////////////////////////////////////////////??CONTEXTS
import { openDocument, useDocument, type EditorElement, type FormField, type Page } from '../../document';
import { editor, STYLE_PANEL } from '../../workspace';
import PageView from '../../workspace/presentation/PageView';
import { useWindowEvents } from '../../workspace/presentation/useWindowEvents';
////////////////////////////////////////////////////////////////////////////////?USE-CASES
import { FIELD_TOOL } from '../application/fieldTool';
import { heldField } from '../application/fileFields';
//////////////////////////////////////////////////////////////////////////////////??DOMAIN
import { newField, type FieldElement, type FieldKind } from '../domain/fieldElement';
////////////////////////////////////////////////////////////////////////////////////////??

const FirstPage = () => {
  useWindowEvents();
  const page = useDocument(s => s.pages[0]);
  return <PageView page={page} index={0} />;
};

const field = (kind: FieldKind, over: Partial<FieldElement> = {}): FieldElement => ({
  ...newField(kind),
  id: 1,
  pageId: 'p1',
  x: 20,
  y: 30,
  name: 'Name',
  ...over,
});
const redaction = (id: number, over: object = {}): EditorElement => element({ id, type: 'redact', pageId: 'p1', x: 10, y: 20, w: 60, h: 40, ...over });

/** A page with these on it, and with these fields of its file. */
const show = (tool: string, added: EditorElement[], own: FormField[] = []) => {
  const pages: Page[] = blankPages(1).map(page => ({ ...page, source: { kind: 'pdf', docId: 'd1', pageIndex: 0 } }));
  editorWith(added, pages);
  openDocument.set({ pageText: { p1: { lines: [], blocks: [] } }, formFields: { p1: own } });
  editor.set({ tool });
  const { container } = renderApp(<FirstPage />);
  return { thing: () => container.querySelector<HTMLElement>('[data-kind]')!, container };
};
const input = (name: string | RegExp) => screen.queryByLabelText(name);
const said = () => [...document.querySelectorAll('[data-field]')].map(el => el.getAttribute('aria-label'));

describe('a field that was added', () => {
  it('looks like a field, and says what it is for as long as it is empty', async () => {
    show('edittext', [
      field('text'),
      field('date', { id: 2, name: 'Born', y: 60 }),
      field('dropdown', { id: 3, name: 'Town', y: 90 }),
      field('signature', { id: 4, name: 'Sign', y: 120 }),
    ]);
    expect(input('Name')).toHaveAttribute('placeholder', 'Text');
    expect(input('Born (DD/MM/YYYY)')).toHaveAttribute('placeholder', 'DD/MM/YYYY');
    expect(input('Town')).toHaveDisplayValue('Dropdown');
    expect(input('Sign')).toHaveTextContent('Signature');
    await userEvent.selectOptions(input('Town')!, 'Option 2');
    expect(openDocument.get().formValues).toEqual({ Town: 'Option 2' });
  });

  it('is filled in like one of the file, but for one that is locked', async () => {
    show('edittext', [
      field('text'),
      field('radio', { id: 2, name: 'Pay', option: 'Card', y: 60 }),
      field('radio', { id: 3, name: 'Pay', option: 'Cash', y: 80, start: true }),
      field('checkbox', { id: 4, name: 'News', y: 100, readOnly: true }),
    ]);
    await userEvent.type(input('Name')!, 'Sam');
    expect(input('Pay: Cash')).toBeChecked();
    await userEvent.click(input('Pay: Card')!);
    expect(input('Pay: Cash')).not.toBeChecked();
    await userEvent.click(input('News')!);
    expect(openDocument.get().formValues).toEqual({ Name: 'Sam', Pay: 'Card' });
    // Filling a form in selects nothing, or the arrow keys would move what is only being answered.
    expect(editor.get().selectedIds).toEqual([]);
  });

  it('is gone through with the Tab key among those of the file, as they are read', async () => {
    show('edittext', [field('text', { x: 20, y: 60, name: 'Second' }), field('checkbox', { id: 2, name: 'Fourth', x: 20, y: 120 })], [
      formField({ id: 'a', name: 'First', rect: { x: 20, y: 20, w: 100, h: 20 } }),
      formField({ id: 'b', name: 'Third', rect: { x: 20, y: 90, w: 100, h: 20 } }),
    ]); // prettier-ignore
    const heard: (string | null)[] = [];
    for (let i = 0; i < 4; i += 1) {
      await userEvent.tab();
      heard.push(document.activeElement!.getAttribute('aria-label'));
    }
    expect(heard).toEqual(['First', 'Second', 'Third', 'Fourth']);
  });

  it.each(['select', FIELD_TOOL])('is moved and selected with the tool "%s", which lets a press through what it is filled in with', tool => {
    const { thing } = show(tool, [field('text')]);
    expect(input('Name')).toHaveAttribute('data-arranged');
    fireEvent.pointerDown(thing(), { clientX: 30, clientY: 40 });
    fireEvent.pointerMove(window, { clientX: 50, clientY: 45 });
    fireEvent.pointerUp(window);
    expect(elements()).toMatchObject([{ x: 40, y: 35 }]);
    expect(editor.get().selectedIds).toEqual([1]);
    expect(thing()).toHaveAttribute('data-selected');
  });

  it('is selected by the Tab key there, and Escape goes from its words to the thing itself, which the arrows move', async () => {
    show(FIELD_TOOL, [field('text'), field('checkbox', { id: 2, name: 'News', y: 60 })]);
    await userEvent.tab();
    expect(editor.get().selectedIds).toEqual([1]);
    await userEvent.keyboard('Sam{Escape}{ArrowRight}');
    expect(document.activeElement).toBe(document.body);
    expect(elements()[0]).toMatchObject({ x: 21 });
    expect(openDocument.get().formValues).toEqual({ Name: 'Sam' });
    act(() => input('News')!.focus());
    await userEvent.keyboard('[Space]');
    expect(editor.get().selectedIds).toEqual([2]);
    expect(input('News')).toBeChecked();
  });

  it('is filled in by a double click', () => {
    const { container } = show(FIELD_TOOL, [
      field('text'),
      field('checkbox', { id: 2, name: 'News', y: 60 }),
      field('signature', { id: 3, name: 'Sign', y: 90 }),
    ]);
    const things = container.querySelectorAll('[data-kind]');
    fireEvent.doubleClick(things[0]);
    expect(input('Name')).toHaveFocus();
    fireEvent.doubleClick(things[1]);
    expect(input('News')).toBeChecked();
    // There is nothing to fill in in this one, so what it is is shown.
    fireEvent.doubleClick(things[2]);
    expect(editor.get().panel).toBe(STYLE_PANEL);
  });

  it('is drawn with what is in it when the fields are not shown', () => {
    const { container } = show('select', [
      field('text', { start: 'Sam Patel' }),
      field('checkbox', { id: 2, name: 'News', start: true, y: 60 }),
      field('checkbox', { id: 3, name: 'Post', y: 80 }),
      field('radio', { id: 4, name: 'Pay', option: 'Card', start: true, y: 100 }),
      field('dropdown', { id: 5, name: 'Town', y: 120, frame: false }),
    ]);
    act(() => editor.set({ showFields: false }));
    expect(said()).toEqual([]);
    const things = [...container.querySelectorAll<HTMLElement>('[data-kind]')];
    expect(things.map(({ textContent }) => textContent)).toEqual(['Sam Patel', '✓', '', '', '']);
    expect(things[3].querySelector('[data-tick] > span')).not.toBeNull();
    expect(things.map(({ style }) => Boolean(style.boxShadow))).toEqual([true, true, true, true, false]);
  });

  it('is an outline with the name of its kind while it is drawn', () => {
    const { container } = show(FIELD_TOOL, []);
    act(() => editor.set({ liveDraw: { ...field('text'), id: 0, x: 90, y: 50, w: -60, h: -20 } }));
    const outline = container.querySelector('[data-live]');
    expect(outline).toHaveTextContent('Text');
    expect(outline).toHaveStyle({ left: '30px', top: '30px', width: '60px', height: '20px' });
  });
});

describe('a field under a redaction', () => {
  it('is gone from the desk when it was added before, as it is from the file', () => {
    show('select', [field('text'), redaction(2, { x: 150 })]);
    expect(input('Name')).toBeNull();
    act(() => editor.set({ showFields: false }));
    expect(document.querySelector('[data-kind]')).toHaveTextContent('');
  });

  it('is there when it was put over it', () => {
    show('select', [redaction(2), field('text')]);
    expect(input('Name')).toBeInTheDocument();
  });

  it('is gone when the file brought it, and shows nothing of the part that is covered when that is not all of it', () => {
    const own = (id: string, name: string, x: number) => formField({ id, name, defaultValue: 'secret', rect: { x, y: 30, w: 40, h: 20 } });
    const { container } = show('select', [redaction(2)], [own('a', 'Under', 20), own('b', 'Partly', 50), own('c', 'Beside', 200)]);
    expect(said()).toEqual(['Partly', 'Beside']);
    const covers = [...container.querySelectorAll<HTMLElement>('[class*="redacted"]')];
    expect(covers.map(({ style }) => [style.left, style.top, style.width, style.height])).toEqual([['50px', '30px', '20px', '20px']]);
  });
});

describe('a field of the file', () => {
  it('is held once somebody is in it, for as long as it is there, and lets go of what was selected', async () => {
    show('select', [field('text')], [formField({ name: 'Own', rect: { x: 20, y: 90, w: 100, h: 20 } })]);
    editor.set({ selectedIds: [1] });
    await userEvent.click(input('Own')!);
    expect(heldField()?.name).toBe('Own');
    expect(editor.get().selectedIds).toEqual([]);
    act(() => openDocument.get().setParts({ removedFields: { d1: ['Own'] } }));
    expect(input('Own')).toBeNull();
    expect(heldField()).toBeNull();
  });
});
