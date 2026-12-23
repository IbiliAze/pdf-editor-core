////////////////////////////////////////////////////////////////////////////////??CONTEXTS
import type { Line, Point } from '../../document/domain';
//////////////////////////////////////////////////////////////////////////////////??DOMAIN
import { heardFor, piecesOf, wordsBeside } from './beside';
import { isHidden } from './hidden';
import { asFormField, hintOf, newField, saidOf, toldOf, turned, typeSizeOf, type FieldElement } from './fieldElement';
import { freeName, freeOption, isFree, nameFrom, nameProblem, optionProblem, plainName, renamedCopies } from './names';
////////////////////////////////////////////////////////////////////////////////////////??

/** A line of a page whose letters are 6 wide and 12 high. */
const line = (text: string, x: number, top: number): Line =>
  ({
    id: `${text}-${x}`,
    pageId: 'p1',
    text,
    spans: [{ str: text, x, width: text.length * 6, extent: { right: x + text.length * 6, top, bottom: top + 12 } }],
    x,
    width: text.length * 6,
    top,
    height: 12,
    fontHeight: 12,
    angle: 0,
  }) as unknown as Line;

const field = (over: Partial<FieldElement> = {}): FieldElement => ({
  ...newField(over.kind ?? 'text'),
  id: 1,
  pageId: 'p1',
  x: 0,
  y: 0,
  name: 'Name',
  ...over,
});

describe('the name of a field', () => {
  it('is its own, also where a full stop makes groups of names', () => {
    expect(isFree('a', ['b', 'ab'])).toBe(true);
    expect(isFree('a', ['a'])).toBe(false);
    // The field `a` cannot be a group as well.
    expect([isFree('a.b', ['a']), isFree('a', ['a.b']), isFree('a.b', ['a.c'])]).toEqual([false, false, true]);
  });

  it('says what is wrong with one that was typed', () => {
    expect(nameProblem('Town', ['Name'])).toBeNull();
    expect(nameProblem('  ', [])).toMatch(/Give the field a name/);
    expect(nameProblem('a..b', [])).toMatch(/both sides/);
    expect(nameProblem('Name', ['Name'])).toMatch(/Another field has this name/);
    expect(nameProblem('Name.first', ['Name'])).toMatch(/“Name”/);
    expect(nameProblem('x'.repeat(101), [])).toMatch(/at most 100/);
  });

  it('goes on counting when it is taken', () => {
    expect(freeName('Name', [])).toBe('Name');
    expect(freeName('Name', ['Name'])).toBe('Name 2');
    expect(freeName('Line 4', ['Line 4', 'Line 5'])).toBe('Line 6');
    // A number at the end would not part the group from the field that has its name.
    expect(freeName('a.b', ['a', 'a 2'])).toBe('a 3.b');
    expect(freeName('a', ['a.b'])).toBe('a 2');
    expect(plainName('text', ['Text 1'])).toBe('Text 2');
    expect(freeOption('Card', ['Card', 'Card 2'])).toBe('Card 3');
  });

  it('is made of words without a full stop, which would make a group of them', () => {
    expect(nameFrom('  No. of  children ')).toBe('No of children');
  });

  it('is asked of every button of a group too', () => {
    expect(optionProblem('', [])).toMatch(/stands for/);
    expect(optionProblem('Card', ['Card'])).toMatch(/Another button/);
    expect(optionProblem('Cash', ['Card'])).toBeNull();
  });
});

describe('copies of fields', () => {
  const card = field({ id: 2, kind: 'radio', name: 'Pay', option: 'Card', start: true });
  const cash = field({ id: 3, kind: 'radio', name: 'Pay', option: 'Cash' });
  const name = field();

  it('have names of their own', () => {
    expect(
      renamedCopies(
        [
          { ...name, id: 4 },
          { ...name, id: 5 },
        ],
        [name],
        ['Name 2'],
      ).map(copy => copy.name),
    ).toEqual(['Name 3', 'Name 4']);
  });

  it('stay in the group when one of its buttons is copied, and stand for something else', () => {
    const [copy] = renamedCopies([{ ...card, id: 4 }], [card, cash], []);
    expect(copy).toMatchObject({ name: 'Pay', option: 'Card 2', start: false });
  });

  it('are another group when all of it is copied, as with its page', () => {
    const copies = renamedCopies([card, cash], [card, cash], []);
    expect(copies.map(({ name: group, option, start }) => [group, option, start])).toEqual([
      ['Pay 2', 'Card', true],
      ['Pay 2', 'Cash', false],
    ]);
  });
});

