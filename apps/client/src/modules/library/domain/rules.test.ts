////////////////////////////////////////////////////////////////////////////////??CONTEXTS
import type { Snapshot } from '../../document/domain';
//////////////////////////////////////////////////////////////////////////////////??DOMAIN
import { howLongAgo } from './ago';
import { idsInUse } from './inUse';
import { LARGEST, refusalOf, ROOM, toMakeRoom } from './limits';
import { documentFrom, newestFirst, recentOf, type KeptRecord } from './record';
import { isSameBytes } from './sameBytes';
////////////////////////////////////////////////////////////////////////////////////////??

const page = (id: string, docId?: string) => ({
  id,
  source: docId ? { kind: 'pdf' as const, docId, pageIndex: 0 } : { kind: 'blank' as const },
  intrinsicRotation: 0,
  rotation: 0 as const,
  width: 10,
  height: 20,
});
const snapshot = (over: object = {}): Snapshot => ({ pages: [page('p1', 'src-1')], elements: [], formValues: {}, decorations: {}, parts: {}, ...over });
const record = (over: object = {}): KeptRecord => ({
  id: 'a',
  version: 1,
  name: 'lease',
  pageCount: 2,
  bytes: 5,
  savedAt: 7,
  work: 'none',
  picture: 'data:image/jpeg;base64,AA',
  sources: [{ id: 'src-1', name: 'lease', pageCount: 2 }],
  assets: [{ id: 'img-1', mime: 'image/png', width: 1, height: 2 }],
  lastNid: 9,
  ...over,
});

describe('whether a document is kept', () => {
  it('is no as soon as a protected file was in it, whatever its size', () => {
    expect(refusalOf([{ encrypted: false }], 1)).toBeNull();
    expect(refusalOf([{ encrypted: false }, { encrypted: true }], 1)).toBe('protected');
    expect(refusalOf([{ encrypted: true }], LARGEST + 1)).toBe('protected');
  });

  it('is no when it is larger than 100 MB', () => {
    expect(refusalOf([], LARGEST)).toBeNull();
    expect(refusalOf([], LARGEST + 1)).toBe('large');
    expect(LARGEST).toBe(100 * 1024 * 1024);
  });
});

describe('making room', () => {
  const taking = (id: string, savedAt: number, bytes = ROOM / 4) => ({ id, savedAt, bytes });
  const others = [taking('b', 2), taking('a', 1), taking('c', 3)];

  it('takes as many of the oldest as it needs, and no more', () => {
    expect(toMakeRoom(others, taking('new', 9), new Set())).toEqual([]);
    expect(toMakeRoom(others, taking('new', 9, ROOM / 4 + 1), new Set())).toEqual(['a']);
    expect(toMakeRoom(others, taking('new', 9, ROOM / 2 + 1), new Set())).toEqual(['a', 'b']);
  });

  it('takes none that is open, nor counts the document twice that it is made for', () => {
    expect(toMakeRoom(others, taking('new', 9, ROOM), new Set(['a', 'c']))).toEqual(['b']);
    expect(toMakeRoom(others, taking('a', 9, ROOM / 2), new Set())).toEqual([]);
  });

  it('takes none whose changes are nowhere else, and says when there is no room without them', () => {
    const [b, a, c] = others;
    const dear = [b, { ...a, work: 'here' }, { ...c, work: 'downloaded' }];
    expect(toMakeRoom(dear, taking('new', 9, ROOM / 4 + 1), new Set())).toEqual(['b']);
    expect(toMakeRoom(dear, taking('new', 9, (ROOM * 3) / 4), new Set())).toEqual(['b', 'c']);
    expect(toMakeRoom(dear, taking('new', 9, (ROOM * 3) / 4 + 1), new Set())).toBeNull();
    // Nor one in which something is not finished, whatever became of its changes.
    expect(toMakeRoom([{ ...a, work: 'none', typed: { review: ['Half'] } }, b], taking('new', 9, (ROOM * 3) / 4), new Set())).toEqual(['b']);
  });

  it('is not thrown by a record that says nothing sensible', () => {
    expect(toMakeRoom([null, 'x', { id: 'odd', bytes: 'many' }, ...others], taking('new', 9, ROOM), new Set())).toEqual(['odd', 'a', 'b', 'c']);
  });
});

describe('the files that a document needs', () => {
  it('are those that something in it names, wherever it does', () => {
    const now = snapshot({
      elements: [{ id: 1, type: 'image', pageId: 'p1', assetId: 'img-1' }],
      parts: { odd: { pictures: { 'img-2': true }, first: ['img-3'] } },
    });
    expect([...idsInUse(now, ['src-1', 'src-2', 'img-1', 'img-2', 'img-3', 'img-4'])]).toEqual(['src-1', 'img-1', 'img-2', 'img-3']);
  });
});

