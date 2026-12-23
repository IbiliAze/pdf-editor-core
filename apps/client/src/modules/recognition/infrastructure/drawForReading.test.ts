////////////////////////////////////////////////////////////////////////////////??PACKAGES
import { PDFDocument, PDFName, PDFString, rgb } from 'pdf-lib';
////////////////////////////////////////////////////////////////////////////////////??TEST
import { canvasOf, installEngine, written } from '../../../test/engine';
import { inkOn, scanned, type Sheet } from '../../../test/scans';
////////////////////////////////////////////////////////////////////////////////??CONTEXTS
import { pdfjsLib } from '../../document';
//////////////////////////////////////////////////////////////////////////////////??DOMAIN
import type { Drawn } from '../domain/drawn';
////////////////////////////////////////////////////////////////////////////////////?INFRA
import { drawForReading, type HowToDraw } from './drawForReading';
////////////////////////////////////////////////////////////////////////////////////////??

const SHEET: Sheet = {
  lines: [
    ['heron', 40, 60, 20],
    ['boats', 300, 250, 20],
  ],
};

beforeEach(installEngine);

const draw = async (bytes: Uint8Array, how: Partial<HowToDraw> = {}): Promise<Drawn> => {
  const doc = await pdfjsLib.getDocument({ data: bytes.slice() }).promise;
  try {
    return await drawForReading(doc, await doc.getPage(1), { turn: 0, lean: 0, dpi: 144, signal: new AbortController().signal, ...how });
  } finally {
    await doc.destroy();
  }
};
/** The dark part of a picture, brought back to the page's own points. */
const inkOf = ({ picture: { width, height, grey }, scale, left, top }: Drawn, from = 0, to = 1) => {
  const found = { left: Infinity, right: -Infinity, top: Infinity, bottom: -Infinity };
  for (let y = Math.floor(from * height); y < to * height; y += 1)
    for (let x = 0; x < width; x += 1)
      if (grey[y * width + x] < 128) {
        found.left = Math.min(found.left, x);
        found.right = Math.max(found.right, x + 1);
        found.top = Math.min(found.top, y);
        found.bottom = Math.max(found.bottom, y + 1);
      }
  return { left: found.left * scale + left, right: found.right * scale + left, top: found.top * scale + top, bottom: found.bottom * scale + top };
};

describe('a page that is drawn to be read', () => {
  it('has its words where they are on the page', async () => {
    const drawn = await draw(await scanned([SHEET]));
    expect([drawn.picture.width, drawn.picture.height, drawn.scale]).toEqual([800, 600, 0.5]);
    const [[heron]] = inkOn(SHEET);
    const ink = inkOf(drawn, 0, 0.5);
    for (const side of ['left', 'right', 'top', 'bottom'] as const) expect(Math.abs(ink[side] - heron[side])).toBeLessThan(1);
  });

  it('has its lines level when they leaned, and still knows where they are', async () => {
    const drawn = await draw(await scanned([{ ...SHEET, lean: 5 }]), { lean: 5 });
    const { top, bottom, left, right } = inkOf(drawn, 0, 0.5);
    const [[heron]] = inkOn(SHEET);
    expect(Math.abs(bottom - top - (heron.bottom - heron.top))).toBeLessThan(1.2);
    expect(Math.abs(right - left - (heron.right - heron.left))).toBeLessThan(1.2);
    // The box around the whole of the page, which leans the other way now.
    expect(drawn.picture.width).toBeGreaterThan(800);
    expect(drawn.left).toBeCloseTo(0, 5);
    expect(drawn.top).toBeCloseTo(-400 * Math.sin((5 * Math.PI) / 180), 5);
  });

  it('is drawn as it is turned, and at the size it says it is', async () => {
    const turned = await draw(await scanned([{ ...SHEET, rotate: 90 }]), { turn: 90 });
    expect([turned.picture.width, turned.picture.height, turned.turn, turned.width, turned.height]).toEqual([600, 800, 90, 300, 400]);
    const doubled = await draw(await scanned([{ ...SHEET, unit: 2 }]));
    expect([doubled.width, doubled.picture.width]).toEqual([400, 800]);
    const cropped = inkOf(await draw(await scanned([{ ...SHEET, crop: 37 }])), 0, 0.5);
    expect(Math.abs(cropped.left - inkOn(SHEET)[0][0].left)).toBeLessThan(1);
  });

  it('is no larger than a phone has room for', async () => {
    const { picture, scale } = await draw(await (await written([{ size: [3000, 2000], lines: [] }])).save(), { dpi: 250 });
    expect(picture.width * picture.height).toBeLessThan(12_100_000);
    expect(picture.width * scale).toBeCloseTo(3000, 0);
  });

  it('is what came with the file: no notes, and no layer that is not on the screen', async () => {
    const doc = await PDFDocument.create();
    const page = doc.addPage([400, 300]);
    page.drawRectangle({ x: 40, y: 240, width: 60, height: 20, color: rgb(0, 0, 0) });
    // A layer that is only for paper.
    const layer = doc.context.register(
      doc.context.obj({ Type: 'OCG', Name: PDFString.of('Draft'), Usage: { View: { ViewState: 'OFF' }, Print: { PrintState: 'ON' } } }),
    );
    doc.catalog.set(
      PDFName.of('OCProperties'),
      doc.context.obj({ OCGs: [layer], D: { OFF: [], AS: ['View', 'Print'].map(Event => ({ Event, OCGs: [layer], Category: [Event] })) } }),
    );
    page.node.Resources()!.set(PDFName.of('Properties'), doc.context.obj({ Draft: layer }));
    const drawnOnLayer = doc.context.stream('/OC /Draft BDC 0 g 40 40 60 20 re f EMC');
    page.node.addContentStream(doc.context.register(drawnOnLayer));
    page.node.set(
      PDFName.of('Annots'),
      doc.context.obj([doc.context.register(doc.context.obj({ Type: 'Annot', Subtype: 'Square', Rect: [200, 140, 260, 160], C: [0, 0, 0], IC: [0, 0, 0] }))]),
    );
    const { left, right, top, bottom } = inkOf(await draw(await doc.save()));
    expect([left, right, top, bottom].map(Math.round)).toEqual([40, 100, 40, 60]);
  });

  it('is given up when it is stopped, and leaves no canvas behind', async () => {
    const made: ReturnType<typeof canvasOf>[] = [];
    vi.stubGlobal('document', {
      createElement: () => {
        const canvas = canvasOf(1, 1);
        made.push(canvas);
        return canvas;
      },
    });
    const bytes = await scanned([SHEET]);
    made.length = 0;
    await draw(bytes);
    // One of 800 by 600, made as small as this kind of canvas can be.
    expect(made).toHaveLength(1);
    expect(made[0].width * made[0].height).toBeLessThan(60_000);
    const stopped = new AbortController();
    const drawing = draw(bytes, { signal: stopped.signal });
    stopped.abort('stopped');
    await expect(drawing).rejects.toBeDefined();
  });

  it('says so when the browser gives it nothing to draw on', async () => {
    const bytes = await scanned([SHEET]);
    vi.stubGlobal('document', { createElement: () => ({ getContext: () => null }) });
    await expect(draw(bytes)).rejects.toThrow('no room to draw');
  });
});
