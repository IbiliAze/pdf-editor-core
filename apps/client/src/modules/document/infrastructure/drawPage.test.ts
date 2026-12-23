////////////////////////////////////////////////////////////////////////////////??PACKAGES
import { PDFDocument, PDFName } from 'pdf-lib';
////////////////////////////////////////////////////////////////////////////////////??TEST
import { canvasOf, installEngine } from '../../../test/engine';
//////////////////////////////////////////////////////////////////////////////////??DOMAIN
import { annotationNames, rgbToHex, type FieldLooks } from '../domain';
////////////////////////////////////////////////////////////////////////////////////?INFRA
import { drawPage } from './drawPage';
import { pdfjsLib } from './pdfjs';
////////////////////////////////////////////////////////////////////////////////////////??

beforeEach(installEngine);

/** Two marks side by side: one is an object of the file, and the other is written into the list of the page. */
const marked = async () => {
  const doc = await PDFDocument.create();
  const page = doc.addPage([200, 100]);
  const mark = (x: number, C: number[]) => doc.context.obj({ Type: 'Annot', Subtype: 'Square', Rect: [x, 20, x + 60, 80], C, IC: C, F: 4 } as never);
  const known = doc.context.register(mark(20, [1, 0, 0]));
  page.node.set(PDFName.of('Annots'), doc.context.obj([known, mark(120, [0, 0, 1])]));
  return { bytes: await doc.save(), known: `${known.objectNumber}R` };
};

const seen = async (bytes: Uint8Array, looks: FieldLooks): Promise<string[]> => {
  const pdfjs = await pdfjsLib.getDocument({ data: bytes.slice() }).promise;
  const pdfPage = await pdfjs.getPage(1);
  const viewport = pdfPage.getViewport({ scale: 1 });
  const ctx = canvasOf(200, 100).getContext('2d') as unknown as CanvasRenderingContext2D;
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, 200, 100);
  await drawPage(pdfjs, pdfPage, { canvasContext: ctx, viewport }, looks);
  await pdfjs.destroy();
  return [50, 150].map(x => {
    const [r, g, b] = ctx.getImageData(x, 50, 1, 1).data;
    return rgbToHex({ r, g, b });
  });
};

describe('the marks of comments that were taken out', () => {
  it('are not drawn, whether each is an object of its own or not', async () => {
    const { bytes, known } = await marked();
    const nothing = { hidden: [], answers: {} };
    const [direct] = annotationNames([{ ref: null, subtype: 'Square', words: '' }]);
    expect(await seen(bytes, nothing)).toEqual(['#ff0000', '#0000ff']);
    expect(await seen(bytes, { ...nothing, marks: [known] })).toEqual(['#ffffff', '#0000ff']);
    expect(await seen(bytes, { ...nothing, marks: [direct] })).toEqual(['#ff0000', '#ffffff']);
    expect(await seen(bytes, { ...nothing, marks: [known, direct, 'gone'] })).toEqual(['#ffffff', '#ffffff']);
  });
});
