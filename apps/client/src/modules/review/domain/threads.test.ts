////////////////////////////////////////////////////////////////////////////////////??TEST
import { element } from '../../../test/pdfs';
////////////////////////////////////////////////////////////////////////////////??CONTEXTS
import type { DocumentParts, Page, Rect } from '../../document/domain';
//////////////////////////////////////////////////////////////////////////////////??DOMAIN
import type { FileComment } from './fileComments';
import { fileConversations, inPageOrder, isResolved, isShown, ownConversations, peopleIn, withAnswers, withStates, type Conversation } from './threads';
////////////////////////////////////////////////////////////////////////////////////////??

const page: Page = { id: 'p1', source: { kind: 'pdf', docId: 'd', pageIndex: 0 }, intrinsicRotation: 0, rotation: 0, width: 400, height: 300 };
const comment = (name: string, more: Partial<FileComment> = {}): FileComment => ({
  name,
  subtype: 'Text',
  author: 'Sam',
  text: name,
  rect: [50, 200, 70, 220],
  ...more,
});
const reply = (name: string, answers: string, more: Partial<FileComment> = {}) => comment(name, { answers, author: 'Kim', ...more });
const list = (comments: FileComment[], parts: DocumentParts = {}, name: string | null = null, on: Page = page, unit = 1) =>
  fileConversations(on, { comments, view: [0, 0, 400, 300], unit }, parts, name);

describe('the comments that came with a page', () => {
  it('are listed with their answers under them, oldest first, and with their last state', () => {
    const [one, two, ...none] = list([
      comment('a', { at: 1 }),
      reply('late', 'a', { at: 30 }),
      reply('early', 'late', { at: 20 }),
      reply('done', 'a', { state: 'Completed', changed: 40 }),
      reply('open', 'done', { state: 'None', changed: 50, author: 'Ada' }),
      comment('b'),
    ]);
    expect(none).toEqual([]);
    expect(one).toMatchObject({
      key: 'd/0/a',
      pageId: 'p1',
      kind: 'Note',
      author: 'Sam',
      text: 'a',
      state: 'None',
      stateBy: 'Ada',
      isFromFile: true,
      filePage: 'd/0',
      needsIcon: true,
    });
    expect(one.replies.map(({ name }) => name)).toEqual(['early', 'late']);
    expect(two).toMatchObject({ key: 'd/0/b', replies: [], state: 'None', stateBy: '' });
  });

  it('say nothing of what became of an answer, of parts, and of what is only for whoever reads it', () => {
    const [one] = list([
      comment('a'),
      reply('r', 'a'),
      reply('r is done', 'r', { state: 'Completed' }),
      reply('part', 'a', { isPart: true }),
      reply('ticked', 'a', { isOther: true }),
    ]);
    expect(one.state).toBe('None');
    expect(one.replies.map(({ name }) => name)).toEqual(['r']);
    expect(list([comment('lost', { state: 'Completed' }), comment('tick', { isOther: true })])).toEqual([]);
  });

  it('have what was said to them here, and not what was removed here', () => {
    const parts: DocumentParts = {
      review: {
        'd/0': {
          threads: { a: { replies: [{ name: 'mine', text: 'Yes', author: 'Ada', at: 9 }], states: [{ name: 's', state: 'Rejected', at: 9, author: 'Ada' }] } },
          texts: { b: { text: 'New words', changed: 7 } },
        },
      },
      removedComments: { 'd/0': ['r', 'c'] },
    };
    const all = list([comment('a'), reply('r', 'a'), comment('b'), comment('c'), reply('of c', 'c')], parts);
    expect(all.map(({ text, changed, state }) => [text, changed, state])).toEqual([
      ['a', undefined, 'Rejected'],
      ['New words', 7, 'None'],
    ]);
    expect(all[0].replies).toEqual([{ name: 'mine', text: 'Yes', author: 'Ada', at: 9, changed: undefined, isOwn: true, isFromFile: false }]);
  });

  it('are one’s own when they are signed alike, with a name, and can be changed', () => {
    const all = [comment('a'), comment('b', { author: '' }), comment('c', { subtype: 'FreeText' }), comment('d', { author: 'Kim' })];
    expect(list(all, {}, 'Sam').map(({ isOwn }) => isOwn)).toEqual([true, false, false, false]);
    expect(list(all, {}, '').some(({ isOwn }) => isOwn)).toBe(false);
    expect(list(all, {}, null).some(({ isOwn }) => isOwn)).toBe(false);
  });

  it('are listed without words where they are there to be read, and a drawing only when somebody said something', () => {
    const drawn = (name: string, text: string) => comment(name, { subtype: 'Ink', text });
    const all = list([comment('a', { text: '' }), drawn('b', ' '), drawn('c', 'Here'), drawn('d', ''), reply('e', 'd')]);
    expect(all.map(({ name, kind }) => [name, kind])).toEqual([
      ['a', 'Note'],
      ['c', 'Drawing'],
      ['d', 'Drawing'],
    ]);
  });

  it('lie where they are on the page as it is shown', () => {
    const mark = comment('a', { subtype: 'Highlight', rect: [50, 200, 150, 220], areas: [[50, 210, 100, 220]], hasLook: true, color: '#ffff00' });
    expect(list([mark])[0]).toMatchObject({
      box: { x: 50, y: 80, w: 100, h: 20 },
      areas: [{ x: 50, y: 80, w: 50, h: 10 }],
      color: '#ffff00',
      needsIcon: false,
    });
    expect(list([mark], {}, null, { ...page, rotation: 90 })[0].box).toEqual({ x: 200, y: 50, w: 20, h: 100 });
    expect(list([mark], {}, null, page, 2)[0].box).toEqual({ x: 100, y: 160, w: 200, h: 40 });
  });

  it('need no sign on the page where the file draws one, or hides them', () => {
    expect(list([comment('a', { hasLook: true }), comment('b', { isHidden: true })]).map(({ needsIcon, isHidden }) => [needsIcon, isHidden])).toEqual([
      [false, false],
      [false, true],
    ]);
  });
});

