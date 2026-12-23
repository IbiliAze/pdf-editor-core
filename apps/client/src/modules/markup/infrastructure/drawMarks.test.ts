////////////////////////////////////////////////////////////////////////////////??PACKAGES
import { degrees, PDFDocument, PDFName, PDFNumber, rgb } from 'pdf-lib';
////////////////////////////////////////////////////////////////////////////////////??TEST
import { annotationsIn, commentsIn, textIn } from '../../../test/comments';
import { blankPages, editorWith } from '../../../test/editor';
import { drawnPage, installEngine, openBytes } from '../../../test/engine';
import { element, everything } from '../../../test/pdfs';
////////////////////////////////////////////////////////////////////////////////??CONTEXTS
import { openDocument, pdfjsLib, type EditorElement } from '../../document';
import { buildPdf, exportStateOf } from '../../export';
//////////////////////////////////////////////////////////////////////////////////??DOMAIN
import type { Comment } from '../domain/comments';
////////////////////////////////////////////////////////////////////////////////////////??

beforeEach(installEngine);

const WHEN = Date.UTC(2026, 0, 5, 9, 30, 7);
const saying = (text: string, more: Partial<Comment> = {}): { comment: Comment } => ({ comment: { text, name: 'c1', at: WHEN, author: 'Ada', ...more } });
const highlight = (value: object = {}) => element({ id: 1, type: 'highlight', pageId: 'p1', x: 50, y: 40, w: 100, h: 20, color: '#fde047', ...value });
const lines = (kind: string, value: object = {}) =>
  element({
    id: 2,
    type: 'linemark',
    pageId: 'p1',
    kind,
    rects: [
      { x: 60, y: 100, w: 80, h: 20 },
      { x: 60, y: 130, w: 40, h: 20 },
    ],
    color: '#dc2626',
    ...value,
  });

const exported = async (...elements: EditorElement[]): Promise<Uint8Array> => {
  editorWith(elements, blankPages(1));
  return buildPdf(exportStateOf());
};

describe('a mark that nothing is said about', () => {
  it('is drawn on the page, and is no comment', async () => {
    const bytes = await exported(highlight(), lines('underline'), lines('strikeout', { id: 3, rects: [{ x: 60, y: 200, w: 80, h: 20 }] }));
    expect(await annotationsIn(bytes)).toEqual([]);
    const { at } = await drawnPage(bytes);
    expect(at(100, 50)).toBe('#fef1ad');
    expect([at(100, 117), at(80, 147), at(100, 211)].map(color => color !== '#ffffff')).toEqual([true, true, true]);
    expect([at(100, 105), at(100, 211 + 6), at(120, 147)]).toEqual(['#ffffff', '#ffffff', '#ffffff']);
  });

  it('is nothing when it is over nothing', async () => {
    expect(await annotationsIn(await exported(lines('underline', { rects: [], ...saying('Nowhere') })))).toEqual([]);
  });
});

describe('a mark with a comment', () => {
  it.each([
    [highlight(), 'Highlight', '[ 50 260 150 260 50 240 150 240 ]', '[ 50 240 150 260 ]'],
    [lines('underline'), 'Underline', '[ 60 200 140 200 60 180 140 180 60 170 100 170 60 150 100 150 ]', '[ 60 150 140 200 ]'],
    [lines('strikeout'), 'StrikeOut', '[ 60 200 140 200 60 180 140 180 60 170 100 170 60 150 100 150 ]', '[ 60 150 140 200 ]'],
  ])('is one that readers know: %#', async (el, subtype, quads, rect) => {
    const [found] = await annotationsIn(await exported({ ...el, ...saying('Czy to (na pewno) żółw?') } as EditorElement));
    expect(['Subtype', 'QuadPoints', 'Rect', 'F', 'Contents', 'T', 'NM', 'CreationDate', 'M'].map(key => textIn(found, key))).toEqual([
      ...[`/${subtype}`, quads, rect, '4', 'Czy to (na pewno) żółw?', 'Ada', 'c1', 'D:20260105093007Z', 'D:20260105093007Z'],
    ]);
  });

  it('names the corners of its words as they are turned, from the head of the first letter', async () => {
    const [found] = await annotationsIn(await exported(lines('underline', { turn: 90, rects: [{ x: 60, y: 60, w: 20, h: 80 }], ...saying('Down') })));
    expect(textIn(found, 'QuadPoints')).toBe('[ 80 240 80 160 60 240 60 160 ]');
  });

  it('has a line as thick as it is shown on a page of larger units', async () => {
    const doc = await PDFDocument.create();
    doc.addPage([400, 400]).node.set(PDFName.of('UserUnit'), PDFNumber.of(2));
    await openBytes(await doc.save());
    openDocument.set({
      elements: [
        { ...lines('underline', { rects: [{ x: 60, y: 100, w: 80, h: 100 }], ...saying('Here') }), pageId: openDocument.get().pages[0].id } as EditorElement,
      ],
    });
    // Six points of the page as shown are three of its own.
    expect(everything(await buildPdf(exportStateOf()))).toMatch(/\n3 w\n/);
  });

  it('says when it was changed, and is from the editor when nobody gave a name', async () => {
    const [found] = await annotationsIn(await exported(highlight(saying('New', { changed: WHEN + 60_000, author: undefined }))));
    expect(['T', 'CreationDate', 'M'].map(key => textIn(found, key))).toEqual(['Eight Mile PDF', 'D:20260105093007Z', 'D:20260105093107Z']);
  });

  const turnedWords = { turn: 90, rects: [{ x: 60, y: 60, w: 20, h: 80 }] };
  it.each([
    ['a plain page', 0, 1, false, {}],
    ['a page that is turned', 90, 1, false, {}],
    ['a page on its head', 180, 1, false, {}],
    ['a page that is turned the other way', 270, 1, false, {}],
    ['a page with a cut edge', 0, 1, true, {}],
    ['a turned page with a cut edge', 90, 1, true, {}],
    ['a page of larger units', 0, 2, true, {}],
    ['a turned page of larger units', 270, 2, true, {}],
    ['words that are turned', 0, 1, false, turnedWords],
    ['words that are turned, on a turned page', 90, 1, false, turnedWords],
  ])('looks on %s as it does without one, and lies in the same place', async (_what, rotate, unit, isCut, more) => {
    const doc = await PDFDocument.create();
    const page = doc.addPage([400, 400]);
    // Something dark to lie on, which a marker leaves as it is.
    for (let x = 0; x < 400; x += 20) page.drawRectangle({ x, y: 0, width: 10, height: 400, color: rgb(0.2, 0.2, 0.2) });
    page.setRotation(degrees(rotate));
    if (isCut) page.setCropBox(30, 50, 300, 280);
    if (unit !== 1) page.node.set(PDFName.of('UserUnit'), PDFNumber.of(unit));
    const bytes = await doc.save();
    const draw = async (el: EditorElement) => {
      await openBytes(bytes);
      openDocument.set({ elements: [{ ...el, pageId: openDocument.get().pages[0].id }] });
      return buildPdf(exportStateOf());
    };
    for (const el of [highlight(), lines('underline', more), lines('strikeout', more)]) {
      const [ink, comment] = [await draw(el), await draw({ ...el, ...saying('Here') } as EditorElement)];
      const [before, after] = [await drawnPage(ink), await drawnPage(comment)];
      const different: string[] = [];
      const drawn = new Set<string>();
      for (let y = 0; y < 180; y += 1) {
        // Every seventh column and every fifth row: a thin line crosses one of them, whichever way it goes.
        for (let x = 0; x < 180; x += y % 5 ? 7 : 1) {
          drawn.add(before.at(x, y));
          if (apart(before.at(x, y), after.at(x, y)) > 40) different.push(`${x},${y}`);
        }
      }
      expect(drawn.size).toBeGreaterThan(2);
      expect(different).toEqual([]);
      // pdf.js counts in the units of the page, and what it says is where the mark is pressed.
      const [read] = await commentsIn(comment);
      expect(read).toMatchObject({ text: 'Here', author: 'Ada', hasLook: true, areas: expect.any(Array) });
    }
  });
});

