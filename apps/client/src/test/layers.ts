////////////////////////////////////////////////////////////////////////////////??PACKAGES
import { PDFDocument, PDFHexString, PDFName, PDFString, StandardFonts, type PDFContext, type PDFObject, type PDFRef } from 'pdf-lib';
////////////////////////////////////////////////////////////////////////////////////??TEST
import { drawnPage } from './engine';
////////////////////////////////////////////////////////////////////////////////////////??

/** What stands on each page, and whether somebody sees it: a box of each, one beside the other. */
const BOXES = {
  'in the page, off': false,
  'in the page, on': true,
  'both have to be on': false,
  'a form, off': false,
  'a stamp, off': false,
  'a stamp with the same look, on': true,
  'not while the first is on': true,
  'off for the screen': false,
  'a highlight, off': false,
  'a field, off': false,
  'on no layer': true,
};
type Box = keyof typeof BOXES;
const NAMES = Object.keys(BOXES) as Box[];
export const SEEN = NAMES.filter(name => BOXES[name]);

const [SIZE, STEP, FOOT] = [20, 30, 100];
const placeOf = (box: Box): [x: number, y: number] => [20 + NAMES.indexOf(box) * STEP, FOOT];

export type Layers = Record<'off' | 'on' | 'notOnScreen' | 'unused', PDFRef>;

export interface Layered {
  /** What is on a page besides its boxes, on the layer that is off. */
  words?: string;
  pages?: number;
  /** The names of the four layers. */
  names?: [off: string, on: string, notOnScreen: string, unused: string];
  /** Everything is off but what is said to be on. */
  isOffAtFirst?: boolean;
  change?: (doc: PDFDocument, layers: Layers) => void;
}

/** A document with layers, made as drawing programs make them: with words about themselves, and with every way to name one. */
export const layered = async ({
  words = 'HIDDENWORD',
  pages = 2,
  names = ['Internal remarks', 'Dimensions', 'For print', 'Old drafts'],
  isOffAtFirst,
  change,
}: Layered = {}): Promise<Uint8Array> => {
  const doc = await PDFDocument.create();
  const font = await doc.embedFont(StandardFonts.Helvetica);
  const { context, catalog } = doc;
  const text = PDFString.of;
  const [off, on, notOnScreen, unused] = names.map((name, i) =>
    context.register(
      context.obj({
        Type: 'OCG',
        Name: i % 2 ? PDFHexString.fromText(name) : text(name),
        Intent: ['View', 'WORDSOFINTENT'],
        Usage: {
          CreatorInfo: { Creator: text('WORDSOFUSAGE'), Subtype: 'Artwork' },
          ...(i === 2 && { View: { ViewState: 'OFF' }, Print: { PrintState: 'ON' } }),
        },
      }),
    ),
  );
  catalog.set(
    PDFName.of('OCProperties'),
    context.obj({
      OCGs: [off, on, notOnScreen, unused],
      D: {
        Name: text('WORDSOFCONFIG'),
        Creator: text('WORDSOFCREATOR'),
        ...(isOffAtFirst ? { BaseState: 'OFF', ON: [on, notOnScreen] } : { OFF: [off, unused] }),
        Order: [[text('WORDSOFORDER'), off, [on, unused]], notOnScreen],
        RBGroups: [
          [off, on, unused],
          [notOnScreen, unused],
        ],
        Locked: [on, unused],
        AS: [{ Event: 'Print', Category: ['Print'], OCGs: [notOnScreen, unused] }],
      },
      Configs: [{ Name: text('WORDSOFANOTHER'), OFF: [on] }],
    }),
  );
  const look = context.register(context.flateStream('0.2 0.4 0.8 rg 0 0 10 10 re f', { Type: 'XObject', Subtype: 'Form', BBox: [0, 0, 10, 10] }));
  const form = context.register(context.flateStream('0.2 0.4 0.8 rg 0 0 1 1 re f', { Type: 'XObject', Subtype: 'Form', BBox: [0, 0, 1, 1], OC: off }));
  const box = (name: Box): string => `0.2 0.4 0.8 rg ${placeOf(name).join(' ')} ${SIZE} ${SIZE} re f`;
  for (let n = 1; n <= pages; n += 1) {
    const page = doc.addPage([400, 300]);
    page.drawText(`Page ${n}`, { x: 20, y: 250, size: 14, font });
    const resources = page.node.Resources()!;
    resources.set(
      PDFName.of('Properties'),
      context.obj({
        Off: off,
        On: on,
        Both: { Type: 'OCMD', OCGs: [off, on], P: 'AllOn' },
        Not: { Type: 'OCMD', VE: ['Not', off] },
        Screen: notOnScreen,
        Unused: unused,
      }),
    );
    resources.set(PDFName.of('XObject'), context.obj({ Form: form }));
    const [fontName] = page.node.normalizedEntries().Font.keys();
    const [x, y] = placeOf('a form, off');
    page.node.addContentStream(
      context.register(
        context.flateStream(
          [
            `/OC /Off BDC ${box('in the page, off')} BT ${fontName} 12 Tf 20 200 Td (${words}) Tj ET EMC`,
            `/OC /On BDC ${box('in the page, on')} EMC`,
            `/OC /Both BDC ${box('both have to be on')} EMC`,
            `/OC /Not BDC ${box('not while the first is on')} EMC`,
            `/OC /Screen BDC ${box('off for the screen')} EMC`,
            `q ${SIZE} 0 0 ${SIZE} ${x} ${y} cm /Form Do Q`,
            box('on no layer'),
          ].join('\n'),
        ),
      ),
    );
    const rect = (name: Box) => [...placeOf(name), placeOf(name)[0] + SIZE, placeOf(name)[1] + SIZE];
    const mark = (name: Box, more: object): PDFRef => context.register(context.obj({ Type: 'Annot', F: 4, Rect: rect(name), ...more } as never));
    const [left, foot, right, top] = rect('a highlight, off');
    const field = mark('a field, off', { Subtype: 'Widget', FT: 'Tx', T: text(`field ${n}`), AP: { N: look }, OC: off });
    page.node.set(
      PDFName.of('Annots'),
      context.obj([
        mark('a stamp, off', { Subtype: 'Stamp', AP: { N: look }, OC: off }),
        mark('a stamp with the same look, on', { Subtype: 'Stamp', AP: { N: look }, OC: on }),
        mark('a highlight, off', {
          Subtype: 'Highlight',
          C: [1, 0, 0],
          QuadPoints: [left, top, right, top, left, foot, right, foot],
          OC: { Type: 'OCMD', OCGs: off },
        }),
        field,
      ]),
    );
    doc.getForm().acroForm.addField(field);
  }
  change?.(doc, { off, on, notOnScreen, unused });
  return doc.save({ updateFieldAppearances: false });
};

