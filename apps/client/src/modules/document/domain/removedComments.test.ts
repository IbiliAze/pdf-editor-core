//////////////////////////////////////////////////////////////////////////////////??DOMAIN
import { annotationNames, filePageOf, looksOf, refIn, removedCommentsOn, type Page } from '.';
////////////////////////////////////////////////////////////////////////////////////////??

const page = (over: Partial<Page> = {}): Page => ({
  id: 'p1',
  source: { kind: 'pdf', docId: 's', pageIndex: 2 },
  intrinsicRotation: 0,
  rotation: 0,
  width: 100,
  height: 100,
  ...over,
});

describe('the name of what lies on a page', () => {
  it('is the object that it is', () => {
    expect(
      annotationNames([
        { ref: '12R', subtype: 'Text', words: 'A' },
        { ref: '9R3', subtype: 'Popup', words: '' },
      ]),
    ).toEqual(['12R', '9R3']);
    expect([refIn('12R'), refIn('9R3'), refIn('annot_p0_4')]).toEqual(['12R', '9R3', null]);
  });

  it('is what it says when it is no object, whatever else is on the page and wherever pdf.js puts it', () => {
    const [text, widget, mark] = ['Text', 'Widget', 'Highlight'].map(subtype => ({ ref: null, subtype, words: 'Look here' }));
    const known = { ref: '4R', subtype: 'Text', words: '' };
    const [, ofText, , ofMark] = annotationNames([widget, text, known, mark]);
    expect(ofText).toMatch(/^direct:Text:\w+:1\/1$/);
    expect(ofMark).toMatch(/^direct:Highlight:\w+:1\/1$/);
    expect(annotationNames([text, known, mark, widget])).toEqual([ofText, '4R', ofMark, '']);
    expect(annotationNames([{ ...text, words: 'Something else' }, text])[1]).toBe(ofText);
    // Not every reader makes the same of a letter with an accent.
    expect(annotationNames([{ ...text, words: 'Löok hère' }])).toEqual(annotationNames([{ ...text, words: 'LÃ¶ok hÃ¨re' }]));
  });

  it('says how many there are of those that say the same, so that none is taken for another', () => {
    const text = { ref: null, subtype: 'Text', words: '好' };
    const three = annotationNames([text, text, { ...text, words: '不' }]);
    expect(new Set(three).size).toBe(3);
    expect(annotationNames([text, text]).filter(name => three.includes(name))).toEqual([]);
  });
});

describe('comments that were taken out', () => {
  const parts = { removedComments: { 's/2': ['4R'] } };

  it('are gone from every page that is that page of the file, and from no other', () => {
    expect(removedCommentsOn(page(), parts)).toEqual(['4R']);
    expect(removedCommentsOn(page({ id: 'copy' }), parts)).toEqual(['4R']);
    expect(removedCommentsOn(page({ source: { kind: 'pdf', docId: 's', pageIndex: 1 } }), parts)).toEqual([]);
    expect(removedCommentsOn(page({ source: { kind: 'blank' } }), parts)).toEqual([]);
    expect(removedCommentsOn(page(), {})).toEqual([]);
    expect(filePageOf(page({ source: { kind: 'blank' } }))).toBe('');
  });

  it('are not in its picture, and a page without any is told nothing of them', () => {
    expect(looksOf(page(), { formFields: {}, formValues: {}, parts }, true).marks).toEqual(['4R']);
    expect(looksOf(page(), { formFields: {}, formValues: {}, parts }, false).marks).toEqual(['4R']);
    expect(looksOf(page(), { formFields: {}, formValues: {}, parts: {} }, false)).not.toHaveProperty('marks');
  });
});
