//////////////////////////////////////////////////////////////////////////////////??DOMAIN
import { findIn } from './find';
////////////////////////////////////////////////////////////////////////////////////////??

const items = [
  { label: 'Open a PDF', group: 'Actions', words: 'file choose' },
  { label: 'Zoom out', group: 'Actions' },
  { label: 'Find text', group: 'Actions' },
  { label: 'Edit text', group: 'Tools', words: 'Text' },
  { label: 'Pen', group: 'Tools', words: 'Mark up' },
  { label: 'Whiteout', group: 'Tools', words: 'Protect' },
  { label: 'Café note', group: 'Tools', words: 'Mark up' },
];
const found = (typed: string) => findIn(items, typed).map(({ label }) => label);

describe('looking for something by typing', () => {
  it('has everything, as it was, before anything is typed', () => {
    expect(findIn(items, ' ')).toEqual(items);
    expect(found('?')).toHaveLength(items.length);
  });

  it('finds every word, in the label, in the group or in another word for it', () => {
    expect(found('text edit')).toEqual(['Edit text']);
    expect(found('tools protect')).toEqual(['Whiteout']);
    expect(found('choose')).toEqual(['Open a PDF']);
    expect(found('edit nothing')).toEqual([]);
  });

  it('minds neither capitals nor accents nor signs', () => {
    expect(found('CAFE-NOTE')).toEqual(['Café note']);
    expect(found('café')).toEqual(['Café note']);
  });

  it('has what was meant before what only has the letters in it, and its group first', () => {
    expect(found('pen')).toEqual(['Pen', 'Open a PDF']);
    expect(found('out')).toEqual(['Zoom out', 'Whiteout']);
    expect(found('text')).toEqual(['Find text', 'Edit text']);
    // The letters are in Protect, where nobody would look for them.
    expect(found('rot')).toEqual([]);
  });

  it('puts a name that begins with it before one that has it, and that before another word for it', () => {
    const one = (label: string, words?: string) => ({ label, group: 'Actions', words });
    const all = [one('Redo', 'page'), one('Rotate this page'), one('Page numbers')];
    expect(findIn(all, 'page').map(({ label }) => label)).toEqual(['Page numbers', 'Rotate this page', 'Redo']);
  });

  it('keeps a group together', () => {
    const groups = findIn(items, 'e').map(({ group }) => group);
    expect(groups).toEqual([...groups].sort((a, b) => groups.indexOf(a) - groups.indexOf(b)));
  });
});
