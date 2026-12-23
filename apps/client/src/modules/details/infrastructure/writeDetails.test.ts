////////////////////////////////////////////////////////////////////////////////??PACKAGES
import { deflateSync } from 'node:zlib';
import { PDFArray, PDFDict, PDFDocument, PDFName, PDFRawStream, PDFStream } from 'pdf-lib';
////////////////////////////////////////////////////////////////////////////////////??TEST
import { editorWith } from '../../../test/editor';
import { drawnPage, installEngine, openBytes, readBack } from '../../../test/engine';
import { MARKERS, talkative, talkativeJpeg } from '../../../test/hidden';
import { contains, element, everything } from '../../../test/pdfs';
import { pictureOf, pictureOn } from '../../../test/pictures';
////////////////////////////////////////////////////////////////////////////////??CONTEXTS
import { openDocument, pdfjsLib } from '../../document';
import { buildPdf } from '../../export';
import { exportStateOf } from '../../export/application/exportState';
import type { ExportOptions, ExportRun } from '../../workspace';
//////////////////////////////////////////////////////////////////////////////////??DOMAIN
import type { Details } from '../domain/details';
////////////////////////////////////////////////////////////////////////////////////?INFRA
import { NO_DETAILS, readDetails, readHidden } from './readDetails';
import { writeDetails } from './writeDetails';
////////////////////////////////////////////////////////////////////////////////////////??

let original: Uint8Array;
beforeAll(async () => {
  original = await talkative();
});
beforeEach(async () => {
  installEngine();
  editorWith();
  await openBytes(original);
});

const make = async (details: Details | undefined, options: ExportOptions = {}): Promise<Uint8Array> => {
  openDocument.get().setParts({ details });
  return buildPdf(exportStateOf(), options);
};
const read = (bytes: Uint8Array): Promise<PDFDocument> => PDFDocument.load(bytes, { updateMetadata: false });
const remaining = (bytes: Uint8Array): string[] => Object.values(MARKERS).filter(marker => contains(bytes, marker));
const addBlank = (): void => openDocument.get().commit(s => ({ ...s, pages: [...s.pages, { ...s.pages[0], id: 'blank', source: { kind: 'blank' } }] }));

it('finds every marker in a file that nobody cleaned', async () => {
  expect(remaining(original)).toEqual(Object.values(MARKERS));
  expect(remaining(await make(undefined))).toEqual(Object.values(MARKERS));
});

