////////////////////////////////////////////////////////////////////////////////??PACKAGES
import { AFRelationship, PDFDocument, PDFHexString, PDFName, PDFString } from 'pdf-lib';
////////////////////////////////////////////////////////////////////////////////////??TEST
import { jpegOf, photo, pictureOf } from './pictures';
////////////////////////////////////////////////////////////////////////////////////////??

/** Words that are in the file below and are not seen on its page, by where each is. */
export const MARKERS = {
  title: 'MARKTITLE',
  author: 'MARKAUTHOR',
  subject: 'MARKSUBJECT',
  keywords: 'MARKKEYWORD',
  company: 'MARKCOMPANY',
  xmp: 'MARKXMP',
  pictureXmp: 'MARKPICTUREXMP',
  exif: 'MARKEXIF',
  comment: 'MARKJPEGCOMMENT',
  after: 'MARKAFTERTHEEND',
  pieceInfo: 'MARKPIECEINFO',
  formPieceInfo: 'MARKFORMPIECE',
  attachment: 'MARKATTACHED',
  attachmentName: 'MARKFILENAME',
  pinned: 'MARKPINNED',
  script: 'MARKSCRIPT',
  opening: 'MARKOPENING',
  fieldScript: 'MARKFIELDSCRIPT',
  commenter: 'MARKCOMMENTER',
  thumbnail: 'MARKTHUMBNAIL',
  older: 'MARKOLDERVERSION',
} as const;

const bytesOf = (text: string): number[] => Array.from(text, letter => letter.charCodeAt(0));
const segment = (code: number, text: string): number[] => [0xff, code, (text.length + 2) >> 8, (text.length + 2) & 0xff, ...bytesOf(text)];

/** A JPEG as a telephone writes it: with where it was taken, a comment, and something after its end. */
export const talkativeJpeg = (size = 64): Uint8Array => {
  const plain = jpegOf(photo(size, size), size, size, 90);
  return Uint8Array.from([
    0xff,
    0xd8,
    ...segment(0xe1, `Exif\0\0${MARKERS.exif}`),
    ...segment(0xe2, 'ICC_PROFILE\0kept'),
    ...segment(0xfe, MARKERS.comment),
    ...plain.subarray(2),
    ...bytesOf(MARKERS.after),
  ]);
};

const xmp = (word: string, title = word): string =>
  `<?xpacket begin="" id="W5M0MpCehiHzreSzNTczkc9d"?><x:xmpmeta xmlns:x="adobe:ns:meta/"><rdf:RDF xmlns:rdf="http://www.w3.org/1999/02/22-rdf-syntax-ns#"><rdf:Description rdf:about="" xmlns:dc="http://purl.org/dc/elements/1.1/"><dc:title><rdf:Alt><rdf:li xml:lang="x-default">${title}</rdf:li></rdf:Alt></dc:title><dc:source>${word}</dc:source></rdf:Description></rdf:RDF></x:xmpmeta><?xpacket end="w"?>`;

/** A page with everything on it that a file can say and not show. Every marker is somewhere in it. */
export const talkative = async (): Promise<Uint8Array> => {
  const doc = await PDFDocument.create();
  const { context, catalog } = doc;
  const name = PDFName.of;
  doc.setTitle(MARKERS.title);
  doc.setAuthor(MARKERS.author);
  doc.setSubject(MARKERS.subject);
  doc.setKeywords([MARKERS.keywords, 'second']);
  doc.setCreator('Example Writer 4');
  doc.setProducer('Example Library 2');
  doc.setCreationDate(new Date(Date.UTC(2024, 4, 3, 14, 2)));
  (context.lookup(context.trailerInfo.Info) as typeof catalog).set(name('Company'), PDFString.of(MARKERS.company));
  context.trailerInfo.ID = context.obj([PDFHexString.of('00112233445566778899AABBCCDDEEFF'), PDFHexString.of('00112233445566778899AABBCCDDEEFF')]);

  const metadata = (word: string, title?: string) => context.register(context.stream(xmp(word, title), { Type: 'Metadata', Subtype: 'XML' }));
  catalog.set(name('Metadata'), metadata(MARKERS.xmp, MARKERS.title));

  const page = doc.addPage([400, 300]);
  page.drawText('What is seen', { x: 40, y: 250, size: 12 });
  const jpeg = pictureOf(doc, talkativeJpeg(), { Width: 64, Height: 64, ColorSpace: 'DeviceRGB', Filter: 'DCTDecode', Metadata: metadata(MARKERS.pictureXmp) });
  const drawing = context.register(
    context.stream('0 0 1 rg 0 0 20 20 re f', {
      Type: 'XObject',
      Subtype: 'Form',
      BBox: [0, 0, 20, 20],
      PieceInfo: { Example: { Private: PDFString.of(MARKERS.formPieceInfo) } },
    }),
  );
  page.node.setXObject(name('Photo'), jpeg);
  // A name that is also the name of something hidden.
  page.node.setXObject(name('Metadata'), drawing);
  page.node.addContentStream(context.register(context.stream('q 100 0 0 100 40 100 cm /Photo Do Q q 1 0 0 1 200 100 cm /Metadata Do Q')));
  page.node.set(name('PieceInfo'), context.obj({ Example: { LastModified: PDFString.of('D:20240503'), Private: PDFString.of(MARKERS.pieceInfo) } }));
  page.node.set(name('LastModified'), PDFString.of('D:20240503140200'));
  page.node.set(name('Thumb'), context.register(context.stream(MARKERS.thumbnail, { Width: 1, Height: 1, ColorSpace: 'DeviceGray', BitsPerComponent: 8 })));

  await doc.attach(Uint8Array.from(bytesOf(MARKERS.attachment)), `${MARKERS.attachmentName}.txt`, { afRelationship: AFRelationship.Source });
  doc.addJavaScript('start', `app.alert('${MARKERS.script}')`);
  const script = (words: string) => context.obj({ S: 'JavaScript', JS: PDFString.of(words) });
  catalog.set(name('OpenAction'), script(MARKERS.opening));
  const field = doc.getForm().createTextField('total');
  field.setText('42');
  field.addToPage(page, { x: 40, y: 40, width: 100, height: 20 });
  field.acroField.dict.set(name('AA'), context.obj({ K: script(MARKERS.fieldScript) }));

  const pinned = context.register(context.stream(MARKERS.pinned, { Type: 'EmbeddedFile' }));
  const annots = page.node.Annots()!;
  annots.push(
    context.register(
      context.obj({
        Type: 'Annot',
        Subtype: 'FileAttachment',
        Rect: [300, 200, 320, 220],
        FS: { Type: 'Filespec', F: PDFString.of('pinned.txt'), EF: { F: pinned } },
      }),
    ),
  );
  annots.push(
    context.register(
      context.obj({
        Type: 'Annot',
        Subtype: 'Text',
        Rect: [300, 100, 320, 120],
        Contents: PDFString.of('A comment'),
        T: PDFString.of(MARKERS.commenter),
        M: PDFString.of('D:20240503'),
      }),
    ),
  );
  const layer = context.register(context.obj({ Type: 'OCG', Name: PDFString.of('Dimensions') }));
  catalog.set(name('OCProperties'), context.obj({ OCGs: [layer], D: { ON: [layer] } }));
  // A file that was saved again keeps what it was before.
  context.register(context.stream(MARKERS.older));
  return doc.save();
};
