////////////////////////////////////////////////////////////////////////////////??PACKAGES
import { PDFName, PDFString, type PDFArray, type PDFDict, type PDFDocument, type PDFPage, type PDFRef } from 'pdf-lib';
import { beforeEach, describe, expect, it, vi } from 'vitest';
////////////////////////////////////////////////////////////////////////////////////??TEST
import { pdf } from '../../../test/comparedFiles';
import { canvasOf, installEngine } from '../../../test/engine';
////////////////////////////////////////////////////////////////////////////////??CONTEXTS
import { pdfjsLib } from '../../document';
////////////////////////////////////////////////////////////////////////////////////?INFRA
import { readLetters } from './readLetters';
////////////////////////////////////////////////////////////////////////////////////////??

type Draw = (page: PDFPage, doc: PDFDocument) => void | Promise<void>;
type Kept = 'ExtGState' | 'XObject' | 'Pattern' | 'Shading' | 'Properties' | 'ColorSpace';

/** Something that the page draws with, by its name. */
const keep = (page: PDFPage, kind: Kept, name: string, thing: Parameters<PDFDict['set']>[1]): void => {
  const { Resources } = page.node.normalizedEntries();
  const own = (Resources.lookup(PDFName.of(kind)) as PDFDict | undefined) ?? page.doc.context.obj({});
  own.set(PDFName.of(name), thing);
  Resources.set(PDFName.of(kind), own);
};
/** Writes what the page does next, as a file says it. */
const then = (page: PDFPage, steps: string): void => page.node.addContentStream(page.doc.context.register(page.doc.context.flateStream(steps)));

/** The letters that are seen of a page that says “Seen” at (40, 200) and “Other” at (40, 100), and then does this. */
const read = async (
  draw: Draw = () => undefined,
  lines: [string, number, number][] = [
    ['Seen', 40, 200],
    ['Other', 40, 100],
  ],
): Promise<string> => {
  const data = await pdf([lines], (page, _index, doc) => draw(page, doc));
  const doc = await pdfjsLib.getDocument({ data }).promise;
  const letters = await readLetters(doc, await doc.getPage(1));
  await doc.destroy();
  return letters.map(({ text }) => text).join('');
};
/** The same page, with this said before its words, in a state that ends with them. */
const inside =
  (steps: string, more: Draw = () => undefined): Draw =>
  async (page, doc) => {
    await more(page, doc);
    const contents = page.node.normalizedEntries().Contents as PDFArray;
    contents.insert(0, doc.context.register(doc.context.flateStream(`q ${steps}\n`)));
    then(page, 'Q');
  };
const fontsOf = (page: PDFPage): PDFDict => {
  const Font = page.node.normalizedEntries().Resources.lookup(PDFName.of('Font')) as PDFDict;
  return page.doc.context.obj({ Own: Font.values()[0] });
};
/** A note over “Seen” that does this from its own corner, on this layer. */
const note = (page: PDFPage, steps: string, layer?: PDFRef): void => {
  const { context } = page.doc;
  const look = context.stream(steps, { Type: 'XObject', Subtype: 'Form', BBox: [0, 0, 100, 30], Resources: { Font: fontsOf(page) } });
  const own = context.obj({
    Type: 'Annot',
    Subtype: 'Square',
    Rect: [30, 190, 130, 220],
    F: 4,
    AP: { N: context.register(look) },
    ...(layer && { OC: layer }),
  });
  const before = (page.node.lookup(PDFName.of('Annots')) as PDFArray | undefined)?.asArray() ?? [];
  page.node.set(PDFName.of('Annots'), context.obj([...before, context.register(own)]));
};
const layerOf = (page: PDFPage, isOn: boolean): PDFRef => {
  const { context, catalog } = page.doc;
  const group = context.register(context.obj({ Type: 'OCG', Name: PDFString.of('Notes') }));
  catalog.set(PDFName.of('OCProperties'), context.obj({ OCGs: [group], D: { [isOn ? 'ON' : 'OFF']: [group] } }));
  return group;
};
let forms = 0;
/** Draws a form that does this. */
const drawForm = (page: PDFPage, steps: string, entries: object, resources: object = {}): void => {
  forms += 1;
  const form = page.doc.context.stream(steps, { Type: 'XObject', Subtype: 'Form', Resources: { Font: fontsOf(page), ...resources }, ...entries } as never);
  keep(page, 'XObject', `Form${forms}`, page.doc.context.register(form));
  then(page, `/Form${forms} Do`);
};
/** Around “Seen”, and not around “Other”. */
const BOX = '30 190 100 30 re';
const png = (alpha: number): Uint8Array => {
  const canvas = canvasOf(20, 20);
  const context = canvas.getContext('2d') as unknown as CanvasRenderingContext2D;
  context.fillStyle = `rgba(200, 200, 200, ${alpha})`;
  context.fillRect(0, 0, 20, 20);
  return Uint8Array.from(canvas.toBuffer('image/png'));
};

