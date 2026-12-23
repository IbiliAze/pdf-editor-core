////////////////////////////////////////////////////////////////////////////////??PACKAGES
import { PDFArray, PDFDict, PDFDocument, PDFName, PDFString, rgb, type PDFContext, type PDFRef } from 'pdf-lib';
////////////////////////////////////////////////////////////////////////////////////??TEST
import { freshEditor } from '../../../test/editor';
import { drawnPage, installEngine, openBytes } from '../../../test/engine';
////////////////////////////////////////////////////////////////////////////////??CONTEXTS
import { openDocument } from '../../document';
import { exportStateOf } from '../../export/application/exportState';
import { buildPdf } from '../../export/infrastructure/buildPdf';
import { redactRect } from '../../redaction';
import type { ExportOptions } from '../../workspace';
////////////////////////////////////////////////////////////////////////////////////?INFRA
import { plainLook } from './plainLook';
////////////////////////////////////////////////////////////////////////////////////////??

// Marks as many programs leave them: with a place and a colour, and without a drawing. Every reader makes up a look for them.

const INK = '#dc2626';
const RED = [220 / 255, 38 / 255, 38 / 255];
const YELLOW = '#ffff00';
const WHITE = '#ffffff';
const TWO: ExportOptions = { sheets: { layout: 2, paper: 'A4', frames: false } };
const [WIDTH, HEIGHT] = [595, 842];

type Mark = Record<string, unknown> & { Subtype: string };
type Point = [x: number, y: number];

beforeEach(() => {
  installEngine();
  freshEditor();
});

/** Opens a document with these marks on its pages. A page of it has a black bar, from 100 to 200 across and 610 to 650 up. */
const open = async (pages: readonly Mark[][]): Promise<void> => {
  const doc = await PDFDocument.create();
  for (const marks of pages) {
    const page = doc.addPage([WIDTH, HEIGHT]);
    page.drawRectangle({ x: 100, y: 610, width: 100, height: 40, color: rgb(0, 0, 0) });
    const { context } = doc;
    page.node.set(
      PDFName.of('Annots'),
      context.obj(marks.map(mark => context.register(context.obj({ Type: 'Annot', Rect: [40, 40, 560, 800], ...mark } as never)))),
    );
  }
  await openBytes(await doc.save());
};

const build = (options: ExportOptions = TWO) => buildPdf(exportStateOf(), options);

/** The colour of a place of the first page, which lies on the left half of the sheet. */
const onSheet = async (): Promise<(point: Point) => string> => {
  const { at } = await drawnPage(await build());
  const MM = 72 / 25.4;
  const cell = { w: (HEIGHT - 16 * MM) / 2, h: WIDTH - 12 * MM };
  const scale = Math.min(cell.w / WIDTH, cell.h / HEIGHT);
  const [left, top] = [6 * MM + (cell.w - WIDTH * scale) / 2, 6 * MM + (cell.h - HEIGHT * scale) / 2];
  return ([x, y]) => at(Math.floor(left + x * scale), Math.floor(top + (HEIGHT - y) * scale));
};

/** Corners as nearly every program writes them, across, and as the standard has them, around. */
const across = (x: number, y: number, w: number, h: number) => [x, y + h, x + w, y + h, x, y, x + w, y];
const around = (x: number, y: number, w: number, h: number) => [x, y, x + w, y, x + w, y + h, x, y + h];
/** A line of text that runs up the page. */
const upwards = (x: number, y: number, w: number, h: number) => [x, y, x, y + h, x + w, y, x + w, y + h];
const [BOX, UP] = [
  [60, 600, 300, 60],
  [60, 300, 60, 200],
] as [[number, number, number, number], [number, number, number, number]];

