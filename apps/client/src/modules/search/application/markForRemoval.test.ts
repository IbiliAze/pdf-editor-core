////////////////////////////////////////////////////////////////////////////////??PACKAGES
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import fontkit from '@pdf-lib/fontkit';
import { degrees, PDFDocument, rgb, StandardFonts, type PDFFont, type PDFPage } from 'pdf-lib';
////////////////////////////////////////////////////////////////////////////////////??TEST
import { elements, freshEditor } from '../../../test/editor';
import { canvasOf, installEngine, openBytes, readBack } from '../../../test/engine';
import { contains } from '../../../test/pdfs';
////////////////////////////////////////////////////////////////////////////////??CONTEXTS
import { openDocument, pdfjsLib } from '../../document';
import { exportStateOf } from '../../export/application/exportState';
import { buildPdf } from '../../export/infrastructure/buildPdf';
import { undo } from '../../workspace/application/elements';
////////////////////////////////////////////////////////////////////////////////?USE-CASES
import { findingsOn } from './findKinds';
import { markForRemoval } from './markForRemoval';
//////////////////////////////////////////////////////////////////////////////////??DOMAIN
import type { Finding } from '../domain/finding';
////////////////////////////////////////////////////////////////////////////////////////??

// A real file, read and written by the editor's own engine. Its font is one that the editor has never heard of, so what it
// lays out with is a stand-in whose letters are elsewhere. Everything on the page is red and a redaction is black: a red
// point where a secret was written is a part of a letter that somebody can read.

const [WIDTH, HEIGHT] = [500, 400];
const SCALE = 4;
const RED = rgb(1, 0, 0);

interface Piece {
  text: string;
  x: number;
  y: number;
  size?: number;
  angle?: number;
  secret?: boolean;
}

const SECRETS: Piece[] = [
  { text: 'jane.WMWM@example.com', x: 30 + 100, y: 350, secret: true },
  { text: '07700 900123', x: 130, y: 320, secret: true },
  { text: '4111 1111 1111 1111', x: 130, y: 290, secret: true },
  { text: 'AB 12 34 56 C', x: 130, y: 260, secret: true },
  { text: 'GB29 NWBK 6016 1331 9268 19', x: 130, y: 230, secret: true },
  { text: 'Quincy Jig', x: 130, y: 200, secret: true },
  // Cut into runs: a size of its own in the middle.
  { text: '020 ', x: 130, y: 170, secret: true },
  { text: '7946', x: 165, y: 170, size: 18, secret: true },
  { text: '0958', x: 225, y: 170, secret: true },
  // Over the end of a row.
  { text: '+44 20 7946', x: 130, y: 140, secret: true },
  { text: '0959', x: 60, y: 126, secret: true },
  { text: 'illi@example.org', x: 330, y: 60, angle: 30, secret: true },
  // Tails and tops that reach further than the letter is wide, and over the height of the type.
  { text: 'jof ĂąÅf', x: 130, y: 90, secret: true },
];
const REST: Piece[] = [
  ...SECRETS.slice(0, 6).map(({ y }) => ({ text: 'Lili fij:', x: 30, y })),
  { text: 'Call', x: 60, y: 140 },
  { text: 'at noon', x: 130, y: 126 },
  { text: 'Total 1,234.56 of 01.02.2024', x: 30, y: 30 },
];

const write = async (file: string, pieces: readonly Piece[], rotate = 0): Promise<Uint8Array> => {
  const doc = await PDFDocument.create();
  doc.registerFontkit(fontkit);
  const font: PDFFont = await doc.embedFont(Uint8Array.from(await readFile(resolve(__dirname, '../../../../public/fonts', file))), {
    customName: 'Unheard-Of',
  });
  const page: PDFPage = doc.addPage([WIDTH, HEIGHT]);
  if (rotate) page.setRotation(degrees(rotate));
  for (const { text, x, y, size = 14, angle = 0 } of pieces) page.drawText(text, { x, y, size, font, color: RED, rotate: degrees(angle) });
  return doc.save();
};

/** The points of the first page, four numbers for each. */
const picture = async (bytes: Uint8Array): Promise<Uint8ClampedArray> => {
  const doc = await pdfjsLib.getDocument({ data: bytes.slice() }).promise;
  const page = await doc.getPage(1);
  const viewport = page.getViewport({ scale: SCALE });
  const canvas = canvasOf(viewport.width, viewport.height);
  const ctx = canvas.getContext('2d') as unknown as CanvasRenderingContext2D;
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  await page.render({ canvasContext: ctx, viewport }).promise;
  await doc.destroy();
  return ctx.getImageData(0, 0, canvas.width, canvas.height).data;
};

