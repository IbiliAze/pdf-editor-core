////////////////////////////////////////////////////////////////////////////////??PACKAGES
import { PDFArray, PDFDocument, PDFName, PDFObjectCopier, PDFRawStream, type PDFObject } from 'pdf-lib';
import type { PDFWorker } from 'pdfjs-dist';
////////////////////////////////////////////////////////////////////////////////??CONTEXTS
import { pdfjsLib, tellsTheTruth } from '../../../document';
//////////////////////////////////////////////////////////////////////////////////??DOMAIN
import type { Pixels } from '../../domain/pixels';
import type { Size } from '../../domain/smaller';
////////////////////////////////////////////////////////////////////////////////////?INFRA
import type { Picture } from './picture';
////////////////////////////////////////////////////////////////////////////////////////??

const name = PDFName.of;

/** Two ways to look at four inks through three colours: the first three, and then the fourth. */
const INKS = [
  { inks: '{ pop }', of: 3 },
  { inks: '{ 4 1 roll pop pop pop dup dup }', of: 1 },
];

/** What of a picture's own says how its numbers are packed. The rest is how they are shown. */
const PACKED = ['Type', 'Subtype', 'Width', 'Height', 'BitsPerComponent', 'Filter', 'DecodeParms', 'Decode'];

const isEmpty = (data: Uint8ClampedArray): boolean => {
  for (let i = 3; i < data.length; i += 4) if (data[i]) return false;
  return true;
};

/** Draws the pictures of a file at a size of our choosing. pdf.js does the reading, in its worker, a picture at a time. */
export class Drawer {
  /** Not before there is something to draw: many files have no picture. */
  private worker: PDFWorker | null = null;
  private readonly canvas = document.createElement('canvas');

  /** The numbers of a picture that lies on nothing, as they are and not as they would look on a screen: a grey is a grey, whatever profile it has. */
  private async drawn(
    stream: PDFRawStream,
    { width, height }: Size,
    space: (doc: PDFDocument, copy: (object: PDFObject) => PDFObject) => PDFObject,
    mask?: PDFRawStream,
  ): Promise<Pixels> {
    const doc = await PDFDocument.create({ updateMetadata: false });
    const copier = PDFObjectCopier.for(stream.dict.context, doc.context);
    const copied = (from: PDFRawStream, colours: PDFObject): PDFRawStream => {
      const dict = doc.context.obj({});
      for (const key of PACKED) {
        const value = from.dict.lookup(name(key));
        if (value) dict.set(name(key), copier.copy(value));
      }
      dict.set(name('ColorSpace'), colours);
      return PDFRawStream.of(dict, from.contents);
    };
    const picture = copied(
      stream,
      space(doc, object => copier.copy(object)),
    );
    if (mask) picture.dict.set(name('SMask'), doc.context.register(copied(mask, name('DeviceGray'))));
    const page = doc.addPage([width, height]);
    page.node.setXObject(name('P'), doc.context.register(picture));
    page.node.addContentStream(doc.context.register(doc.context.stream(`${width} 0 0 ${height} 0 0 cm /P Do`)));

    this.worker ??= new pdfjsLib.PDFWorker();
    // The browser's own reader would turn a photograph by what its camera said of it, and a PDF does not.
    const opened = await pdfjsLib.getDocument({ data: await doc.save({ addDefaultPage: false }), worker: this.worker, isImageDecoderSupported: false }).promise;
    try {
      const drawnPage = await opened.getPage(1);
      this.canvas.width = width;
      this.canvas.height = height;
      const canvasContext = this.canvas.getContext('2d', { willReadFrequently: true });
      if (!canvasContext || !tellsTheTruth(canvasContext)) throw new Error('no canvas that can be read');
      await drawnPage.render({ canvasContext, viewport: drawnPage.getViewport({ scale: 1 }), background: 'rgba(0,0,0,0)' }).promise;
      const { data } = canvasContext.getImageData(0, 0, width, height);
      // pdf.js draws nothing in the place of a picture that it cannot read, and says so to nobody.
      if (isEmpty(data)) throw new Error('nothing was drawn');
      return { width, height, data };
    } finally {
      await opened.destroy();
    }
  }

  /** The points of a picture with one or three colours, less what its mask lets through. */
  points({ stream, components, isIndexed, mask }: Picture, size: Size): Promise<Pixels> {
    const plain = name(components === 1 ? 'DeviceGray' : 'DeviceRGB');
    return this.drawn(
      stream,
      size,
      (doc, copy) => {
        const space = stream.dict.lookup(name('ColorSpace'));
        if (!isIndexed || !(space instanceof PDFArray)) return plain;
        const [, , last, list] = [0, 1, 2, 3].map(i => space.lookup(i) as PDFObject);
        const colours = copy(list);
        return doc.context.obj([name('Indexed'), plain, copy(last), colours instanceof PDFRawStream ? doc.context.register(colours) : colours]);
      },
      mask,
    );
  }

  /** How opaque each point is, by a mask. */
  async opacity(mask: PDFRawStream, size: Size): Promise<Pixels> {
    return this.drawn(mask, size, () => name('DeviceGray'));
  }

  /** Four numbers for each point: how much there is of each ink. */
  async inks({ stream }: Picture, size: Size): Promise<Uint8Array> {
    const inks = new Uint8Array(size.width * size.height * 4);
    let done = 0;
    for (const { inks: program, of } of INKS) {
      const { data } = await this.drawn(stream, size, doc => {
        const unit = [0, 1];
        const look = doc.context.stream(program, { FunctionType: 4, Domain: [unit, unit, unit, unit].flat(), Range: [unit, unit, unit].flat() });
        return doc.context.obj([name('DeviceN'), ['Cyan', 'Magenta', 'Yellow', 'Black'].map(name), name('DeviceRGB'), doc.context.register(look)]);
      });
      for (let point = 0; point < size.width * size.height; point += 1) for (let i = 0; i < of; i += 1) inks[point * 4 + done + i] = data[point * 4 + i];
      done += of;
    }
    return inks;
  }

  /** Red, green and blue as the browser's own JPEG. */
  async jpeg({ data, width, height }: Pixels, quality: number): Promise<Uint8Array> {
    this.canvas.width = width;
    this.canvas.height = height;
    const context = this.canvas.getContext('2d', { willReadFrequently: true });
    const image = context?.createImageData(width, height);
    if (!context || !image) throw new Error('no canvas');
    image.data.set(data);
    for (let i = 3; i < image.data.length; i += 4) image.data[i] = 255;
    context.putImageData(image, 0, 0);
    const blob = await new Promise<Blob | null>(resolve => this.canvas.toBlob(resolve, 'image/jpeg', quality));
    if (!blob) throw new Error('no JPEG');
    return new Uint8Array(await blob.arrayBuffer());
  }

  end(): void {
    // Safari keeps the memory of a canvas until it is small.
    this.canvas.width = 0;
    this.canvas.height = 0;
    this.worker?.destroy();
  }
}
