////////////////////////////////////////////////////////////////////////////////////??TEST
import { element } from '../../../test/pdfs';
//////////////////////////////////////////////////////////////////////////////////??DOMAIN
import { commentOf, copiedComment, isSilent, signedComment, takesComment, withComment, worded, type Comment } from './comments';
////////////////////////////////////////////////////////////////////////////////////////??

const said = { name: 'c1', author: 'Ada', now: 100 };
const note = element({ id: 1, type: 'note', text: 'Look', x: 5 });
const mark = element({ id: 2, type: 'highlight', x: 5 });

describe('the comment of an element', () => {
  it('is what a note says, and what is said about a mark', () => {
    expect(commentOf(note)?.text).toBe('Look');
    expect(commentOf(mark)).toBeUndefined();
    expect(commentOf(withComment(mark, { text: 'Here' }))).toEqual({ text: 'Here' });
    expect(commentOf(withComment(element({ type: 'linemark' }), { text: 'Here' }))).toEqual({ text: 'Here' });
  });

  it('can be put on those, and on nothing else', () => {
    const box = element({ id: 3, type: 'shape' });
    expect([note, mark, element({ type: 'linemark' }), box].map(takesComment)).toEqual([true, true, true, false]);
    expect(withComment(box, { text: 'Here' })).toBe(box);
    expect(commentOf(box)).toBeUndefined();
  });

  it('can be taken off a mark, and a note keeps its own', () => {
    expect(withComment(withComment(mark, { text: 'Here' }), undefined)).toEqual(mark);
    expect(withComment(note, undefined)).toEqual(note);
    expect(withComment(note, { text: 'New' })).toMatchObject({ id: 1, type: 'note', x: 5, text: 'New' });
  });
});

describe('the words of a comment', () => {
  it('are signed and dated the first time, and changed after that', () => {
    const first = worded(undefined, 'One', said);
    expect(first).toEqual({ text: 'One', name: 'c1', at: 100, author: 'Ada' });
    expect(worded(first, 'Two', { name: 'c2', author: 'Kim', now: 200 })).toEqual({ ...first, text: 'Two', changed: 200 });
  });

  it('are from nobody when no name was given', () => {
    expect(worded({ text: '' }, 'One', { ...said, author: '' })).not.toHaveProperty('author');
  });

  it('go along with a copy, and what others said to them does not', () => {
    const comment: Comment = {
      ...worded(undefined, 'One', said),
      replies: [{ name: 'r', text: 'Yes', at: 1 }],
      states: [{ name: 's', state: 'Completed', at: 1 }],
    };
    expect(copiedComment(comment, 'c9')).toEqual({ text: 'One', name: 'c9', at: 100, author: 'Ada' });
    expect(copiedComment(undefined, 'c9')).toBeUndefined();
  });

  it('are none when there is nothing but spaces, unless somebody answered', () => {
    expect([undefined, { text: ' \n' }, { text: 'a' }, { text: '', replies: [{ name: 'r', text: 'Yes', at: 1 }] }].map(isSilent)).toEqual([
      true,
      true,
      false,
      false,
    ]);
  });
});

describe('a name that is given later', () => {
  it('signs what has none, and nothing that has one or that nobody wrote yet', () => {
    const thread = {
      replies: [
        { name: 'r1', text: 'Yes', at: 1 },
        { name: 'r2', text: 'No', at: 2, author: 'Kim' },
      ],
      states: [{ name: 's', state: 'Completed' as const, at: 3 }],
    };
    const signed = signedComment({ text: 'One', at: 1, ...thread }, 'Ada');
    expect(signed.author).toBe('Ada');
    expect(signed.replies?.map(({ author }) => author)).toEqual(['Ada', 'Kim']);
    expect(signed.states?.map(({ author }) => author)).toEqual(['Ada']);
    expect(signedComment({ text: '' }, 'Ada')).toEqual({ text: '' });
  });
});