describe('how long ago', () => {
  const NOW = Date.UTC(2026, 11, 22, 12);
  const MINUTE = 60_000;
  it.each([
    [-5 * MINUTE, 'just now'],
    [MINUTE - 1, 'just now'],
    [MINUTE, '1 minute ago'],
    [59 * MINUTE, '59 minutes ago'],
    [60 * MINUTE, '1 hour ago'],
    [47 * 60 * MINUTE, '1 day ago'],
    [6 * 24 * 60 * MINUTE, '6 days ago'],
    [7 * 24 * 60 * MINUTE, '15 December 2026'],
  ])('%d ms is %s', (passed, words) => expect(howLongAgo(NOW - passed, NOW)).toBe(words));
});

describe('two files', () => {
  const file = (...bytes: number[]) => new Uint8Array(bytes).buffer;
  it('are the same only when every byte is, the last ones too', () => {
    expect(isSameBytes(file(1, 2, 3, 4, 5, 6), file(1, 2, 3, 4, 5, 6))).toBe(true);
    expect(isSameBytes(file(1, 2, 3, 4, 5, 6), file(1, 2, 3, 4, 5, 7))).toBe(false);
    expect(isSameBytes(file(1, 2, 3, 4), file(1, 9, 3, 4))).toBe(false);
    expect(isSameBytes(file(1), file(1, 2))).toBe(false);
    expect(isSameBytes(file(), file())).toBe(true);
  });
});

describe('a record in the list', () => {
  it('has what it says of itself, newest first', () => {
    expect(recentOf('a', record())).toEqual({
      id: 'a',
      name: 'lease',
      pageCount: 2,
      savedAt: 7,
      work: 'none',
      picture: 'data:image/jpeg;base64,AA',
      state: 'ready',
    });
    const list = [recentOf('old', record({ savedAt: 1 })), recentOf('new', record({ savedAt: 2 }))];
    expect(list.sort(newestFirst).map(({ id }) => id)).toEqual(['new', 'old']);
  });

  it('has work that is nowhere else when something is not finished in it, whatever became of its changes', () => {
    for (const work of ['none', 'downloaded', 'here']) expect(recentOf('a', record({ work, typed: { review: ['Half'] } })).work).toBe('here');
    expect(recentOf('a', record({ work: 'downloaded', typed: undefined })).work).toBe('downloaded');
  });

  it('is of a later release when its number is higher, and damaged when it is not what this one wrote', () => {
    expect(recentOf('a', record({ version: 2, sources: 'elsewhere' }))).toMatchObject({ state: 'newer', name: 'lease' });
    for (const damaged of [undefined, null, 'x', {}, record({ version: 0 }), record({ sources: [{}] }), record({ savedAt: Number.NaN }), record({ name: 5 })])
      expect(recentOf('a', damaged).state).toBe('damaged');
    expect(recentOf('a', undefined)).toEqual({ id: 'a', name: 'Untitled', pageCount: 0, savedAt: 0, work: 'here', picture: null, state: 'damaged' });
  });

  it('shows no picture that is an address of somewhere else', () => {
    expect(recentOf('a', record({ picture: 'https://example.com/look.gif' })).picture).toBeNull();
  });
});

describe('putting a document together again', () => {
  const bytes = new ArrayBuffer(5);
  const all = () => bytes;

  it('takes its files and pictures with their bytes', () => {
    expect(documentFrom(record(), snapshot(), all)).toEqual({
      documentId: 'a',
      fileName: 'lease',
      sources: [{ id: 'src-1', name: 'lease', pageCount: 2, encrypted: false, bytes }],
      assets: [{ id: 'img-1', mime: 'image/png', width: 1, height: 2, bytes }],
      snapshot: snapshot(),
      lastNid: 9,
    });
  });

  it('bears a snapshot that lacks any part but the pages', () => {
    expect(documentFrom(record(), { pages: [page('p1')] }, all)?.snapshot).toEqual({ pages: [page('p1')] });
  });

  it.each([
    ['its record is damaged', {}, snapshot(), all],
    ['its record is of a later release', record({ version: 2 }), snapshot(), all],
    ['its snapshot is missing', record(), undefined, all],
    ['it has no pages', record(), snapshot({ pages: [] }), all],
    ['a page is none', record(), snapshot({ pages: [{ id: 'p1' }] }), all],
    ['an element is none', record(), snapshot({ elements: [null] }), all],
    ['its form is none', record(), snapshot({ formValues: 3 }), all],
    ['the bytes of its file are missing', record({ assets: [] }), snapshot(), () => undefined],
    ['the bytes of a picture are missing', record(), snapshot(), (id: string) => (id === 'img-1' ? undefined : bytes)],
    ['a page is of a file that it does not have', record(), snapshot({ pages: [page('p1', 'src-2')] }), all],
  ])('gives nothing when %s', (_why, kept, now, bytesOf) => expect(documentFrom(kept, now, bytesOf)).toBeNull());
});
