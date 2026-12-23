////////////////////////////////////////////////////////////////////////////////??PACKAGES
import { degrees, PDFDocument, PDFName, type PDFRef } from 'pdf-lib';
////////////////////////////////////////////////////////////////////////////////////??TEST
import { pictureOf } from '../../../../test/pictures';
////////////////////////////////////////////////////////////////////////////////////?INFRA
import { shownSizes } from './shownSizes';
////////////////////////////////////////////////////////////////////////////////////////??

/** A page with this picture on it as `P`, drawn by these operators. */
const drawnBy = async (operators: string, more: (doc: PDFDocument, picture: PDFRef) => Record<string, unknown> = () => ({})) => {
  const doc = await PDFDocument.create();
  const page = doc.addPage([500, 500]);
  const picture = pictureOf(doc, new Uint8Array(4), { Width: 2, Height: 2, ColorSpace: 'DeviceGray' });
  page.node.set(PDFName.of('Resources'), doc.context.obj({ XObject: { P: picture }, ...more(doc, picture) } as never));
  page.node.addContentStream(doc.context.register(doc.context.flateStream(operators)));
  return { doc, page, picture, shown: () => shownSizes(doc).get(picture) };
};
const sizeOf = async (...what: Parameters<typeof drawnBy>) => {
  const size = (await drawnBy(...what)).shown();
  return size && [Math.round(size.width), Math.round(size.height)];
};
const form = (doc: PDFDocument, operators: string, says: Record<string, unknown>): PDFRef =>
  doc.context.register(doc.context.flateStream(operators, { Type: 'XObject', Subtype: 'Form', BBox: [0, 0, 100, 100], ...says } as never));

describe('how large a picture is shown', () => {
  it('is told by what the page did before it drew it', async () => {
    expect(await sizeOf('q 2 0 0 2 10 10 cm 100 0 0 50 0 0 cm /P Do Q')).toEqual([200, 100]);
    expect(await sizeOf('q 9 0 0 9 0 0 cm Q 100 0 0 50 0 0 cm /P Do')).toEqual([100, 50]);
    expect(await sizeOf('0 100 -50 0 0 0 cm /P Do')).toEqual([100, 50]);
  });

  it('is the largest of the places where it is shown', async () => {
    expect(await sizeOf('q 10 0 0 90 0 0 cm /P Do Q q 80 0 0 20 0 0 cm /P Do Q')).toEqual([80, 90]);
    const often = Array.from({ length: 30 }, (_, i) => `q ${i + 1} 0 0 ${i + 1} 0 0 cm /P Do Q`).join(' ');
    expect(await sizeOf(often)).toEqual([30, 30]);
  });

  it('goes through what is drawn as one, with a matrix and names of its own or those of the page', async () => {
    const own = (doc: PDFDocument, picture: PDFRef) => ({
      XObject: { F: form(doc, '30 0 0 30 0 0 cm /I Do', { Matrix: [2, 0, 0, 2, 0, 0], Resources: { XObject: { I: picture } } }) },
    });
    expect(await sizeOf('3 0 0 3 0 0 cm /F Do /F Do', own)).toEqual([180, 180]);
    const pages = (doc: PDFDocument, picture: PDFRef) => ({ XObject: { P: picture, F: form(doc, '30 0 0 30 0 0 cm /P Do', {}) } });
    expect(await sizeOf('/F Do', pages)).toEqual([30, 30]);
  });

  it('goes through patterns and what fades by a drawing', async () => {
    const pattern = (doc: PDFDocument, picture: PDFRef) => ({
      Pattern: { T: form(doc, '40 0 0 40 0 0 cm /I Do', { Resources: { XObject: { I: picture } } }) },
    });
    expect(await sizeOf('9 0 0 9 0 0 cm /Pattern cs /T scn 0 0 5 5 re f', pattern)).toEqual([40, 40]);
    const fade = (doc: PDFDocument, picture: PDFRef) => ({
      ExtGState: {
        G: { SMask: { S: 'Luminosity', G: form(doc, '40 0 0 40 0 0 cm /I Do', { Resources: { XObject: { I: picture } } }) } },
        H: { SMask: 'None' },
      },
    });
    expect(await sizeOf('2 0 0 2 0 0 cm /H gs /G gs', fade)).toEqual([80, 80]);
  });

  it('is measured in the points of the page, and by the place that something stuck on it has', async () => {
    const { page, shown } = await drawnBy('10 0 0 10 0 0 cm /P Do');
    page.node.set(PDFName.of('UserUnit'), page.doc.context.obj(4));
    page.setRotation(degrees(90));
    expect(shown()).toEqual({ width: 40, height: 40 });

    const stamped = await drawnBy('');
    const { context } = stamped.doc;
    const look = form(stamped.doc, '100 0 0 100 0 0 cm /I Do', { Resources: { XObject: { I: stamped.picture } } });
    const looks = [{ N: look }, { N: { On: look, Off: PDFName.of('None') } }, { N: form(stamped.doc, '', { BBox: [0, 0, 0, 0] }) }];
    stamped.page.node.set(
      PDFName.of('Annots'),
      context.obj([...looks.map(AP => ({ Subtype: 'Stamp', Rect: [10, 10, 60, 60], AP })), { Subtype: 'Link' }, 3] as never),
    );
    expect(stamped.shown()).toEqual({ width: 50, height: 50 });
  });

  it('is not known of one that no page shows, that goes round in a circle, or that is packed in a way of its own', async () => {
    expect(await sizeOf('/Nothing Do /P gs')).toBeUndefined();
    const circle = (doc: PDFDocument, picture: PDFRef) => {
      const ref = doc.context.nextRef();
      doc.context.assign(ref, doc.context.flateStream('/F Do 5 0 0 5 0 0 cm /I Do', { Subtype: 'Form', Resources: { XObject: { F: ref, I: picture } } }));
      return { XObject: { F: ref } };
    };
    expect(await sizeOf('/F Do', circle)).toEqual([5, 5]);
    expect(
      await sizeOf('/F Do', doc => ({ XObject: { F: doc.context.register(doc.context.stream('x', { Subtype: 'Form', Filter: 'JBIG2Decode' })) } })),
    ).toBeUndefined();
  });

  it('joins the parts of a page as if there was a space between them', async () => {
    const { doc, page, shown } = await drawnBy('5 0 0 5 0 0');
    page.node.addContentStream(doc.context.register(doc.context.stream('cm /P Do')));
    expect(shown()).toEqual({ width: 5, height: 5 });
  });
});
