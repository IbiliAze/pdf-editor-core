////////////////////////////////////////////////////////////////////////////////??CONTEXTS
import type { Thread } from '../../markup/domain/comments';
//////////////////////////////////////////////////////////////////////////////////??DOMAIN
import { answered, changeText, changeThread, commentsTouched, judged, reworded, signedReview, takenOut, withoutReply, type Review } from './review';
////////////////////////////////////////////////////////////////////////////////////////??

const reply = (name: string, text = name) => ({ name, text, at: 1 });

describe('what was said to the comments of a file', () => {
  it('is kept by page and by comment, beside what was there', () => {
    const one = changeThread(undefined, 'd/0', '8R', thread => answered(thread, reply('r1')));
    const two = changeThread(one, 'd/0', '8R', thread => judged(thread, { name: 's1', state: 'Completed', at: 2 }));
    const three = changeText(
      changeThread(two, 'd/1', '9R', thread => answered(thread, reply('r2'))),
      'd/0',
      '8R',
      'New',
      3,
    );
    expect(three).toEqual({
      'd/0': {
        threads: { '8R': { replies: [reply('r1')], states: [{ name: 's1', state: 'Completed', at: 2 }] } },
        texts: { '8R': { text: 'New', changed: 3 } },
      },
      'd/1': { threads: { '9R': { replies: [reply('r2')] } } },
    });
    expect(one).toEqual({ 'd/0': { threads: { '8R': { replies: [reply('r1')] } } } });
  });

  it('can be changed and taken back, one answer at a time', () => {
    const thread = { replies: [reply('r1'), reply('r2')] };
    expect(reworded(thread, 'r2', 'New', 5).replies).toEqual([reply('r1'), { ...reply('r2'), text: 'New', changed: 5 }]);
    expect(withoutReply(thread, 'r1').replies).toEqual([reply('r2')]);
    expect(reworded<Thread>({}, 'r2', 'New', 5).replies).toEqual([]);
    expect(withoutReply<Thread>({}, 'r1').replies).toEqual([]);
  });

  it('counts as an edit for each comment that something was said to, that was reworded or that was taken out', () => {
    expect(commentsTouched({})).toBe(0);
    const review = changeText(
      changeThread(undefined, 'a', 'x', thread => answered(answered(thread, reply('r1')), reply('r2'))),
      'a',
      'y',
      'New',
      1,
    );
    expect(commentsTouched({ review })).toBe(2);
    expect(commentsTouched({ review: changeText(review, 'a', 'x', 'New', 1) })).toBe(2);
    expect(commentsTouched({ review: changeThread(review, 'b', 'z', thread => ({ ...thread, replies: [] })) })).toBe(2);
  });

  it('counts a comment that was taken out once, with everything that went with it', () => {
    const said = changeText(
      changeThread(undefined, 'a', 'x', thread => answered(thread, reply('r1'))),
      'a',
      'x-reply',
      'New',
      1,
    );
    const names = ['x', 'x-reply', 'x-state'];
    const one = takenOut(said, 'a', 'x', names);
    expect(commentsTouched({ review: one, removedComments: { a: names } })).toBe(1);
    // An answer that went by itself, and then the comment it was for.
    const answer = takenOut(undefined, 'a', 'x-reply', ['x-reply']);
    expect(commentsTouched({ review: answer, removedComments: { a: ['x-reply'] } })).toBe(1);
    expect(commentsTouched({ review: takenOut(answer, 'a', 'x', names), removedComments: { a: names } })).toBe(1);
    expect(commentsTouched({ review: takenOut(one, 'b', 'q', ['q']), removedComments: { a: names, b: ['q'] } })).toBe(2);
  });

  it('is signed later where it has no name', () => {
    const review: Review = {
      a: { threads: { x: { replies: [reply('r1'), { ...reply('r2'), author: 'Kim' }], states: [{ name: 's', state: 'None', at: 1 }] } } },
      b: { texts: { y: { text: 'New', changed: 1 } } },
    };
    const signed = signedReview(review, 'Ada');
    expect(signed.a.threads?.x.replies?.map(({ author }) => author)).toEqual(['Ada', 'Kim']);
    expect(signed.a.threads?.x.states?.map(({ author }) => author)).toEqual(['Ada']);
    expect(signed.b).toBe(review.b);
  });
});
