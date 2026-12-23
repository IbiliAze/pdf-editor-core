////////////////////////////////////////////////////////////////////////////////////??TEST
import { blankPages, dragOver, editorWith, elements } from '../../../test/editor';
import { element, formField } from '../../../test/pdfs';
import { wordsOn } from '../../../test/words';
////////////////////////////////////////////////////////////////////////////////??CONTEXTS
import { openDocument, type Page } from '../../document';
import { editor } from '../../workspace';
import { duplicatePages } from '../../pages/application/pageActions';
import { duplicateSelected, undo } from '../../workspace/application/elements';
import { applyStyle, shownStyle } from '../../workspace/application/style';
////////////////////////////////////////////////////////////////////////////////?USE-CASES
import { learnNames, takenNames } from './fieldNames';
import {
  changeField,
  changeGroup,
  changeOption,
  changeOptions,
  changeStart,
  chooseKind,
  FIELD_TOOL,
  groupInHand,
  selectedField,
  startGroup,
  useFieldTool,
} from './fieldTool';
//////////////////////////////////////////////////////////////////////////////////??DOMAIN
import type { FieldElement } from '../domain/fieldElement';
////////////////////////////////////////////////////////////////////////////////////////??

const fields = (): FieldElement[] => elements() as FieldElement[];
const page = (): Page => openDocument.get().pages[0];
const values = () => openDocument.get().formValues;

/** A page of 400 by 300 with these words: `y` counts from its foot, as in the file. */
const open = (words: Parameters<typeof wordsOn>[1] = []): void => {
  editorWith();
  openDocument.set({ pageText: { p1: wordsOn('p1', words) } });
  editor.set({ tool: FIELD_TOOL });
};

const press = (x: number, y: number) => dragOver(page(), [{ x, y }]);

describe('putting a field on a page', () => {
  it('takes one press: it has its usual size, begins where the page was pressed, and is selected', () => {
    open();
    press(100, 80);
    expect(fields()).toMatchObject([{ type: 'field', kind: 'text', name: 'Text 1', label: '', pageId: 'p1', x: 100, y: 69, w: 180, h: 22 }]);
    expect(selectedField()).toBe(fields()[0]);
    // The next one can be put down at once.
    expect(editor.get().tool).toBe(FIELD_TOOL);
  });

  it('is told how large it is by a drag, whichever way it goes', () => {
    open();
    dragOver(page(), [{ x: 200, y: 90 }, { x: 150, y: 80 }, { x: 80, y: 60 }]); // prettier-ignore
    expect(fields()).toMatchObject([{ x: 80, y: 60, w: 120, h: 30 }]);
    expect(fields()[0].multiline).toBeUndefined();
  });

  it('takes several lines when it is drawn high enough for them', () => {
    open();
    dragOver(page(), [{ x: 20, y: 20 }, { x: 220, y: 100 }]); // prettier-ignore
    expect(fields()[0]).toMatchObject({ h: 80, multiline: true });
    // The next one that is only pressed is a line again.
    press(20, 150);
    expect(fields()[1]).toMatchObject({ w: 180, h: 22 });
    expect(fields()[1].multiline).toBeUndefined();
  });

  it('stays on the page, and in the window of one that was cropped', () => {
    open();
    press(395, 298);
    expect(fields()[0]).toMatchObject({ x: 220, y: 278 });
    openDocument.set({ pages: [{ ...page(), crop: { x: 50, y: 40, w: 250, h: 200 } }] });
    press(290, 41);
    expect(fields()[1]).toMatchObject({ x: 120, y: 40 });
  });

  it('puts what is ticked where the page was pressed, with its middle', () => {
    open();
    chooseKind('checkbox');
    press(100, 80);
    expect(fields()).toMatchObject([{ kind: 'checkbox', x: 93, y: 73, w: 14, h: 14, start: false }]);
  });

  it('is named by the words beside it, and keeps where it has them from', () => {
    open([
      ['Full name:', 20, 250],
      ['Send me news', 60, 200],
    ]);
    press(100, 47);
    chooseKind('checkbox');
    press(45, 97);
    expect(fields()).toMatchObject([
      { name: 'Full name', label: 'Full name' },
      { name: 'Send me news', label: 'Send me news' },
    ]);
    expect(fields()[0].heard?.map(({ as }) => as)).toEqual(['name', 'label']);
  });

  it('has a name that no other field has, in the file or here', async () => {
    open([['Name:', 20, 250]]);
    const pdfjs = { getFieldObjects: async () => ({ 'Name 2': [] }) };
    openDocument.set({ formFields: { p1: [formField({ name: 'Name' })] }, sources: { d1: { id: 'd1', pdfjs } } as never });
    await learnNames();
    press(80, 47);
    expect(fields()[0].name).toBe('Name 3');
    // Something that was typed under a name that is no longer there does not come back in a new field.
    openDocument.set({ elements: [], formValues: { 'Name 3': 'Sam Patel' } });
    press(80, 47);
    expect(fields()[0].name).toBe('Name 4');
  });

  it('is made like the last of its kind, because the fields of a form are alike', () => {
    open();
    press(20, 20);
    changeField(fields()[0].id, el => ({ ...el, w: 90, h: 18, frame: false, size: 9, color: '#1d4ed8' }));
    press(20, 60);
    expect(fields()[1]).toMatchObject({ w: 90, h: 18, frame: false, size: 9, color: '#1d4ed8', name: 'Text 2' });
  });
});

