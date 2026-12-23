////////////////////////////////////////////////////////////////////////////////////??TEST
import { blankPages, editorWith } from '../../../test/editor';
import { element, formField } from '../../../test/pdfs';
////////////////////////////////////////////////////////////////////////////////??CONTEXTS
import type { EditorElement, FormField, FormValue } from '../../document';
import type { ExportState } from '../../workspace';
//////////////////////////////////////////////////////////////////////////////////??DOMAIN
import { newField, type FieldElement } from '../domain/fieldElement';
////////////////////////////////////////////////////////////////////////////////////?INFRA
import { addedWords, answerWords } from './answerWords';
////////////////////////////////////////////////////////////////////////////////////////??

beforeEach(() => editorWith());

const [page] = blankPages(1);
const state = (fields: FormField[], formValues: Record<string, FormValue> = {}, elements: EditorElement[] = []) =>
  ({ pages: [page], formFields: { p1: fields }, formValues, elements, parts: {}, linesById: {}, blocksById: {} }) as unknown as ExportState;
const told = (fields: FormField[], formValues?: Record<string, FormValue>) => answerWords(state(fields, formValues), page).map(({ text }) => text);

const CHOICES = [
  { value: 'ls', label: 'Leeds' },
  { value: 'yk', label: 'York' },
];

describe('the words of an answer', () => {
  it('are a choice by the name that is shown for it, and every one of several', () => {
    const town = formField({ name: 'town', type: 'combo', options: CHOICES });
    expect(told([town], { town: 'yk' })).toEqual(['York']);
    expect(told([town], { town: 'other' })).toEqual(['other']);
    expect(told([{ ...town, type: 'list' }], { town: ['ls', 'yk'] })).toEqual(['Leeds, York']);
  });

  it('are a mark for what is ticked and for what is not, and none for a field that is empty', () => {
    const button = (exportValue: string) => formField({ name: 'pay', type: 'radio', exportValue, rect: { x: 0, y: 0, w: 10, h: 10 } });
    expect(told([button('Card'), button('Cash'), formField({ name: 'empty' })], { pay: 'Cash' })).toEqual(['[ ]', '[x]']);
    expect(told([formField({ name: 'wrong' })], { wrong: true })).toEqual([]);
  });

  it('are broken into lines where the field has several, without the empty ones', () => {
    const notes = formField({ name: 'notes', multiline: true, rect: { x: 0, y: 0, w: 80, h: 60 } });
    const rows = told([notes], { notes: 'One two three four five\n\nsix' });
    expect(rows.length).toBeGreaterThan(2);
    expect(rows.join(' ')).toBe('One two three four five six');
  });
});

describe('the words of a field that was added', () => {
  const field = (over: Partial<FieldElement> = {}): FieldElement => ({
    ...newField('text'),
    id: 1,
    pageId: 'p1',
    x: 20,
    y: 20,
    name: 'a',
    start: 'Sam',
    ...over,
  });
  const redaction = element({ id: 9, type: 'redact', pageId: 'p1', x: 10, y: 10, w: 30, h: 30 });
  const words = (...elements: EditorElement[]) => addedWords(state([], {}, elements), page).map(({ text }) => text);

  it('are told unless a redaction that was drawn later touches it', () => {
    expect(words(field())).toEqual(['Sam']);
    expect(words(redaction, field())).toEqual(['Sam']);
    expect(words(field(), redaction)).toEqual([]);
    expect(words(field({ y: 100 }), redaction)).toEqual(['Sam']);
  });

  it('are none for a box that is to be signed', () => {
    expect(words(field({ kind: 'signature', start: '' }))).toEqual([]);
  });
});