describe('what goes with a comment that is removed', () => {
  const all = [
    comment('a'),
    reply('r', 'a'),
    reply('rr', 'r'),
    reply('s', 'a', { state: 'Completed' }),
    reply('rs', 'r', { state: 'Completed' }),
    reply('rss', 'rs', { state: 'None' }),
    comment('b'),
  ];

  it('is everything that was said to it', () => {
    expect(withAnswers(all, 'a').toSorted()).toEqual(['a', 'r', 'rr', 'rs', 'rss', 's']);
    expect(withAnswers(all, 'b')).toEqual(['b']);
    expect(withAnswers([], 'gone')).toEqual(['gone']);
  });

  it('is only what became of it when it is an answer', () => {
    expect(withStates(all, 'r')).toEqual(['r', 'rs', 'rss']);
    expect(withStates([reply('x', 'y', { state: 'None' }), reply('y', 'x', { state: 'None' })], 'x')).toEqual(['x', 'y']);
  });
});

describe('the comments that were added here', () => {
  const box: Rect = { x: 1, y: 2, w: 3, h: 4 };
  const said = { text: 'Here', name: 'c1', author: 'Ada', at: 5 };

  it('are notes, and what was said about a mark', () => {
    const all = ownConversations(
      [
        element({
          id: 1,
          type: 'note',
          pageId: 'p1',
          ...said,
          replies: [
            { name: 'r2', text: 'B', at: 9 },
            { name: 'r1', text: 'A', at: 8 },
          ],
          states: [{ name: 's', state: 'Completed', at: 9 }],
        }),
        element({ id: 2, type: 'highlight', pageId: 'p1', comment: said }),
        element({ id: 3, type: 'linemark', kind: 'strikeout', pageId: 'p2', rects: [box, box], comment: { text: '' } }),
        element({ id: 4, type: 'highlight', pageId: 'p1' }),
        element({ id: 5, type: 'shape', pageId: 'p1' }),
      ],
      () => box,
    );
    expect(all.map(({ key, kind, elementId, pageId, areas }) => [key, kind, elementId, pageId, areas.length])).toEqual([
      ['own/1', 'Note', 1, 'p1', 1],
      ['own/2', 'Highlight', 2, 'p1', 1],
      ['own/3', 'Strike-out', 3, 'p2', 2],
    ]);
    expect(all[0]).toMatchObject({
      isOwn: true,
      isFromFile: false,
      state: 'Completed',
      stateBy: '',
      replies: [{ text: 'A' }, { text: 'B' }],
      at: 5,
      author: 'Ada',
    });
    expect(all[2]).toMatchObject({ name: '', author: '', at: undefined, text: '' });
  });

  it('are not there without a place', () => {
    expect(ownConversations([element({ id: 1, type: 'note', pageId: 'p1', ...said })], () => null)).toEqual([]);
  });
});

describe('the list', () => {
  const one = (more: Partial<Conversation>): Conversation =>
    ({ author: 'Sam', replies: [], state: 'None', box: { x: 0, y: 0, w: 1, h: 1 }, ...more }) as Conversation;

  it('goes down the page, and from left to right in a row', () => {
    const at = (x: number, y: number) => one({ box: { x, y, w: 1, h: 1 } });
    expect(inPageOrder([at(50, 100), at(9, 40), at(10, 103), at(90, 20)]).map(({ box }) => box.x)).toEqual([90, 9, 10, 50]);
  });

  it('can be cut down to what is open or resolved, and to one person, who may only have answered', () => {
    const open = one({});
    const [resolved, cancelled, rejected, accepted] = (['Completed', 'Cancelled', 'Rejected', 'Accepted'] as const).map(state =>
      one({ state, replies: [{ author: 'Kim' } as never] }),
    );
    const all = [open, resolved, cancelled, rejected, accepted];
    expect(all.map(isResolved)).toEqual([false, true, true, true, false]);
    expect(all.map(each => isShown(each, 'open', null))).toEqual([true, false, false, false, true]);
    expect(all.map(each => isShown(each, 'resolved', null))).toEqual([false, true, true, true, false]);
    expect(all.map(each => isShown(each, 'all', 'Kim'))).toEqual([false, true, true, true, true]);
    expect(isShown(open, 'open', 'Sam')).toBe(true);
    expect(peopleIn(all)).toEqual(['Kim', 'Sam']);
  });
});