describe('a mark that came without a drawing of itself is on the sheet', () => {
  it.each<[string, Mark, Point[], Point[]]>([
    [
      'a highlight',
      { Subtype: 'Highlight', QuadPoints: across(...BOX), C: RED },
      [
        [70, 630],
        [350, 655],
        [210, 605],
      ],
      [
        [210, 590],
        [370, 630],
      ],
    ],
    [
      'a highlight with its corners around',
      { Subtype: 'Highlight', QuadPoints: around(...BOX), C: RED },
      [
        [70, 630],
        [350, 630],
        [210, 605],
        [210, 655],
      ],
      [[210, 590]],
    ],
    [
      'an underline',
      { Subtype: 'Underline', QuadPoints: across(...BOX), C: RED },
      [
        [70, 604],
        [350, 604],
      ],
      [
        [70, 630],
        [210, 655],
      ],
    ],
    [
      'an underline with its corners around',
      { Subtype: 'Underline', QuadPoints: around(...BOX), C: RED },
      [
        [70, 604],
        [350, 604],
      ],
      [
        [70, 630],
        [210, 655],
      ],
    ],
    [
      'an underline of text that runs up the page',
      { Subtype: 'Underline', QuadPoints: upwards(...UP), C: RED },
      [
        [116, 310],
        [116, 490],
      ],
      [
        [64, 400],
        [90, 400],
        [90, 304],
      ],
    ],
    [
      'a line through text',
      { Subtype: 'StrikeOut', QuadPoints: across(...BOX), C: RED },
      [
        [70, 630],
        [350, 630],
      ],
      [
        [70, 604],
        [210, 655],
      ],
    ],
    [
      'a box',
      { Subtype: 'Square', Rect: [60, 300, 360, 400], C: RED, BS: { W: 8 } },
      [
        [64, 350],
        [356, 350],
        [210, 304],
        [210, 396],
      ],
      [
        [210, 350],
        [52, 350],
      ],
    ],
    [
      'a box that is filled, and has no line',
      { Subtype: 'Square', Rect: [60, 300, 360, 400], C: [], IC: RED },
      [
        [62, 350],
        [210, 350],
      ],
      [[52, 350]],
    ],
    [
      'a circle',
      { Subtype: 'Circle', Rect: [60, 300, 360, 400], C: RED, Border: [0, 0, 8] },
      [
        [64, 350],
        [356, 350],
        [210, 304],
        [210, 396],
      ],
      [
        [210, 350],
        [66, 306],
        [354, 394],
      ],
    ],
    [
      'a line',
      { Subtype: 'Line', L: [100, 200, 300, 400], C: RED, BS: { W: 8 } },
      [
        [110, 210],
        [200, 300],
        [290, 390],
      ],
      [
        [200, 330],
        [320, 420],
      ],
    ],
    [
      'ink',
      {
        Subtype: 'Ink',
        InkList: [
          [100, 100, 200, 200, 300, 100],
          [400, 300],
        ],
        C: RED,
        BS: { W: 12 },
      },
      [
        [150, 150],
        [250, 150],
        [400, 300],
      ],
      [
        [200, 120],
        [350, 200],
      ],
    ],
    [
      'a shape with corners',
      { Subtype: 'Polygon', Vertices: [100, 100, 300, 100, 200, 300], C: RED, BS: { W: 8 } },
      [
        [200, 100],
        [150, 200],
        [250, 200],
      ],
      [[200, 160]],
    ],
    [
      'a line with corners',
      { Subtype: 'PolyLine', Vertices: [100, 100, 300, 100, 200, 300], C: RED, BS: { W: 8 } },
      [
        [200, 100],
        [250, 200],
      ],
      [
        [150, 200],
        [200, 160],
      ],
    ],
  ])('%s', async (_name, mark, inked, blank) => {
    await open([[mark]]);
    const at = await onSheet();
    for (const point of inked) expect(at(point), `at ${point}`).toBe(INK);
    for (const point of blank) expect(at(point), `at ${point}`).toBe(WHITE);
  });

  it('a wavy line under text', async () => {
    await open([[{ Subtype: 'Squiggly', QuadPoints: across(...BOX), C: RED }]]);
    const at = await onSheet();
    const rows = Array.from({ length: 90 }, (_, i) => 70 + i * 3).map(x => [0, 2, 4, 6, 8, 10, 12].find(up => at([x, 600 + up]) !== WHITE));
    // It is under all of the text, and not at one height.
    expect(rows).not.toContain(undefined);
    expect(new Set(rows).size).toBeGreaterThan(2);
    expect(at([70, 630])).toBe(WHITE);
  });

  it('an arrow has its point, at the end that it was given', async () => {
    const line = { Subtype: 'Line', L: [100, 200, 300, 200], C: RED, BS: { W: 6 } };
    const beside = async (LE: string[]) => {
      await open([[{ ...line, LE }]]);
      const at = await onSheet();
      return (
        [
          [120, 212],
          [280, 212],
        ] as Point[]
      ).map(point => at(point) !== WHITE);
    };
    expect(await beside(['None', 'OpenArrow'])).toEqual([false, true]);
    expect(await beside(['ClosedArrow', 'None'])).toEqual([true, false]);
    expect(await beside(['None', 'None'])).toEqual([false, false]);
  });

  it('what is highlighted can still be read, also where the drawing that came with it would cover it', async () => {
    const quads = { Subtype: 'Highlight', QuadPoints: across(...BOX) };
    await open([[quads]]);
    let at = await onSheet();
    expect([at([150, 630]), at([300, 630])]).toEqual(['#000000', YELLOW]);
    await open([[{ ...quads, C: [0.5], CA: 0.5 }]]);
    at = await onSheet();
    expect(at([150, 630])).toBe('#000000');
    expect(at([300, 630])).toMatch(/^#(bf|c0)\1\1$/);

    const doc = await PDFDocument.create();
    const page = doc.addPage([WIDTH, HEIGHT]);
    page.drawRectangle({ x: 100, y: 610, width: 100, height: 40, color: rgb(0, 0, 0) });
    const { context } = doc;
    const opaque = context.register(context.flateStream('1 1 0 rg 60 600 300 60 re f', { Type: 'XObject', Subtype: 'Form', BBox: [60, 600, 360, 660] }));
    const drawn = { Type: 'Annot', Subtype: 'Highlight', Rect: [60, 600, 360, 660], AP: { N: opaque } };
    page.node.set(PDFName.of('Annots'), context.obj([context.obj({ ...drawn, ...quads })]));
    await openBytes(await doc.save());
    at = await onSheet();
    expect([at([150, 630]), at([300, 630])]).toEqual(['#000000', YELLOW]);
    // Where it does not say what is marked, its drawing is all there is.
    page.node.set(PDFName.of('Annots'), context.obj([context.obj(drawn)]));
    await openBytes(await doc.save());
    expect((await onSheet())([300, 630])).toBe(YELLOW);
  });

  it('a mark in the four inks of print', async () => {
    await open([[{ Subtype: 'Square', Rect: [60, 300, 360, 400], C: [], IC: [0, 1, 1, 0] }]]);
    // How a reader mixes them is its own affair. It is a red.
    expect((await onSheet())([210, 350])).toMatch(/^#[d-f].[0-4].[0-4].$/);
  });

  it('a broken line stays broken', async () => {
    const gaps = async (more: object) => {
      await open([[{ Subtype: 'Line', L: [100, 300, 500, 300], C: RED, ...more }]]);
      const at = await onSheet();
      return Array.from({ length: 100 }, (_, i) => at([105 + i * 3.8, 300])).filter(colour => colour === WHITE).length;
    };
    expect(await gaps({ BS: { W: 8, S: 'S', D: [20, 20] } })).toBe(0);
    for (const broken of [{ BS: { W: 8, S: 'D', D: [20, 20] } }, { Border: [0, 0, 8, [20, 20]] }]) {
      expect(await gaps(broken)).toBeGreaterThan(30);
      expect(await gaps(broken)).toBeLessThan(70);
    }
    // Three and three, where it does not say how long they are.
    await open([[{ Subtype: 'Line', L: [100, 300, 500, 300], C: RED, BS: { W: 8, S: 'D' } }]]);
    const at = await onSheet();
    expect(new Set(Array.from({ length: 100 }, (_, i) => at([105 + i * 3.8, 300]))).size).toBeGreaterThan(3);
    // A line of gaps alone would be none.
    expect(await gaps({ BS: { W: 8, S: 'D', D: [0, 0] } })).toBe(0);
  });

  it.each<[string, Mark]>([
    ['ink', { Subtype: 'Ink', InkList: [[100, 300, 500, 300]] }],
    ['a line', { Subtype: 'Line', L: [100, 300, 500, 300], LE: ['None', 'OpenArrow'] }],
    ['a line with corners', { Subtype: 'PolyLine', Vertices: [100, 300, 500, 300, 500, 400] }],
    ['a shape with corners and no fill', { Subtype: 'Polygon', Vertices: [100, 300, 500, 300, 500, 400] }],
  ])('%s that has a width of nothing is drawn thin, as readers do', async (_name, mark) => {
    for (const none of [{ Border: [0, 0, 0] }, { BS: { W: 0 } }]) {
      await open([[{ ...mark, ...none, C: RED }]]);
      const at = await onSheet();
      for (const x of [120, 300, 480])
        expect(
          [-2, -1, 0, 1, 2].some(up => at([x, 300 + up]) !== WHITE),
          `at ${x}`,
        ).toBe(true);
    }
  });

  it('a shape that is filled has no line where it says so', async () => {
    await open([[{ Subtype: 'Polygon', Vertices: [100, 100, 500, 100, 500, 500, 100, 500], C: [0, 0, 1], IC: RED, Border: [0, 0, 0] }]]);
    const at = await onSheet();
    const across = Array.from({ length: 60 }, (_, i) => at([80 + i, 300]));
    expect(across).toContain(INK);
    // Nothing on the way from the white to the red is more blue than it is red.
    expect(across.filter(colour => colour.slice(5) > colour.slice(1, 3))).toEqual([]);
  });

  it('nothing at all counts as no drawing', async () => {
    const { context } = await PDFDocument.create();
    const inks = { Subtype: 'Ink', InkList: [[100, 300, 500, 300]] };
    expect(plainLook(context.obj({ ...inks, C: [] }))).toBeNull();
    expect(plainLook(context.obj(inks))).not.toBeNull();
  });

  it('nothing of one that has no place, no line and no fill, or that is hidden', async () => {
    await open([
      [
        { Subtype: 'Highlight', C: RED },
        { Subtype: 'Underline', C: RED, QuadPoints: [1, 2, 3] },
        { Subtype: 'Ink', C: RED },
        { Subtype: 'Line', C: RED },
        { Subtype: 'Polygon', C: RED },
        { Subtype: 'Square', C: RED, BS: { W: 0 } },
        { Subtype: 'Circle', C: [] },
        { Subtype: 'Highlight', C: [], QuadPoints: across(...BOX) },
        { Subtype: 'Underline', C: [], QuadPoints: across(...BOX) },
        { Subtype: 'Square', C: RED, Rect: [] },
        { Subtype: 'Circle', C: RED, Rect: [10, 10] },
        { Subtype: 'Line', C: RED, L: [300, 300] },
        { Subtype: 'PolyLine', C: RED, Vertices: [300, 300], BS: { W: 50 } },
        { Subtype: 'Ink', C: RED, InkList: [[], []] },
        { Subtype: 'Square', C: RED, F: 2, BS: { W: 100 } },
      ],
    ]);
    const { at, width, height } = await drawnPage(await build());
    for (let y = 1; y < height; y += 4) for (let x = 1; x < width; x += 4) expect(['#000000', WHITE]).toContain(at(x, y));
  });
});

describe('a mark on a layer', () => {
  const [LEFT, RIGHT] = [
    [100, 300, 200, 400],
    [300, 300, 400, 400],
  ];
  /** Two marks, the left one on a layer. */
  const openLayered = async (isOff: boolean, marks: (context: PDFContext, layer: PDFRef) => object[]): Promise<void> => {
    const doc = await PDFDocument.create();
    const page = doc.addPage([WIDTH, HEIGHT]);
    const { context, catalog } = doc;
    const layer = context.register(context.obj({ Type: 'OCG', Name: PDFString.of('Remarks') }));
    catalog.set(PDFName.of('OCProperties'), context.obj({ OCGs: [layer], D: { [isOff ? 'OFF' : 'ON']: [layer], Order: [layer] } }));
    page.node.set(PDFName.of('Annots'), context.obj(marks(context, layer).map(mark => context.register(context.obj({ Type: 'Annot', ...mark } as never)))));
    await openBytes(await doc.save());
  };
  const drawing = (context: PDFContext) =>
    context.register(context.flateStream('0.8627 0.149 0.149 rg 0 0 10 10 re f', { Type: 'XObject', Subtype: 'Form', BBox: [0, 0, 10, 10] }));

  const KINDS: [string, (context: PDFContext, layer: PDFRef) => object[]][] = [
    ['with a look made up for it', (_context, OC) => [LEFT, RIGHT].map((Rect, i) => ({ Subtype: 'Square', Rect, IC: RED, C: [], ...(i === 0 && { OC }) }))],
    [
      'with a look of its own, which another mark has too',
      (context, OC) => {
        const AP = { N: drawing(context) };
        return [LEFT, RIGHT].map((Rect, i) => ({ Subtype: 'Stamp', Rect, AP, ...(i === 0 && { OC }) }));
      },
    ],
    [
      'that is told by a group of layers',
      (context, layer) => {
        const AP = { N: drawing(context) };
        return [LEFT, RIGHT].map((Rect, i) => ({ Subtype: 'Stamp', Rect, AP, ...(i === 0 && { OC: { Type: 'OCMD', OCGs: [layer], P: 'AllOn' } }) }));
      },
    ],
  ];

  it.each(KINDS)('is seen only while the layer is: one %s', async (_name, marks) => {
    for (const isOff of [true, false]) {
      await openLayered(isOff, marks);
      const at = await onSheet();
      expect([at([150, 350]), at([350, 350])], isOff ? 'off' : 'on').toEqual([isOff ? WHITE : INK, INK]);
    }
  });

  it('is on that layer of the new file, so that it can be switched on there', async () => {
    await openLayered(true, KINDS[1][1]);
    const doc = await PDFDocument.load(await build());
    const layers = doc.catalog.lookup(PDFName.of('OCProperties'), PDFDict).lookup(PDFName.of('OCGs'), PDFArray);
    const named = doc.getPage(0).node.Resources()!.lookup(PDFName.of('Properties'), PDFDict);
    expect(named.values()).toEqual(layers.asArray());
  });

  it('is on the sheet as any other when what it names is no layer', async () => {
    await openLayered(true, context => [{ Subtype: 'Stamp', Rect: LEFT, AP: { N: drawing(context) }, OC: PDFName.of('Remarks') }]);
    expect((await onSheet())([150, 350])).toBe(INK);
  });
});

describe('a mark that cannot be drawn', () => {
  const typed = { Subtype: 'FreeText', DA: PDFString.of('/Helv 12 Tf 0 g'), Contents: PDFString.of('Typed over the page') };
  const stamp = { Subtype: 'Stamp', Name: 'Approved' };
  const told = async (options: ExportOptions): Promise<unknown[][]> => {
    const tell = vi.fn();
    await build({ ...options, tell });
    return tell.mock.calls;
  };

  it('is said to be missing, with its pages as they are counted in the document', async () => {
    await open([[], [typed], [stamp], [{ Subtype: 'Square' }]]);
    expect(await told(TWO)).toEqual([
      [
        'Some marks on pages 2 and 3 are missing from the sheets, because the file does not say what they look like. Choose one page per sheet to keep them.',
        true,
      ],
    ]);
    const [, , third] = openDocument.get().pages;
    expect(await told({ ...TWO, pageIds: [third.id] })).toEqual([[expect.stringMatching(/^Some marks on page 3 are missing/), true]]);
  });

  it('is not spoken of where it is kept, not seen, or gone with its page', async () => {
    await open([[typed, { ...stamp, F: 2 }]]);
    expect(await told({})).toEqual([]);
    const [page] = openDocument.get().pages;
    openDocument.set({ elements: [redactRect(page.id, { x: 10, y: 10, w: 50, h: 50 })] });
    expect(await told(TWO)).toEqual([]);
    await open([[{ ...stamp, F: 2 }, { Subtype: 'Text' }, { Subtype: 'Link' }, { Subtype: 'FileAttachment' }, { Subtype: 'Highlight' }]]);
    expect(await told(TWO)).toEqual([]);
  });

  it('does not keep the rest of its page off the sheet, however broken it is', async () => {
    await open([
      [
        { Subtype: 'Stamp', F: PDFName.of('Four') },
        { Subtype: 'Square', Rect: [60, 300, 360, 400], C: RED, BS: { W: 8 } },
      ],
    ]);
    expect(await told(TWO)).toEqual([[expect.stringMatching(/^Some marks on page 1 are missing/), true]]);
    expect((await onSheet())([64, 350])).toBe(INK);
  });
});