describe('all details removed', () => {
  it('means that not one of them is in the bytes', async () => {
    const bytes = await make({ clean: true });
    expect(remaining(bytes)).toEqual([]);
    const all = everything(bytes);
    for (const key of [
      '/Metadata <<',
      'xpacket',
      '/PieceInfo',
      '/EmbeddedFile',
      '/JavaScript',
      '/LastModified',
      '/Thumb',
      '/FileAttachment',
      '/CreationDate',
      '/ModDate',
      '/ID ',
      'Exif',
    ]) {
      expect([key, all.includes(key)]).toEqual([key, false]);
    }
  });

  it('leaves who wrote the file, and nothing else, in what it says of itself', async () => {
    const doc = await read(await make({ clean: true, title: 'Typed here' }));
    const info = doc.context.lookup(doc.context.trailerInfo.Info) as PDFDict;
    expect(info.keys().map(String).sort()).toEqual(['/Creator', '/Producer']);
    expect(doc.getProducer()).toMatch(/^Eight Mile PDF/);
    expect(doc.context.trailerInfo.ID).toBeUndefined();
  });

  it('changes nothing of what is seen: words, a picture, a drawing by an unlucky name, an answer, a comment, a layer', async () => {
    const bytes = await make({ clean: true });
    expect((await readBack(bytes)).map(({ text }) => text)).toEqual(['What is seen']);
    const [before, after] = [await drawnPage(original), await drawnPage(bytes)];
    for (let y = 2; y < 300; y += 7) for (let x = 2; x < 290; x += 7) expect([x, y, after.at(x, y)]).toEqual([x, y, before.at(x, y)]);
    expect(after.at(205, 190)).toBe('#0000ff');
    const doc = await read(bytes);
    expect(doc.getForm().getTextField('total').getText()).toBe('42');
    const comments = doc.getPage(0).node.Annots() as PDFArray;
    expect(comments.asArray().map((_, i) => String(comments.lookup(i, PDFDict).get(PDFName.of('Subtype'))))).toEqual(['/Widget', '/Text']);
    expect(comments.lookup(1, PDFDict).has(PDFName.of('T'))).toBe(false);
    expect(everything(bytes)).toContain('Dimensions');
  });

  it('keeps each point of a JPEG, and what says how its colours are meant', async () => {
    const doc = await read(await make({ clean: true }));
    const [photo] = doc.context
      .enumerateIndirectObjects()
      .flatMap(([, object]) => (object instanceof PDFRawStream && object.dict.get(PDFName.of('Filter')) === PDFName.of('DCTDecode') ? [object] : []));
    expect(Buffer.from(photo.contents).includes('ICC_PROFILE\0kept')).toBe(true);
    expect(photo.dict.has(PDFName.of('Metadata'))).toBe(false);
  });

  it('reaches into a JPEG that is packed once more, and lets one be that cannot be unpacked', async () => {
    const jpeg = talkativeJpeg();
    const says = { Width: 64, Height: 64, ColorSpace: 'DeviceRGB', Filter: ['FlateDecode', 'DCTDecode'] };
    const doc = await PDFDocument.create();
    const page = doc.addPage([200, 200]);
    page.node.setXObject(PDFName.of('Packed'), pictureOf(doc, deflateSync(jpeg), { ...says, DecodeParms: [null, { ColorTransform: 1 }] }));
    page.node.setXObject(PDFName.of('Broken'), pictureOf(doc, deflateSync(jpeg).fill(0, 0, 40), says));
    page.node.addContentStream(doc.context.register(doc.context.stream('q 100 0 0 100 50 50 cm /Packed Do Q')));
    const before = await doc.save();
    await openBytes(before);
    const [source] = Object.values(openDocument.get().sources);
    expect((await readHidden(source)).pictures).toBe(1);

    const bytes = await make({ clean: true });
    const after = await read(bytes);
    const { dict, contents } = pictureOn(after, 0, 'Packed');
    expect(Buffer.from(contents).includes(MARKERS.exif)).toBe(false);
    expect([...contents.subarray(0, 2), ...contents.subarray(-2)]).toEqual([0xff, 0xd8, 0xff, 0xd9]);
    expect([String(dict.get(PDFName.of('Filter'))), String(dict.get(PDFName.of('DecodeParms')))]).toEqual([
      '/DCTDecode',
      expect.stringContaining('/ColorTransform 1'),
    ]);
    expect((await drawnPage(bytes)).at(100, 100)).toBe((await drawnPage(before)).at(100, 100));
    expect((await drawnPage(bytes)).at(100, 100)).not.toBe('#ffffff');
    expect(String(pictureOn(after, 0, 'Broken').dict.get(PDFName.of('Filter')))).toBe('[ /FlateDecode /DCTDecode ]');
  });

  it('holds for a new file too, for one that is laid on sheets, made smaller or locked', async () => {
    addBlank();
    expect(remaining(await make({ clean: true }))).toEqual([]);
    expect((await read(await make({ clean: true }))).getPageCount()).toBe(2);
    const sheets = await make({ clean: true }, { sheets: { layout: 2, paper: 'A4', frames: false } });
    expect(remaining(sheets)).toEqual([]);
    expect(everything(sheets)).not.toContain('/CreationDate');
    const smaller = await make({ clean: true }, { smaller: 'strong' });
    expect(remaining(smaller)).toEqual([]);
    expect(everything(smaller)).not.toContain('/CreationDate');
    const locked = await pdfjsLib.getDocument({ data: await make({ clean: true }, { password: { userPassword: 'example' } }), password: 'example' }).promise;
    const { info, metadata } = await locked.getMetadata();
    expect(metadata).toBeNull();
    expect(info).toMatchObject({ Creator: 'Eight Mile PDF', Producer: expect.stringMatching(/^Eight Mile PDF/) });
    for (const key of ['Title', 'CreationDate', 'ModDate']) expect(info).not.toHaveProperty(key);
    await locked.destroy();
  });

  it('says so when the file is there', async () => {
    const tell = vi.fn();
    await make({ clean: true }, { tell });
    expect(tell).toHaveBeenCalledWith('All details of the document were removed.');
  });
});