describe('radio buttons', () => {
  const pressAll = (...at: [number, number][]) => at.forEach(([x, y]) => press(x, y));

  it('join the group that was begun, each for the words behind it', () => {
    open([
      ['Vehicle', 20, 275],
      ['Car', 60, 250],
      ['Van', 60, 220],
    ]);
    chooseKind('radio');
    pressAll([47, 47], [47, 77], [47, 200]);
    expect(fields().map(({ name, option, label }) => [name, option, label])).toEqual([
      ['Vehicle', 'Car', 'Vehicle'],
      ['Vehicle', 'Van', 'Vehicle'],
      ['Vehicle', 'Option 3', 'Vehicle'],
    ]);
    // What they are all called stands beside the first of them.
    const [first, second] = fields().map(({ heard }) => heard?.find(({ as }) => as === 'name')?.at);
    expect(second).toEqual(first);
  });

  it('begin another group when somebody asks for one, or join the one that is selected', () => {
    open();
    chooseKind('radio');
    press(40, 40);
    startGroup();
    expect(groupInHand()).toBeNull();
    press(40, 80);
    expect(fields().map(({ name, option }) => [name, option])).toEqual([
      ['Choice 1', 'Option 1'],
      ['Choice 2', 'Option 1'],
    ]);
    expect(groupInHand()).toBe('Choice 2');
    editor.set({ selectedIds: [fields()[0].id] });
    press(80, 40);
    expect(fields()[2]).toMatchObject({ name: 'Choice 1', option: 'Option 2' });
  });

  it('remember that the words for their group stand on another page', () => {
    editorWith([], blankPages(2));
    openDocument.set({ pageText: { p1: wordsOn('p1', [['Vehicle', 20, 275]]) } });
    editor.set({ tool: FIELD_TOOL });
    chooseKind('radio');
    press(30, 47);
    dragOver(openDocument.get().pages[1], [{ x: 30, y: 47 }]);
    expect(fields()[1].name).toBe('Vehicle');
    expect(fields()[1].heard?.map(({ as, pageId }) => [as, pageId])).toEqual([
      ['name', 'p1'],
      ['label', 'p1'],
    ]);
  });

  it('forget a group that is gone', () => {
    open();
    chooseKind('radio');
    press(40, 40);
    openDocument.set({ elements: [] });
    editor.set({ selectedIds: [] });
    expect(groupInHand()).toBeNull();
  });
});