describe('the words beside a field', () => {
  it('are taken apart where a form leaves room to write', () => {
    expect(piecesOf(line('Name: ________ Date of birth ........ *', 0, 0)).map(({ words }) => words)).toEqual(['Name', 'Date of birth']);
    expect(piecesOf(line('Name      Town', 0, 0)).map(({ words }) => words)).toEqual(['Name', 'Town']);
    expect(piecesOf(line('____', 0, 0))).toEqual([]);
  });

  it('are taken apart where two parts of a line stand far from each other, by where their letters are when that is known', () => {
    const { spans, ...one } = line('No', 0, 0);
    const far = { ...spans[0], str: 'Date', x: 100, width: 24 };
    expect(piecesOf({ ...one, spans: [...spans, far] })).toMatchObject([{ words: 'No' }, { words: 'Date', at: { x: 100, w: 24 } }]);
    const edges = [[0, 9], [9, 11]]; // prettier-ignore
    expect(piecesOf({ ...one, spans: [{ ...spans[0], edges }] } as unknown as Line)).toMatchObject([{ words: 'No', at: { x: 0, w: 11 } }]);
  });

  it('are none that something lies over, and none of a piece whose letters are not known for certain', () => {
    const over = { removed: [], covers: [{ x: 60, y: 95, w: 60, h: 20 }] };
    const one = line('Name: Sam Patel', 0, 100);
    expect(piecesOf(one, over)).toEqual([]);
    const edges = [...one.text].map((_, i) => [i * 6, i * 6 + 6]);
    expect(piecesOf({ ...one, spans: [{ ...one.spans[0], edges }] } as unknown as Line, over).map(({ words }) => words)).toEqual(['Name: Sam']);
  });

  it('are none on a layer that is off, and none of a piece that has some on it when it is not known where', () => {
    const one = line('Name: Sam Patel', 0, 100);
    const off = [...one.text].map((_, i) => i > 9);
    expect(piecesOf({ ...one, spans: [{ ...one.spans[0], off }] })).toEqual([]);
    const edges = [...one.text].map((_, i) => [i * 6, i * 6 + 6]);
    expect(piecesOf({ ...one, spans: [{ ...one.spans[0], edges, off }] } as unknown as Line).map(({ words }) => words)).toEqual(['Name: Sam']);
  });

  it('are read however long one of them is', () => {
    const one = line('x'.repeat(200_000), 0, 100);
    const edges = [...one.text].map((_, i) => [i * 6, i * 6 + 6]);
    const shown = { x: 0, y: 0, w: 2_000_000, h: 200 };
    expect(piecesOf({ ...one, spans: [{ ...one.spans[0], edges }] } as unknown as Line, undefined, shown)).toMatchObject([{ at: { x: 0, w: 1_200_000 } }]);
  });

  it('are hidden by what covers them, whichever way that is turned, and not by what touches them', () => {
    const box = { x: 100, y: 100, w: 40, h: 12 };
    const under = (...covers: { x: number; y: number; w: number; h: number; angle?: number }[]) => isHidden(box, { removed: [], covers });
    expect(under({ x: 90, y: 90, w: 60, h: 40 })).toBe(true);
    // The same place, as something sees it that is turned by a right angle.
    expect(under({ x: 90, y: -150, w: 40, h: 60, angle: 90 })).toBe(true);
    expect(under({ x: 90, y: -90, w: 40, h: 60, angle: 90 })).toBe(false);
    expect(under({ x: 139, y: 90, w: 60, h: 40 })).toBe(false);
    expect(under({ x: 90, y: 110, w: 60, h: 40 })).toBe(false);
    // Nothing of what is removed may be left.
    expect(isHidden(box, { removed: [{ x: 139, y: 90, w: 60, h: 40 }], covers: [] })).toBe(true);
  });

  it('are the ones before it in its row, or else the ones over it', () => {
    const lines = [line('Name: ____________ Town: ____________', 0, 100), line('Notes', 300, 180), line('Far away', 0, 400)].flatMap(one => piecesOf(one));
    expect(wordsBeside({ x: 40, y: 98, w: 70, h: 16 }, lines).before?.words).toBe('Name');
    expect(wordsBeside({ x: 150, y: 98, w: 70, h: 16 }, lines).before?.words).toBe('Town');
    expect(wordsBeside({ x: 300, y: 195, w: 200, h: 60 }, lines).before?.words).toBe('Notes');
    expect(wordsBeside({ x: 300, y: 260, w: 200, h: 20 }, lines)).toEqual({ before: undefined, behind: undefined });
  });

  it('stand behind a tick box, and are what a button of a group stands for', () => {
    const lines = [line('How to pay:', 0, 100), line('No. 7 card', 100, 100)].flatMap(one => piecesOf(one));
    const box = { x: 80, y: 99, w: 12, h: 12 };
    expect(heardFor('checkbox', box, lines)).toMatchObject({ name: 'No 7 card', label: 'No. 7 card' });
    expect(heardFor('radio', box, lines)).toMatchObject({ name: 'How to pay', label: 'How to pay', option: 'No. 7 card' });
    expect(heardFor('radio', box, lines).heard.map(({ as }) => as)).toEqual(['name', 'label', 'option']);
    expect(heardFor('text', { x: 300, y: 300, w: 10, h: 10 }, lines)).toEqual({ heard: [] });
  });
});