describe('details that were typed', () => {
  it('are written in place of what was there, and the old ones are nowhere, not in the second copy either', async () => {
    const bytes = await make({ title: 'Réunion 会議', author: '' });
    const doc = await read(bytes);
    expect(doc.getTitle()).toBe('Réunion 会議');
    expect(doc.getAuthor()).toBeUndefined();
    expect(doc.getSubject()).toBe(MARKERS.subject);
    expect(doc.catalog.has(PDFName.of('Metadata'))).toBe(false);
    expect(remaining(bytes)).not.toEqual(expect.arrayContaining([MARKERS.title]));
    expect(remaining(bytes)).not.toEqual(expect.arrayContaining([MARKERS.xmp]));
    // Nobody asked for the rest to go.
    expect(remaining(bytes)).toEqual(expect.arrayContaining([MARKERS.attachment, MARKERS.company, MARKERS.exif]));
  });

  it('that are the same as before change nothing', async () => {
    const doc = await read(await make({ title: MARKERS.title, clean: false }));
    expect(doc.catalog.lookup(PDFName.of('Metadata'))).toBeInstanceOf(PDFStream);
  });

  it('are in a new file, and those of the original are not', async () => {
    addBlank();
    const doc = await read(await make({ author: 'A. Example' }));
    expect(doc.getAuthor()).toBe('A. Example');
    expect(doc.getTitle()).toBeUndefined();
  });

  it('are in a file with a redaction, in which nothing of the original is', async () => {
    const [{ id }] = openDocument.get().pages;
    openDocument.set({ elements: [element({ type: 'redact', pageId: id, x: 30, y: 30, w: 100, h: 40 })] });
    const bytes = await make({ title: 'Typed here' });
    expect((await read(bytes)).getTitle()).toBe('Typed here');
    expect(remaining(bytes)).toEqual([]);
  });

  it('are written into a file that had none', async () => {
    const doc = await PDFDocument.create({ updateMetadata: false });
    doc.addPage([200, 200]);
    await openBytes(await doc.save());
    expect((await read(await make({ keywords: 'harbour, cranes' }))).getKeywords()).toBe('harbour, cranes');
  });
});

it('gives a file a place for its details when it has none', async () => {
  const out = await PDFDocument.create({ updateMetadata: false });
  out.addPage([200, 200]);
  delete out.context.trailerInfo.Info;
  const run = { out, state: { parts: { details: { title: 'Typed here' } }, sources: {} }, strategy: 'rebuild', pages: [], options: {} };
  await writeDetails(run as unknown as ExportRun);
  expect((await read(await out.save())).getTitle()).toBe('Typed here');
});

describe('what is found in a file', () => {
  it('is all of it, by kind', async () => {
    const [source] = Object.values(openDocument.get().sources);
    expect(await readHidden(source)).toEqual({
      hasXmp: true,
      pictures: 1,
      attachments: [`${MARKERS.attachmentName}.txt`, 'pinned.txt'],
      scripts: 3,
      hasThumbnails: true,
      layers: ['Dimensions'],
      hasPrivateNotes: true,
      commenters: [MARKERS.commenter],
    });
  });

  it('is what it says, with the programs, the dates and what a program added', async () => {
    const [source] = Object.values(openDocument.get().sources);
    expect(await readDetails(source)).toEqual({
      written: { title: MARKERS.title, author: MARKERS.author, subject: MARKERS.subject, keywords: `${MARKERS.keywords} second` },
      madeWith: ['Example Writer 4', 'Example Library 2'],
      madeAt: 'D:20240503140200Z',
      changedAt: expect.stringMatching(/^D:20\d\d/),
      others: [['Company', MARKERS.company]],
    });
  });

  it('is taken from the second copy where the first says nothing', async () => {
    const doc = await PDFDocument.load(original);
    delete doc.context.trailerInfo.Info;
    await openBytes(await doc.save());
    const [source] = Object.values(openDocument.get().sources);
    expect((await readDetails(source)).written.title).toBe(MARKERS.title);
  });

  it('is nothing for a file that cannot be read', async () => {
    expect(await readDetails(undefined)).toBe(NO_DETAILS);
    expect(await readDetails({ pdfjs: { getMetadata: () => Promise.reject(new Error('closed')) } } as never)).toBe(NO_DETAILS);
    expect((await readHidden({ bytes: new ArrayBuffer(3) })).attachments).toEqual([]);
  });
});