/** Where there is ink, more than the faint edge that a picture smooths a letter with. */
const inkOf = (points: Uint8ClampedArray): number[] => {
  const ink: number[] = [];
  for (let i = 0; i < points.length; i += 4) if (points[i + 1] < 200) ink.push(i);
  return ink;
};
/** Red, and not the black of a box, nor the grey that the pressing of the picture leaves at its edge. */
const isRed = (points: Uint8ClampedArray, i: number): boolean => points[i] - points[i + 1] > 60;
/** The places on the page, from its top left, where some of this ink is still to be seen. */
const seenOf = (ink: readonly number[], points: Uint8ClampedArray, width = WIDTH): string[] => {
  const across = width * SCALE;
  const places = ink.filter(i => isRed(points, i)).map(i => `${Math.round(((i / 4) % across) / SCALE)}, ${Math.round(Math.floor(i / 4 / across) / SCALE)}`);
  return [...new Set(places)];
};

const everyFinding = (words: string[] = ['Quincy Jig', 'jof ĂąÅf']): Finding[] => {
  const { pages, pageText, formFields, formValues } = openDocument.get();
  return pages.flatMap(({ id }) => findingsOn({ pageId: id, text: pageText[id], fields: formFields[id] }, formValues, { words, wholeWord: false }));
};

beforeEach(() => {
  installEngine();
  freshEditor();
});
afterEach(() => openDocument.get().closeDocument());

describe('redacting by kind in a file', () => {
  it.each(['playfair-bold.ttf', 'cousine-regular.ttf', 'merriweather-italic.ttf', 'playfair-bolditalic.ttf', 'opensans-italic.ttf'])(
    'leaves no part of a letter to be seen: %s',
    async file => {
      await openBytes(await write(file, [...REST, ...SECRETS]));
      const found = everyFinding();
      expect(found.map(({ words }) => words.replace(/\s+/g, ' ')).sort()).toEqual(
        [
          'jane.WMWM@example.com',
          '07700 900123',
          '4111 1111 1111 1111',
          'AB 12 34 56 C',
          'GB29 NWBK 6016 1331 9268 19',
          'Quincy Jig',
          '020 7946 0958',
          '+44 20 7946 0959',
          'illi@example.org',
          'jof ĂąÅf',
        ].sort(),
      );
      markForRemoval(found);

      const after = await picture(await buildPdf(exportStateOf(), { redactDpi: 72 * SCALE }));
      const secret = inkOf(await picture(await write(file, SECRETS)));
      expect(secret.length).toBeGreaterThan(5000);
      expect(seenOf(secret, after)).toEqual([]);
      // What stands beside them is still there.
      const rest = inkOf(await picture(await write(file, REST)));
      expect(rest.filter(i => isRed(after, i)).length).toBeGreaterThan(rest.length * 0.9);
    },
  );

  it('leaves no text and no font in it', async () => {
    await openBytes(await write('playfair-bold.ttf', [...REST, ...SECRETS]));
    expect(contains(await buildPdf(exportStateOf()), 'Unheard-Of')).toBe(true);
    markForRemoval(everyFinding());
    const after = await buildPdf(exportStateOf());
    expect(await readBack(after)).toEqual([]);
    expect(contains(after, 'Unheard-Of')).toBe(false);
  });

  it('leaves none of the words anywhere in the bytes, nor the answer of a field', async () => {
    // A font of the standard kind, whose letters stand in the file as themselves.
    const doc = await PDFDocument.create();
    const font = await doc.embedFont(StandardFonts.Helvetica);
    const [first, second] = [doc.addPage([WIDTH, HEIGHT]), doc.addPage([WIDTH, HEIGHT])];
    first.drawText('Write to marker.word@example.com today', { x: 30, y: 300, size: 14, font });
    second.drawText('Nothing to hide', { x: 30, y: 300, size: 14, font });
    const field = doc.getForm().createTextField('contact');
    field.setText('other.marker@example.com');
    field.addToPage(first, { x: 30, y: 200, width: 200, height: 24 });
    const before = await doc.save();
    expect([contains(before, 'marker.word'), contains(before, 'other.marker')]).toEqual([true, true]);

    await openBytes(before);
    const found = everyFinding();
    expect(found.map(({ words }) => words)).toEqual(['marker.word@example.com', 'other.marker@example.com']);
    markForRemoval(found);
    const after = await buildPdf(exportStateOf());
    expect([contains(after, 'marker.word'), contains(after, 'other.marker')]).toEqual([false, false]);
    // The other page stays as it is.
    expect((await readBack(after)).map(({ page, text }) => [page, text])).toEqual([[2, 'Nothing to hide']]);
  });

  it('holds on a page that is turned', async () => {
    await openBytes(await write('playfair-bold.ttf', [...REST, ...SECRETS], 90));
    markForRemoval(everyFinding());
    const after = await picture(await buildPdf(exportStateOf(), { redactDpi: 72 * SCALE }));
    const secret = inkOf(await picture(await write('playfair-bold.ttf', SECRETS, 90)));
    expect(secret.length).toBeGreaterThan(5000);
    expect(seenOf(secret, after, HEIGHT)).toEqual([]);
  });
});

describe('marking', () => {
  it('is one step to undo', async () => {
    await openBytes(await write('playfair-bold.ttf', SECRETS));
    markForRemoval(everyFinding());
    // One for each, and two for the one that goes over the end of a row.
    expect(elements().map(({ type }) => type)).toEqual(Array(11).fill('redact'));
    undo();
    expect(elements()).toEqual([]);
  });
});