describe('a field', () => {
  it('is set in the size of a line, in one that fits a low field, or in the one that somebody chose', () => {
    expect(typeSizeOf(field())).toBe(12);
    expect(typeSizeOf(field({ h: 10 }))).toBe(6.2);
    expect(typeSizeOf(field({ h: 10, size: 9 }))).toBe(9);
    expect(typeSizeOf(field({ h: 200, multiline: true }))).toBe(12);
    // On its side, how high it is was its width.
    expect(typeSizeOf(field({ w: 10, h: 180, turn: 90 }))).toBe(6.2);
  });

  it('is announced by what it is for, and by its name when nobody has said', () => {
    expect(saidOf(field())).toBe('Name');
    expect(saidOf(field({ label: 'Your name' }))).toBe('Your name');
    expect(saidOf(field({ kind: 'date', format: 'DD/MM/YYYY', name: 'Born' }))).toBe('Born (DD/MM/YYYY)');
    expect(saidOf(field({ kind: 'radio', label: 'How to pay', option: 'Card' }))).toBe('How to pay: Card');
    // A file that says the name twice says nothing more.
    expect(toldOf(field())).toBeUndefined();
    expect(toldOf(field({ label: 'Your name' }))).toBe('Your name');
  });

  it('says what it is while it is empty', () => {
    expect((['text', 'date', 'signature', 'checkbox'] as const).map(kind => hintOf(field(newField(kind))))).toEqual(['Text', 'DD/MM/YYYY', 'Signature', '']);
    expect(hintOf(field({ kind: 'date', format: undefined }))).toBe('Date');
  });

  it('is like the last one of its kind, so that a row of them is one look', () => {
    const last = field({ w: 90, h: 16, size: 8, frame: false, color: '#ff0000' });
    expect(newField('text', last)).toMatchObject({ w: 90, h: 16, size: 8, frame: false, color: '#ff0000', label: '' });
    expect(newField('text', { ...last, multiline: true, h: 90 })).toMatchObject({ h: 22 });
    expect(newField('date', field({ kind: 'date', format: 'YYYY-MM-DD' })).format).toBe('YYYY-MM-DD');
    // One that lies on its side since its page was turned is as wide as it is high there. The next one stands upright.
    expect(newField('text', { ...last, w: 16, h: 90, turn: 270 })).toMatchObject({ w: 90, h: 16 });
  });

  it('is read by the others as a field of the file is', () => {
    expect(asFormField(field({ kind: 'dropdown', options: ['A'], start: 'A' }))).toMatchObject({
      type: 'combo',
      options: [{ value: 'A', label: 'A' }],
      defaultValue: 'A',
    });
    expect(asFormField(field({ kind: 'radio', option: 'Card' }))).toMatchObject({ type: 'radio', exportValue: 'Card', label: 'Name: Card' });
    expect(asFormField(field({ kind: 'checkbox', maxLen: 3, turn: 90 }))).toMatchObject({
      type: 'checkbox',
      exportValue: 'Yes',
      maxLen: 3,
      angle: 90,
      id: 'field-1',
      elementId: 1,
    });
    expect(asFormField(field({ kind: 'signature' }))).toMatchObject({ type: 'signature', hint: 'Signature' });
  });

  it('turns with its page, and so does the place its name is from', () => {
    const turn = ({ x, y }: Point): Point => ({ x: 300 - y, y: x });
    const el = turned(field({ x: 10, y: 20, w: 100, h: 22, heard: [{ as: 'name', at: { x: 0, y: 20, w: 8, h: 10 } }] }), turn, 90);
    expect(el).toMatchObject({ x: 258, y: 10, w: 22, h: 100, turn: 90, heard: [{ at: { x: 270, y: 0, w: 10, h: 8 } }] });
    expect(turned(field(), turn, 90).heard).toBeUndefined();
    // Words on another page stay where they are.
    const elsewhere = { as: 'name', at: { x: 0, y: 20, w: 8, h: 10 }, pageId: 'p2' } as const;
    expect(turned(field({ heard: [elsewhere] }), turn, 90).heard).toEqual([elsewhere]);
  });
});