beforeEach(() => installEngine());

describe('the letters that somebody sees', () => {
  it('are all of a page on which nothing hides them', async () => {
    expect(await read()).toBe('SeenOther');
    // A line under them, a frame around them, and a box that is too low to cover them.
    expect(await read(page => then(page, `${BOX} S 30 190 100 30 re s 30 198 100 2 re f 30 203 100 0.5 re f`))).toBe('SeenOther');
  });

  it('are not those that something is painted over, in any of the ways to paint', async () => {
    for (const paint of ['f', 'f*', 'B', 'b', 'B*', 'b*', 'h f']) expect(await read(page => then(page, `1 g ${BOX} ${paint}`))).toBe('Other');
    // What was painted before them lies under them.
    expect(await read(inside(`1 g ${BOX} f`))).toBe('SeenOther');
    // A frame is not over what it goes around.
    expect(await read(page => then(page, `1 g ${BOX} 35 195 90 20 re f*`))).toBe('SeenOther');
  });

  it('are found also on a plan that draws two hundred thousand parts in one path', async () => {
    const parts = Array.from({ length: 200_000 }, (_, i) => `${200 + (i % 100)} ${i % 90} 1 1 re`).join(' ');
    expect(await read(page => then(page, `1 g ${parts} ${BOX} f`))).toBe('Other');
  }, 30_000);

  it('are seen through what is thin, pale or patterned', async () => {
    const state =
      (entries: Record<string, unknown>): Draw =>
      (page, doc) => {
        keep(page, 'ExtGState', 'Own', doc.context.obj(entries as never));
        then(page, `/Own gs 1 1 0 rg ${BOX} f`);
      };
    expect(await read(state({ ca: 0.4 }))).toBe('SeenOther');
    expect(await read(state({ BM: 'Multiply' }))).toBe('SeenOther');
    expect(await read(state({ ca: 1, BM: 'Normal' }))).toBe('Other');
    const striped: Draw = (page, doc) => {
      const pattern = doc.context.stream('0 0 1 1 re f', {
        Type: 'Pattern',
        PatternType: 1,
        PaintType: 1,
        TilingType: 1,
        BBox: [0, 0, 4, 4],
        XStep: 4,
        YStep: 4,
        Resources: {},
      });
      keep(page, 'Pattern', 'Own', doc.context.register(pattern));
      then(page, `/Pattern cs /Own scn ${BOX} f`);
    };
    expect(await read(striped)).toBe('SeenOther');
    expect(await read(async (page, doc) => (await striped(page, doc), then(page, `1 g ${BOX} f`)))).toBe('Other');
  });

  it('are not those that are drawn with nothing', async () => {
    expect(await read(inside('3 Tr'))).toBe('');
    expect(await read(inside('/Own gs', (page, doc) => keep(page, 'ExtGState', 'Own', doc.context.obj({ ca: 0 }))))).toBe('');
  });

  it('are not those that are cut away', async () => {
    expect(await read(inside(`${BOX} W n`))).toBe('Seen');
    expect(await read(inside(`${BOX} 35 195 90 20 re W* n`))).toBe('');
    // A cover that is cut away as well covers nothing.
    expect(await read(page => then(page, `q 200 190 50 30 re W n 1 g ${BOX} f Q`))).toBe('SeenOther');
    // And neither are those off the edge of the page.
    expect(
      await read(undefined, [
        ['Seen', 40, 200],
        ['Off', 40, 400],
        ['Out', -60, 100],
      ]),
    ).toBe('Seen');
  });

  it('are not those under a picture, unless it is clear', async () => {
    const picture =
      (alpha: number): Draw =>
      async (page, doc) =>
        page.drawImage(await doc.embedPng(png(alpha)), { x: 30, y: 190, width: 100, height: 30 });
    expect(await read(picture(1))).toBe('Other');
    expect(await read(picture(0.5))).toBe('SeenOther');
    // One that cannot be looked at may be clear, and then the words are told and not left out.
    const { document } = globalThis;
    vi.stubGlobal('document', { createElement: () => ({ getContext: () => null }) });
    const said = await read(picture(0.5));
    vi.stubGlobal('document', document);
    expect(said).toBe('SeenOther');
  });

  it('are none under a shading that fills the page', async () => {
    expect(
      await read((page, doc) => {
        const shading = {
          ShadingType: 2,
          ColorSpace: 'DeviceGray',
          Coords: [0, 0, 100, 0],
          Function: { FunctionType: 2, Domain: [0, 1], C0: [1], C1: [0.9], N: 1 },
          Extend: [true, true],
        };
        keep(page, 'Shading', 'Own', doc.context.obj(shading as never));
        then(page, 'q /Own sh Q');
      }),
    ).toBe('');
  });

  it('are not those of a layer that is switched off', async () => {
    const layer = (isOn: boolean) =>
      inside('/OC /Own BDC', page => {
        keep(page, 'Properties', 'Own', layerOf(page, isOn));
        then(page, 'EMC');
      });
    expect(await read(layer(true))).toBe('SeenOther');
    expect(await read(layer(false))).toBe('');
    // Another mark around them says nothing of whether they are seen.
    expect(await read(inside('/Span BMC', page => then(page, 'EMC')))).toBe('SeenOther');
  });

  it('are not those of a mask, which only says where something else is seen', async () => {
    const masked: Draw = (page, doc) => {
      const { Resources } = page.node.normalizedEntries();
      const Font = Resources.lookup(PDFName.of('Font')) as PDFDict;
      const [[font]] = Font.entries();
      const form = doc.context.stream(`BT ${font} 12 Tf 40 150 Td <0001> Tj ET 1 g 0 0 400 300 re f`, {
        Type: 'XObject',
        Subtype: 'Form',
        BBox: [0, 0, 400, 300],
        Group: { S: 'Transparency', CS: 'DeviceGray' },
        Resources: { Font },
      });
      keep(page, 'ExtGState', 'Own', doc.context.obj({ SMask: { S: 'Luminosity', G: doc.context.register(form) } } as never));
      // What is painted through a mask does not cover, for all that can be known of it.
      then(page, `q /Own gs 1 g ${BOX} f Q`);
    };
    expect(await read(masked)).toBe('SeenOther');
  });

  it('are those of a note as well, which lies over the page and no further than its frame', async () => {
    for (const box of ['0 0 100 30 re', '-30 -190 400 300 re']) expect(await read(page => note(page, `1 g ${box} f`))).toBe('Other');
  });

  it('are none of a note on a layer that is switched off, and it lies over nothing', async () => {
    const said = 'BT /Own 12 Tf 60 10 Td <0001> Tj ET';
    const shown = await read(page => note(page, said, layerOf(page, true)));
    expect(shown).toHaveLength('SeenOther'.length + 1);
    expect(await read(page => note(page, said, layerOf(page, false)))).toBe('SeenOther');
    expect(await read(page => note(page, '1 g 0 0 100 30 re f', layerOf(page, false)))).toBe('SeenOther');
    // The next note is on no layer.
    expect(
      await read(page => {
        note(page, '1 g 0 0 100 30 re f', layerOf(page, false));
        note(page, '1 g 0 0 100 30 re f');
      }),
    ).toBe('Other');
  });

  it('are of a form no more than what is in its frame, which also cuts off what it paints', async () => {
    const shading = {
      ShadingType: 2,
      ColorSpace: 'DeviceGray',
      Coords: [0, 0, 100, 0],
      Function: { FunctionType: 2, Domain: [0, 1], C0: [1], C1: [0.9], N: 1 },
      Extend: [true, true],
    };
    for (const group of [{}, { Group: { S: 'Transparency', CS: 'DeviceRGB' } }]) {
      const form =
        (steps: string): Draw =>
        page =>
          drawForm(page, steps, { ...group, BBox: [0, 0, 100, 30], Matrix: [1, 0, 0, 1, 30, 190] }, { Shading: { Own: shading } });
      expect(await read(form('/Own sh'))).toBe('Other');
      expect(await read(form('1 g -30 -190 400 300 re f'))).toBe('Other');
      // Letters that stand outside of it are not drawn.
      expect(await read(form('BT /Own 12 Tf 10 5 Td <0001> Tj 0 60 Td <0002> Tj ET'))).toHaveLength('SeenOther'.length + 1);
    }
  });

  it('are under what is painted after a mixture or a mask was taken back, and not under what is mixed as a whole', async () => {
    const states: Draw = (page, doc) => {
      const mask = doc.context.register(
        doc.context.stream('1 g 0 0 400 300 re f', {
          Type: 'XObject',
          Subtype: 'Form',
          BBox: [0, 0, 400, 300],
          Group: { S: 'Transparency', CS: 'DeviceGray' },
        }),
      );
      const own = {
        Mixed: { BM: 'Multiply' },
        Plain: { BM: 'Normal' },
        Masked: { SMask: { S: 'Luminosity', G: mask } },
        Unmasked: { SMask: 'None' },
        Pale: { ca: 0.4 },
        Full: { ca: 1 },
      };
      for (const [name, entries] of Object.entries(own)) keep(page, 'ExtGState', name, doc.context.obj(entries as never));
    };
    const after = (steps: string) => read(async (page, doc) => (await states(page, doc), then(page, `q ${steps} Q`)));
    const box = `1 g ${BOX} f`;
    expect(await after(`/Mixed gs /Plain gs ${box}`)).toBe('Other');
    expect(await after(`/Masked gs /Unmasked gs ${box}`)).toBe('Other');
    expect(await after(`/Mixed gs /Masked gs /Unmasked gs ${box}`)).toBe('SeenOther');
    // What is said inside a group is said of the group alone.
    for (const outside of ['/Mixed gs', '/Pale gs'])
      expect(
        await read(async (page, doc) => {
          await states(page, doc);
          then(page, `q ${outside}`);
          drawForm(
            page,
            `/Plain gs /Full gs ${box}`,
            { Group: { S: 'Transparency', CS: 'DeviceRGB' }, BBox: [0, 0, 400, 300] },
            { ExtGState: { Plain: { BM: 'Normal' }, Full: { ca: 1 } } },
          );
          then(page, 'Q');
        }),
      ).toBe('SeenOther');
  });

  it('stand upright also where the size of the type is below zero', async () => {
    const data = await pdf([[['Seen', 40, 200]]], page => {
      const font = [...(page.node.normalizedEntries().Resources.lookup(PDFName.of('Font')) as PDFDict).keys()][0];
      then(page, `BT ${font} -12 Tf -1 0 0 -1 40 100 Tm <0001> Tj ET`);
    });
    const doc = await pdfjsLib.getDocument({ data }).promise;
    const letters = await readLetters(doc, await doc.getPage(1));
    await doc.destroy();
    expect(letters.map(({ angle }) => angle)).toEqual([0, 0, 0, 0, 0]);
    const last = letters[4];
    expect(last.to.x).toBeGreaterThan(last.from.x);
  });
});