const apart = (a: string, b: string): number => Math.max(...[1, 3, 5].map(i => Math.abs(parseInt(a.slice(i, i + 2), 16) - parseInt(b.slice(i, i + 2), 16))));

describe('what was said to a comment', () => {
  const replies = [
    { name: 'r1', text: 'Yes', author: 'Kim', at: WHEN + 1000 },
    { name: 'r2', text: 'żaden', at: WHEN + 2000, changed: WHEN + 3000 },
  ];
  const states = [
    { name: 's1', state: 'Completed' as const, author: 'Kim', at: WHEN + 1000 },
    { name: 's2', state: 'Accepted' as const, at: WHEN + 2000 },
    { name: 's3', state: 'None' as const, author: 'Kim', at: WHEN + 3000 },
  ];

  it.each([
    ['a note', element({ id: 1, type: 'note', pageId: 'p1', x: 50, y: 40, color: '#fde047', ...saying('Look', { replies, states }).comment })],
    ['a mark', highlight(saying('Look', { replies, states }))],
  ])('is listed under it by readers: %s', async (_what, el) => {
    const bytes = await exported(el);
    const read = await pdfjsLib.getDocument({ data: bytes.slice() }).promise;
    const all = (await (await read.getPage(1)).getAnnotations({ intent: 'any' })) as Record<string, any>[];
    const [root, ...said] = all;
    expect(all.map(({ contentsObj }) => contentsObj.str)).toEqual([
      'Look',
      'Yes',
      'żaden',
      'Completed set by Kim',
      'Accepted set by Eight Mile PDF',
      'None set by Kim',
    ]);
    expect(said.map(({ titleObj }) => titleObj.str)).toEqual(['Kim', 'Eight Mile PDF', 'Kim', 'Eight Mile PDF', 'Kim']);
    expect(said.every(({ replyType, subtype, annotationFlags }) => replyType === 'R' && subtype === 'Text' && annotationFlags === 30)).toBe(true);
    // Kim changed what they said of it before, and the others speak to the comment itself.
    expect(said.map(({ inReplyTo }) => inReplyTo)).toEqual([root.id, root.id, root.id, root.id, said[2].id]);
    expect(said.map(({ state, stateModel }) => [state, stateModel])).toEqual(
      [...Array(2).fill([undefined, undefined]), ['Completed', 'Review'], ['Accepted', 'Review'], ['None', 'Review']].map(([a, b]) => [a ?? null, b ?? null]),
    );
    await read.destroy();
  });

  it('cannot be seen on the page', async () => {
    const [bare, answered] = [
      await drawnPage(await exported(highlight(saying('Look')))),
      await drawnPage(await exported(highlight(saying('Look', { replies, states })))),
    ];
    for (let x = 40; x < 170; x += 2) for (let y = 30; y < 70; y += 2) expect(answered.at(x, y)).toBe(bare.at(x, y));
  });
});

describe('a note that nothing was written in yet', () => {
  it('has a name that is the same in each file', async () => {
    const note = element({ id: 7, type: 'note', pageId: 'p1', x: 50, y: 40, text: '', color: '#fde047' });
    const names = [await exported(note), await exported(note)].map(async bytes => textIn((await annotationsIn(bytes))[0], 'NM'));
    expect(await Promise.all(names)).toEqual(['comment-7', 'comment-7']);
  });
});