/** Which of the boxes are seen in a picture. `colour` tells that of a place of the page, counted from the bottom left. */
export const boxesIn = (colour: (x: number, y: number) => string): Box[] =>
  NAMES.filter(name => {
    const [x, y] = placeOf(name);
    return colour(x + SIZE / 2, y + SIZE / 2) !== '#ffffff';
  });

/** Those on a page of a file. */
export const boxesOn = async (bytes: Uint8Array, page = 1): Promise<Box[]> => {
  const { at, height } = await drawnPage(bytes, page);
  return boxesIn((x, y) => at(x, height - y));
};

/** The layers that a file says it has, by their names, and which of them are off. */
export const layersIn = async (bytes: Uint8Array): Promise<{ names: string[]; off: string[]; config: Record<string, unknown> } | null> => {
  const { catalog, context } = await PDFDocument.load(bytes, { updateMetadata: false });
  const found = catalog.lookup(PDFName.of('OCProperties'));
  if (!found) return null;
  const nameOf = (ref: PDFObject): string => {
    const name = (context.lookup(ref) as ReturnType<PDFContext['obj']> as never as { lookup: (key: PDFName) => PDFString }).lookup(PDFName.of('Name'));
    return name.decodeText();
  };
  const plain = (object: PDFObject | undefined): unknown => {
    const value = context.lookup(object) as
      { asArray?: () => PDFObject[]; entries?: () => [PDFName, PDFObject][]; decodeText?: () => string; get?: (key: PDFName) => unknown } | undefined;
    if (value?.asArray) return value.asArray().map(plain);
    if (value?.entries)
      return value.get?.(PDFName.of('Type')) === PDFName.of('OCG')
        ? nameOf(object!)
        : Object.fromEntries(value.entries().map(([key, inner]) => [key.decodeText(), plain(inner)]));
    return value?.decodeText?.() ?? String(value);
  };
  const { OCGs, D } = plain(found as PDFObject) as { OCGs: string[]; D: Record<string, unknown> };
  return { names: OCGs, off: (D.OFF as string[] | undefined) ?? [], config: D };
};
