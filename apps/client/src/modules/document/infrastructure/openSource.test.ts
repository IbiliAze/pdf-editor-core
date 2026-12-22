////////////////////////////////////////////////////////////////////////////////??PACKAGES
import { PDFDocument } from '@cantoo/pdf-lib';
////////////////////////////////////////////////////////////////////////////////////??TEST
import { fileOf, installEngine, readBack, written } from '../../../test/engine';
////////////////////////////////////////////////////////////////////////////////////?INFRA
import { baseName, openSource, PasswordRequiredError } from './openSource';
import { unlockRestricted } from './unlock';
////////////////////////////////////////////////////////////////////////////////////////??

const LETTER = [{ lines: [['Dear reader', 40, 200]] as [string, number, number][] }];

/** The letter, locked: nobody opens it without the first password, and nobody changes it without the second. */
const locked = async (userPassword: string, ownerPassword = 'owner'): Promise<Uint8Array> => {
  const doc = await PDFDocument.load(await (await written(LETTER)).save());
  doc.encrypt({ userPassword, ownerPassword });
  return doc.save();
};

beforeEach(installEngine);

describe('opening a file', () => {
  it('gives its pages at the size they are seen at', async () => {
    const doc = await written([
      { size: [400, 300], lines: [] },
      { size: [400, 300], rotate: 90, lines: [] },
    ]);
    const { source, pages } = await openSource(fileOf(await doc.save(), 'C:\\letters\\March.PDF'));
    expect(source).toMatchObject({ name: 'March', pageCount: 2, encrypted: false, xfaOnly: false });
    expect(pages.map(({ width, height, intrinsicRotation, source: from }) => ({ width, height, intrinsicRotation, from }))).toEqual([
      { width: 400, height: 300, intrinsicRotation: 0, from: { kind: 'pdf', docId: source.id, pageIndex: 0 } },
      { width: 300, height: 400, intrinsicRotation: 90, from: { kind: 'pdf', docId: source.id, pageIndex: 1 } },
    ]);
  });

  it('keeps the bytes as they were, whatever pdf.js does with its own', async () => {
    const bytes = await (await written(LETTER)).save();
    const { source } = await openSource(fileOf(bytes));
    expect(new Uint8Array(source.bytes)).toEqual(bytes);
  });

  it('asks for the password of a file that has one, and says when it was another', async () => {
    const file = fileOf(await locked('open sesame'));
    await expect(openSource(file)).rejects.toMatchObject({ name: 'PasswordRequiredError', wrongPassword: false });
    await expect(openSource(file, 'open barley')).rejects.toMatchObject({ name: 'PasswordRequiredError', wrongPassword: true });
  });

  it('keeps an unlocked copy, because the file is written from those bytes', async () => {
    const { source } = await openSource(fileOf(await locked('open sesame')), 'open sesame');
    expect(source.encrypted).toBe(true);
    expect(await readBack(new Uint8Array(source.bytes))).toMatchObject([{ text: 'Dear reader' }]);
  });

  it('opens a file that is only restricted without asking, and unlocks it too', async () => {
    const { source } = await openSource(fileOf(await locked('')));
    expect(source.encrypted).toBe(true);
    expect(await unlockRestricted(source.bytes)).toBeNull();
  });

  it('passes on what is wrong with a file that cannot be read', async () => {
    const opening = openSource(fileOf(new TextEncoder().encode('not a PDF')));
    await expect(opening).rejects.toThrow(/invalid pdf/i);
    await expect(opening).rejects.not.toBeInstanceOf(PasswordRequiredError);
  });
});

describe('unlocking', () => {
  it('leaves a file alone that only mentions encryption', async () => {
    const doc = await written(LETTER);
    doc.setTitle('About /Encrypt');
    expect(await unlockRestricted(new TextEncoder().encode('%PDF-1.7 /Encrypt').buffer as ArrayBuffer)).toBeNull();
    const bytes = await doc.save({ useObjectStreams: false });
    const spoken = new Uint8Array([...bytes, ...new TextEncoder().encode('\n% /Encrypt\n')]);
    expect(await unlockRestricted(spoken.buffer as ArrayBuffer)).toBeNull();
  });
});

describe('the name of a file', () => {
  it('is without its folder and its ending', () => {
    expect(['a/b/c.pdf', 'plain', 'two.dots.pdf'].map(baseName)).toEqual(['c', 'plain', 'two.dots']);
  });
});