describe('changing a field', () => {
  const group = (): void => {
    open();
    chooseKind('radio');
    press(40, 40);
    press(40, 80);
  };

  it('gives it another name together with what was typed in it', () => {
    open();
    press(20, 20);
    openDocument.set({ formValues: { 'Text 1': 'Sam Patel', Town: 'left from a field that is gone' } });
    changeGroup(fields()[0], { name: 'Town' });
    expect(fields()[0].name).toBe('Town');
    expect(values()).toEqual({ Town: 'Sam Patel' });
    undo();
    expect(fields()[0].name).toBe('Text 1');
    expect(values()['Text 1']).toBe('Sam Patel');
    openDocument.set({ formValues: {} });
    changeGroup(fields()[0], { name: 'Town' });
    expect(values()).toEqual({});
  });

  it('forgets where a name came from once somebody typed another', () => {
    open([['Full name:', 20, 250]]);
    press(100, 47);
    changeGroup(fields()[0], { name: 'Applicant' });
    expect(fields()[0].heard?.map(({ as }) => as)).toEqual(['label']);
    changeGroup(fields()[0], { label: 'Who applies' });
    expect(fields()[0]).not.toHaveProperty('heard');
  });

  it('changes a whole group, and the next button still joins it', () => {
    group();
    changeGroup(fields()[0], { name: 'Pay' });
    changeGroup(fields()[1], { required: true });
    expect(fields()).toMatchObject([
      { name: 'Pay', required: true },
      { name: 'Pay', required: true },
    ]);
    expect(useFieldTool.getState().group).toBe('Pay');
  });

  it('keeps a button chosen that stands for something else now', () => {
    group();
    openDocument.set({ formValues: { 'Choice 1': 'Option 2' } });
    changeOption(fields()[1], 'Cash');
    expect(fields()[1].option).toBe('Cash');
    expect(values()).toEqual({ 'Choice 1': 'Cash' });
    changeOption(fields()[0], 'Card');
    expect(values()).toEqual({ 'Choice 1': 'Cash' });
  });

  it('starts with one button of a group chosen, and lets go of what was typed', () => {
    group();
    changeStart(fields()[0], true);
    openDocument.set({ formValues: { 'Choice 1': 'Option 1' } });
    changeStart(fields()[1], true);
    expect(fields().map(({ start }) => start)).toEqual([false, true]);
    expect(values()).toEqual({});
  });

  it('lets go of a choice that is no longer one', () => {
    open();
    chooseKind('dropdown');
    press(20, 20);
    changeStart(fields()[0], 'Option 2');
    openDocument.set({ formValues: { 'Dropdown 1': 'Option 1' } });
    changeOptions(fields()[0], ['Option 1', 'Tea']);
    expect(fields()[0]).toMatchObject({ options: ['Option 1', 'Tea'], start: '' });
    expect(values()).toEqual({ 'Dropdown 1': 'Option 1' });
    changeStart(fields()[0], 'Tea');
    openDocument.set({ formValues: { 'Dropdown 1': 'Option 1' } });
    changeOptions(fields()[0], ['Tea']);
    expect(fields()[0].start).toBe('Tea');
    expect(values()).toEqual({});
  });

  it('is one step for as long as somebody types', () => {
    open();
    press(20, 20);
    const steps = openDocument.get().past.length;
    changeGroup(fields()[0], { name: 'T' }, true);
    changeGroup(fields()[0], { name: 'To' }, false);
    changeStart(fields()[0], 'x', false);
    expect(openDocument.get().past).toHaveLength(steps + 1);
    undo();
    expect(fields()[0]).toMatchObject({ name: 'Text 1', start: '' });
  });
});

describe('the type of a field', () => {
  const colourOf = () => fields()[0].color;

  it('is set where all type is set', () => {
    open();
    press(20, 20);
    expect(shownStyle(editor.get(), openDocument.get())).toMatchObject({ size: 12, color: '#111827' });
    applyStyle({ size: 9, color: '#1d4ed8' });
    expect(fields()[0]).toMatchObject({ size: 9, color: '#1d4ed8' });
    // What it is already, and what a field has not, change nothing, so there is nothing to take back.
    const steps = openDocument.get().past.length;
    applyStyle({ size: 9 });
    applyStyle({ bold: true });
    expect(openDocument.get().past).toHaveLength(steps);
  });

  it('is only a colour for a tick, which is as large as its box', () => {
    open();
    chooseKind('checkbox');
    press(20, 20);
    applyStyle({ size: 40 });
    expect(fields()[0]).not.toHaveProperty('size');
    applyStyle({ color: '#dc2626' });
    expect(colourOf()).toBe('#dc2626');
  });
});

describe('a copy of a field', () => {
  it('has a name of its own, on the same page and on a copy of the page', () => {
    open([['Full name:', 20, 250]]);
    press(100, 47);
    duplicateSelected();
    expect(fields().map(({ name }) => name)).toEqual(['Full name', 'Full name 2']);
    duplicatePages(['p1']);
    expect(fields().map(({ name }) => name)).toEqual(['Full name', 'Full name 2', 'Full name 3', 'Full name 4']);
    expect(new Set(fields().map(({ pageId }) => pageId)).size).toBe(2);
  });
});

describe('the names that are taken', () => {
  it('are none of a field that was taken away, nor of the one that is being named', () => {
    editorWith([element({ id: 1, type: 'field', kind: 'text', name: 'Town', pageId: 'p1' })]);
    openDocument.set({
      pages: [{ ...page(), source: { kind: 'pdf', docId: 'd1', pageIndex: 0 } }],
      formFields: { p1: [formField({ name: 'a' }), formField({ name: 'b' })] },
      parts: { removedFields: { d1: ['b'] } },
    });
    expect([...takenNames()]).toEqual(['a', 'Town']);
    expect([...takenNames('Town')]).toEqual(['a']);
  });

  it('can be asked for in a file whose form cannot be read', async () => {
    editorWith();
    const getFieldObjects = vi.fn(async () => Promise.reject(new Error('broken')));
    openDocument.set({ sources: { d1: { id: 'd1', pdfjs: { getFieldObjects } } } as never });
    await learnNames();
    await learnNames();
    expect(getFieldObjects).toHaveBeenCalledTimes(1);
    expect([...takenNames()]).toEqual([]);
  });
});
