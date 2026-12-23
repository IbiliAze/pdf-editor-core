////////////////////////////////////////////////////////////////////////////////??PACKAGES
import { readFile } from 'node:fs/promises';
import fontkit from '@pdf-lib/fontkit';
import { decodePDFRawStream, degrees, PDFDict, PDFDocument, PDFName, PDFRawStream, rgb, type PDFPage } from 'pdf-lib';
import { beforeEach, describe, expect, it, vi } from 'vitest';
////////////////////////////////////////////////////////////////////////////////////??TEST
import { added, comparedWith, LEASE, pdf, rows, told } from '../../../test/comparedFiles';
import { freshEditor } from '../../../test/editor';
import { canvasOf, installEngine, openBytes, written } from '../../../test/engine';
import { madeElsewhere } from '../../../test/files';
import { jpegOf, photo } from '../../../test/pictures';
////////////////////////////////////////////////////////////////////////////////??CONTEXTS
import { openDocument } from '../../document';
import { exportStateOf, buildPdf } from '../../export';
////////////////////////////////////////////////////////////////////////////////?USE-CASES
import { comparison } from './comparison';
//////////////////////////////////////////////////////////////////////////////////??DOMAIN
import { notInFull } from '../domain/inWords';
////////////////////////////////////////////////////////////////////////////////////////??

type Draw = (page: PDFPage, index: number, doc: PDFDocument) => Promise<unknown> | unknown;

const [WIDE, HIGH] = [120, 80];
/** A photo, and the same one with so much more green in all of it. */
const photoOf = (green = 0): Uint8Array =>
  jpegOf(
    photo(WIDE, HIGH).map((value, i) => (i % 3 === 1 ? value + green : value)),
    WIDE,
    HIGH,
  );
const signature = (tall: number): Uint8Array => {
  const canvas = canvasOf(300, 100);
  const context = canvas.getContext('2d') as unknown as CanvasRenderingContext2D;
  context.strokeStyle = '#1a237e';
  context.lineWidth = 4;
  context.beginPath();
  context.moveTo(10, 60);
  for (let i = 1; i < 14; i += 1) context.quadraticCurveTo(i * 20, 60 + (i % 2 ? -1 : 1) * (tall - i), 10 + i * 20, 55 + (i % 5) * 4);
  context.stroke();
  return new Uint8Array(canvas.toBuffer('image/png'));
};
const picture =
  (bytes: Uint8Array, x: number, y: number, width = WIDE, height = HIGH): Draw =>
  async (page, _index, doc) =>
    page.drawImage(bytes[0] === 0x89 ? await doc.embedPng(bytes) : await doc.embedJpg(bytes), { x, y, width, height });
const fontOf = async (doc: PDFDocument, name: string) => {
  doc.registerFontkit(fontkit);
  return doc.embedFont(Uint8Array.from(await readFile(`public/fonts/${name}.ttf`)), { subset: true });
};
const bold = (doc: PDFDocument) => fontOf(doc, 'arimo-bold');
const words =
  (red: number, size = 12): Draw =>
  async (page, _index, doc) => {
    const font = await bold(doc);
    page.drawText('Paid in full', { x: 40, y: 80, size, font, color: rgb(red, 0, 0) });
  };
const page = (name: string, animal: string) => rows(LEASE.map(line => line.replace('The', `The ${name}`).replace('tenant', animal)));

beforeEach(() => {
  installEngine();
  freshEditor();
});

describe('what is on a page beside its words', () => {
  const lease = [rows(LEASE)];
  const against = async (now: Draw | undefined, before: Draw | undefined): Promise<string[]> => told(await pdf(lease, now), await pdf(lease, before));

  it('tells another photo, and one that has another tone all over', async () => {
    expect(await against(picture(photoOf(), 250, 40), picture(photoOf(), 250, 40))).toEqual([]);
    expect(await against(picture(photoOf(25), 250, 40), picture(photoOf(), 250, 40))).toEqual([
      'Page 1: A picture or drawing looks different at the bottom right',
    ]);
  });

  it('tells a signature that was put in, is another one, or stands elsewhere', async () => {
    const [own, other] = [picture(signature(45), 40, 60, 90, 30), picture(signature(25), 40, 60, 90, 30)];
    expect(await against(own, undefined)).toEqual(['Page 1: A picture or drawing was put in at the bottom left']);
    expect(await against(own, other)).toEqual(['Page 1: A picture or drawing looks different at the bottom left']);
    expect(await against(picture(signature(45), 200, 60, 90, 30), own)).toEqual([
      'Page 1: A picture or drawing was taken out at the bottom left',
      'Page 1: A picture or drawing was put in at the bottom',
    ]);
  });

  it('tells a bar of a chart that is a little higher, a thin line, and a tick in a box', async () => {
    const bars =
      (tall: number): Draw =>
      sheet =>
        [30, 50, tall].map((height, i) => sheet.drawRectangle({ x: 220 + i * 40, y: 40, width: 25, height, color: rgb(0.2, 0.4, 0.7) }));
    expect(await against(bars(62), bars(60))).toEqual(['Page 1: A picture or drawing looks different on the right']);
    expect(await against(sheet => sheet.drawLine({ start: { x: 40, y: 120 }, end: { x: 360, y: 120 }, thickness: 0.5 }), undefined)).toEqual([
      'Page 1: A picture or drawing was put in in the middle',
    ]);
    const box: Draw = sheet => sheet.drawRectangle({ x: 40, y: 100, width: 10, height: 10, borderWidth: 0.7, borderColor: rgb(0, 0, 0) });
    const ticked: Draw = async (sheet, i, doc) => {
      await box(sheet, i, doc);
      sheet.drawSvgPath('M 0 5 L 3 8 L 8 0', { x: 41, y: 110, borderWidth: 1.2, borderColor: rgb(0, 0, 0) });
    };
    expect(await against(ticked, box)).toEqual(['Page 1: A picture or drawing looks different on the left']);
  });

  it('tells words that have another colour or another size', async () => {
    expect(await against(words(0.8), words(0))).toEqual(['Page 1: “Paid in full” has another colour']);
    expect(await against(words(0, 14), words(0))).toEqual(['Page 1: “Paid in full” is set in another size']);
  });
});

describe('words that are on another page now, or parted at the end of a row', () => {
  type Text = [text: string, x: number, y: number, look?: 'red' | 'struck' | 'marked' | 'large'];
  const set = (pages: Text[][]) =>
    pdf(
      pages.map(() => []),
      async (page, i, doc) => {
        const font = await bold(doc);
        for (const [text, x, y, look] of pages[i]) {
          const size = look === 'large' ? 14 : 12;
          const width = font.widthOfTextAtSize(text, size);
          if (look === 'marked') page.drawRectangle({ x: x - 1, y: y - 3, width: width + 2, height: 14, color: rgb(1, 0.9, 0.2) });
          page.drawText(text, { x, y, size, font, color: rgb(look === 'red' ? 0.9 : 0, 0, 0) });
          if (look === 'struck') page.drawLine({ start: { x, y: y + 4 }, end: { x: x + width, y: y + 4 }, thickness: 1 });
        }
      },
    );
  const LAST = 'Smoking is forbidden.';
  const first = LEASE.map((text, i): Text => [text, 40, 250 - i * 18]);
  const second = ['Bicycles stand in the yard.', 'Dogs are kept on a lead.', 'The keys are given back.', 'The stairs are swept.'].map((text, i): Text => [
    text,
    40,
    200 - i * 18,
  ]);
  const before = () => set([[...first, [LAST, 40, 178]], second]);
  const now = (look?: Text[3]) => set([first, [[LAST, 40, 250, look], ...second]]);

  it('are told when they look otherwise, once, and not when they do not', async () => {
    expect(await told(await now(), await before())).toEqual([]);
    expect(await told(await now('red'), await before())).toEqual([`Page 2: “${LAST.slice(0, -1)}” has another colour`]);
    expect(await told(await now('struck'), await before())).toEqual([`Page 2: “${LAST.slice(0, -1)}” was crossed out or underlined`]);
    expect(await told(await now('marked'), await before())).toEqual([`Page 2: “${LAST.slice(0, -1)}” has another colour behind it`]);
    expect(await told(await now('large'), await before())).toEqual([`Page 2: “${LAST.slice(0, -1)}” is set in another size`]);
    const days = (look?: Text[3]) => set([first, [['Within', 40, 250], ['30', 82, 250, look], ['days.', 100, 250], ...second]]);
    const daysBefore = await set([[...first, ['Within', 40, 178], ['30', 82, 178], ['days.', 100, 178]], second]);
    expect(await told(await days(), daysBefore)).toEqual([]);
    expect(await told(await days('struck'), daysBefore)).toEqual(['Page 2: “30” was crossed out or underlined']);
    // The other way round it is the page before that has it.
    expect(await told(await before(), await now('struck'))).toEqual([`Page 1: “${LAST.slice(0, -1)}” is no longer crossed out or underlined`]);
  });

  it('are not told by the colour behind them when they stand on something larger, which is told itself', async () => {
    const panel = await set([first, [[LAST, 40, 250], ...second]]).then(async bytes => {
      const doc = await PDFDocument.load(bytes);
      const page = doc.getPage(1);
      page.node.normalizedEntries().Contents?.insert(0, doc.context.register(doc.context.flateStream('q 1 0.9 0.6 rg 20 215 340 75 re f Q')));
      return doc.save();
    });
    expect(await told(panel, await before())).toEqual(['Page 2: A picture or drawing was put in at the top']);
  });

  it('are told also when one of them ends its row in the middle', async () => {
    const parted = (look?: Text[3]) =>
      set([
        [
          ['The rent is paid with-', 40, 250],
          ['in', 40, 232, look],
          ['thirty days.', 60, 232],
        ],
      ]);
    const whole = await set([[['The rent is paid within thirty days.', 40, 250]]]);
    expect(await told(await parted(), whole)).toEqual([]);
    expect(await told(await parted('red'), whole)).toEqual(['Page 1: “within” has another colour']);
  });
});

describe('words that are told by what was remembered of them', () => {
  type Row = [text: string, x: number, y: number];
  const set = (pages: Row[][], { size = 12, turned = 0, name = 'tinos-regular', more }: { size?: number; turned?: number; name?: string; more?: Draw } = {}) =>
    pdf(
      pages.map(() => []),
      async (page, i, doc) => {
        const font = await fontOf(doc, name);
        for (const [text, x, y] of pages[i]) page.drawText(text, { x, y, size, font });
        await more?.(page, i, doc);
        page.setRotation(degrees(turned));
      },
    );

  it('are the same with a thin hyphen at the end of the row as without it', async () => {
    // Where in a point of the picture the hyphen falls says how dark it is.
    for (const at of [0, 0.2, 0.4, 0.6, 0.8]) {
      const parted = await set(
        [
          [
            ['The rent is paid with-', 40, 250 + at],
            ['in thirty days, and the gar-', 40, 232 + at],
            ['den is kept in order.', 40, 214 + at],
          ],
        ],
        { size: 8 },
      );
      const whole = await set([[['The rent is paid within thirty days, and the garden is kept in order.', 40, 250]]], { size: 8 });
      expect(await told(parted, whole), `${at}`).toEqual([]);
      expect(await told(whole, parted), `${at}`).toEqual([]);
    }
  });

  it('have no other colour when a thin letter falls otherwise on the points of the picture', async () => {
    const IN_FULL = 'here in full.';
    for (const [name, size, one, two] of [
      ['tinos-regular', 7, 'il', 'legal'],
      ['tinos-regular', 8, 'stil', 'l'],
      ['tinos-regular', 9, 'Apr', 'il'],
      ['arimo-regular', 9, 'stil', 'l'],
      ['lato-regular', 7, 'stil', 'l'],
    ] as const) {
      const whole = await set([[[`The words that are ${one}${two} ${IN_FULL}`, 40, 250]]], { size, name });
      for (const at of [0, 0.17, 0.33, 0.5]) {
        const parted = await set(
          [
            [
              [`The words that are ${one}-`, 40 + at, 250 + at],
              [`${two} ${IN_FULL}`, 40 + at, 232 + at],
            ],
          ],
          { size, name },
        );
        expect(await told(parted, whole), `${name} ${one}-${two} ${at}`).toEqual([]);
      }
    }
  });

  it('are told in grey, in all of their parts', async () => {
    const parted = (grey: number) =>
      set([[['Here in full are', 40, 250]]], {
        size: 9,
        more: async (page, _i, doc) => {
          const font = await fontOf(doc, 'tinos-regular');
          const at = 40 + font.widthOfTextAtSize('Here in full are ', 9);
          for (const [text, x, y] of [
            ['stil-', at, 250],
            ['l', 40, 232],
          ] as const)
            page.drawText(text, { x, y, size: 9, font, color: rgb(grey, grey, grey) });
          page.drawText('the same words.', { x: 46, y: 232, size: 9, font });
        },
      });
    const whole = await set([[['Here in full are still the same words.', 40, 250]]], { size: 9 });
    expect(await told(await parted(0), whole)).toEqual([]);
    expect(await told(await parted(0.6), whole)).toEqual(['Page 1: “still” has another colour']);
  });

  it('are not of another type when they ran on to another page of a file whose pages lie another way', async () => {
    const LATER = ['Bicycles stand in the yard.', 'Dogs are kept on a lead.', 'The keys are given back.', 'The stairs are swept.'];
    const rowsAt = (texts: readonly string[], top: number): Row[] => texts.map((text, i) => [text, 40, top - i * 18]);
    const [first, second] = [rowsAt(LEASE, 250), rowsAt(LATER, 200)];
    const LAST = 'Smoking is forbidden in the house.';
    const now = await set([first, [[LAST, 40, 250], ...second]]);
    const before = (turned: number) => set([[...first, [LAST, 40, 178]], second], { turned });
    expect(await told(now, await before(0))).toEqual([]);
    for (const turned of [90, 180, 270]) {
      const lines = await told(now, await before(turned));
      expect(
        lines.filter(line => !line.includes('The page was turned')),
        `${turned}`,
      ).toEqual([]);
      expect(lines).toHaveLength(2);
    }
    // And a line through words that lie on their side is one along them.
    const struck: Draw = (page, i) => i === 1 && page.drawLine({ start: { x: 40, y: 254 }, end: { x: 220, y: 254 }, thickness: 1 });
    const LINED = `Page 2: “${LAST.slice(0, -1)}” was crossed out or underlined`;
    expect(await told(await set([first, [[LAST, 40, 250], ...second]], { more: struck, turned: 90 }), await before(90))).toEqual([LINED]);
  });
});

describe('one letter or two', () => {
  const SHORT = ['Part I', 'Part II', '1 Rent', 'Part Z', 'Point 11', 'Class E'];
  const LATER = ['Bicycles stand in the yard.', 'Dogs are kept on a lead.', 'The keys are given back.', 'The stairs are swept.'];
  /** The headings at the end of the first page or on top of the second, a little further to the right and up, with a thin line on their last words. */
  const set = async (name: string, { at = 0, line, isLater = false }: { at?: number; line?: number; isLater?: boolean } = {}) =>
    pdf([rows(LEASE), rows(LATER, 40, 72)], async (page, i, doc) => {
      if (i !== (isLater ? 1 : 0)) return;
      const font = await fontOf(doc, name);
      for (const [n, text] of SHORT.entries()) {
        const [x, y] = [40 + (n % 3) * 90 + at, 120 - Math.floor(n / 3) * 24 + at];
        page.drawText(text, { x, y, size: 12, font });
        if (line === undefined) continue;
        const from = x + font.widthOfTextAtSize(text.slice(0, text.lastIndexOf(' ') + 1), 12);
        page.drawLine({ start: { x: from, y: y + line }, end: { x: x + font.widthOfTextAtSize(text, 12), y: y + line }, thickness: 0.6 });
      }
    });

  it.each([
    ['tinos-regular', 'arimo-regular'],
    ['tinos-bold', 'arimo-bold'],
    ['merriweather-regular', 'lato-regular'],
    ['cousine-regular', 'arimo-regular'],
  ])('have no line through them because they are set in another type, with feet or without: %s and %s', async (one, other) => {
    for (const at of [0, 0.33]) {
      for (const isLater of [false, true]) {
        const [now, before] = [await set(one, { at, isLater }), await set(other)];
        for (const lines of [await told(now, before), await told(before, now)]) {
          expect(lines.join(), `${at} ${isLater}`).toContain('another type');
          expect(
            lines.filter(line => line.includes('crossed out')),
            `${at} ${isLater}`,
          ).toEqual([]);
        }
      }
    }
  });

  const TINY = ['I', 'l', 'i', 'L', 'II', 'it', 'a', 'E'];
  const lettersOf = (texts: readonly string[], name: string, size: number, { x = 0, y = 0, grey = 0 } = {}) =>
    pdf([rows(LEASE)], async (page, _i, doc) => {
      const font = await fontOf(doc, name);
      for (const [n, text] of texts.entries()) page.drawText(text, { x: 40 + n * 36 + x, y: 120 + y, size, font, color: rgb(grey, grey, grey) });
    });

  it.each(['tinos-regular', 'arimo-regular', 'lato-regular'].flatMap(name => [7, 8, 9, 12].map(size => [name, size] as const)))(
    'are the same a part of a point further to the right or up: %s, %d points',
    async (name, size) => {
      const before = await lettersOf(TINY, name, size);
      for (const by of [0.17, 0.33, 0.5])
        for (const moved of [{ x: by }, { y: by }, { x: by, y: by }])
          expect(await told(await lettersOf(TINY, name, size, moved), before), JSON.stringify(moved)).toEqual([]);
    },
  );

  const REGULAR = ['tinos-regular', 'arimo-regular'];

  it.each(REGULAR.flatMap(name => [0, 0.33].map(x => [name, x] as const)))(
    'are told in grey, and as another letter: %s, %d points further to the right',
    async (name, x) => {
      const before = await lettersOf(TINY, name, 12);
      const grey = (await told(await lettersOf(TINY, name, 12, { x, grey: 0.5 }), before)).join();
      expect(grey).toContain(`“${TINY.join(' ')}” has another colour`);
      for (const [letter, other] of [
        ['o', 'a'],
        ['l', 'I'],
      ]) {
        const lines = await told(await lettersOf([letter], name, 12, { x }), await lettersOf([other], name, 12));
        expect(lines, letter).toEqual([`Page 1: “${other}” became “${letter}”`]);
      }
    },
  );

  it('are told with another shape under the same text', async () => {
    /** The same file, in which one letter is said to be another. */
    const readAs = async (bytes: Uint8Array, letter: string, other: string): Promise<Uint8Array> => {
      const doc = await PDFDocument.load(bytes);
      const codeOf = (text: string): string => `<${text.charCodeAt(0).toString(16).toUpperCase().padStart(4, '0')}>`;
      for (const [ref, object] of doc.context.enumerateIndirectObjects()) {
        if (!(object instanceof PDFRawStream)) continue;
        const text = Buffer.from(decodePDFRawStream(object).decode()).toString('latin1');
        if (text.includes('beginbfchar')) doc.context.assign(ref, doc.context.flateStream(text.replaceAll(` ${codeOf(letter)}`, ` ${codeOf(other)}`)));
      }
      return doc.save();
    };
    // As small as it is drawn here, that is seen of letters as unlike as these, and not of an o that is called an a.
    for (const x of [0, 0.33]) {
      const now = await readAs(await lettersOf(['O'], 'tinos-regular', 12, { x }), 'O', 'C');
      expect(await told(now, await lettersOf(['C'], 'tinos-regular', 12)), `${x}`).toEqual(['Page 1: “C” is drawn in another way, as in another type']);
    }
  });

  it.each(REGULAR.flatMap(name => [3.1, 4, -1.2].map(line => [name, line] as const)))(
    'are told with a thin line through them or under them, wherever in a point of the picture it falls: %s, %d points up',
    async (name, line) => {
      const before = await set(name);
      for (const at of [0, 0.17]) {
        for (const isLater of [false, true]) {
          const lines = await told(await set(name, { at, line, isLater }), before);
          const struck = lines.filter(said => said.endsWith('was crossed out or underlined')).join();
          // One that lies on the middle bar of an E draws nothing that was not there.
          for (const word of ['“I”', '“II”', 'Rent', '“Z”', '11”']) expect(struck, `${at} ${isLater}`).toContain(word);
        }
      }
    },
  );
});

describe('a mark that stands alone in its cell', () => {
  it('is told when it has another colour', async () => {
    const table =
      (red: number): Draw =>
      async (page, _index, doc) => {
        const font = await bold(doc);
        for (const [text, x, y] of [
          ['Rent', 40, 80],
          ['Water', 40, 62],
          ['+', 200, 80],
          ['+', 200, 62],
        ] as const)
          page.drawText(text, { x, y, size: 12, font, color: rgb(y === 62 && text === '+' ? red : 0, 0, 0) });
      };
    expect(await told(await pdf([rows(LEASE)], table(0.9)), await pdf([rows(LEASE)], table(0)))).toEqual(['Page 1: “+” has another colour']);
  });
});

describe('a page whose text is on other pages of the other PDF', () => {
  const LATER = ['Bicycles stand in the yard.', 'Dogs are kept on a lead.', 'The keys are given back.', 'The stairs are swept.'];
  const [one, two] = [page('first', 'cat'), page('second', 'dog')];
  const before = () => pdf([[...one, ...rows(LATER, 40, 170)], two]);

  const RUN_ON = 'Page 2: No page of the other PDF belongs beside this one. Its text is in the other PDF as well, on other pages.';

  it('says so, and also when something is drawn on it that could not be compared', async () => {
    expect(await told(await pdf([one, rows(LATER), two]), await before())).toEqual([RUN_ON]);
    const drawn = await pdf(
      [one, rows(LATER), two],
      (page, i) => i === 1 && page.drawRectangle({ x: 200, y: 60, width: 60, height: 40, color: rgb(0.1, 0.4, 0.8) }),
    );
    expect(await told(drawn, await before())).toEqual([`${RUN_ON} What else is drawn on it was not compared.`]);
    expect(notInFull(comparison.get().notes)).toBe(1);
  });

  it('says so when it could not be drawn, and says nothing of what a redaction left on it', async () => {
    const now = await pdf(
      [one, rows(LATER), two],
      (page, i) => i === 1 && page.drawRectangle({ x: 200, y: 60, width: 60, height: 40, color: rgb(0.1, 0.4, 0.8) }),
    );
    await openBytes(now);
    added({ type: 'redact', x: 198, y: openDocument.get().pages[1].height - 102, w: 64, h: 44, pageId: openDocument.get().pages[1].id });
    expect(await comparedWith(await before())).toEqual(['Page 2: This place is redacted in the open PDF and was not compared', RUN_ON]);

    await openBytes(now);
    const { pdfjs } = Object.values(openDocument.get().sources)[0];
    const second = await pdfjs.getPage(2);
    vi.spyOn(second, 'render').mockImplementation(() => {
      throw new Error('no picture');
    });
    expect(await comparedWith(await before())).toEqual([RUN_ON, 'Page 2: This page could not be drawn in the later PDF, so only its words were compared.']);
  });
});

describe('a page as a whole', () => {
  const sized = (size: number, title = 14) =>
    pdf([[['Lease of the house', 40, 270, title], ...rows(LEASE).map(([text, x, y]): [string, number, number, number] => [text, x, y - 20, size])]]);

  it('is said once to be set in another size, and a heading apart from it', async () => {
    const all = 'Page 1: The words of this page are set in another size';
    expect(await told(await sized(10), await sized(12))).toEqual([all]);
    expect(await told(await sized(10, 18), await sized(12))).toEqual([all, 'Page 1: “Lease of the house” is set in another size']);
    expect(await told(await sized(12, 18), await sized(12))).toEqual(['Page 1: “Lease of the house” is set in another size']);
  });

  describe('has no short word called crossed out', () => {
    const SHORT = ['of the for 44 it to be or 7 if', 'on 12 at in as of an we so the', 'to 30 of it he is by no up for'];
    const set = (size: number, by = 0, isLast = false) =>
      pdf([[], []], async (page, i, doc) => {
        const font = await bold(doc);
        for (const [n, text] of SHORT.entries()) if (i === (isLast ? 1 : 0)) page.drawText(text, { x: 40 + by * n, y: 250 - 25 * n + by, size, font });
        page.drawText(`This is page ${i + 1}, and it stays.`, { x: 40, y: 60, size, font });
      });

    it.each([8.5, 9, 10, 11, 13])('that is only set in another size: %d points', async size => {
      expect((await told(await set(size), await set(12))).join()).not.toContain('crossed out');
    });

    it.each([0.17, 0.31, 0.45])('that only stands elsewhere: %d points further', async by => {
      expect(await told(await set(9, by), await set(9))).toEqual([]);
      expect((await told(await set(9, by, true), await set(9))).join()).not.toContain('crossed out');
    });
  });

  it('is told when its paper has another size, or lies another way, and its words are compared all the same', async () => {
    const [before, wide, turned] = await Promise.all([
      pdf([rows(LEASE)]),
      pdf([rows(LEASE)], page => page.setSize(500, 300)),
      pdf([rows(LEASE.map(line => line.replace('30', '60')))], page => page.setRotation(degrees(90))),
    ]);
    expect(await told(wide, before)).toEqual(['Page 1: The page has another size: 141 × 106 mm became 176 × 106 mm']);
    expect(await told(turned, before)).toEqual(['Page 1: The page was turned by a quarter to the right', 'Page 1: “30 days” became “60 days”']);
    expect(await told(before, turned)).toEqual(['Page 1: The page was turned by a quarter to the left', 'Page 1: “60 days” became “30 days”']);
  });

  it('has a line put through some words, or no longer', async () => {
    const struck = await pdf([rows(LEASE)], page => page.drawLine({ start: { x: 40, y: 254 }, end: { x: 110, y: 254 }, thickness: 1 }));
    const plain = await pdf([rows(LEASE)]);
    const [now, ...rest] = await told(struck, plain);
    expect(now).toMatch(/^Page 1: “The tenant.*” was crossed out or underlined$/);
    expect(rest).toEqual([]);
    expect((await told(plain, struck))[0]).toMatch(/is no longer crossed out or underlined$/);
  });
});

describe('a line that was edited here', () => {
  it('tells what somebody sees, and not the old words that the file still has under them', async () => {
    const bytes = await pdf([rows(LEASE)]);
    await openBytes(bytes);
    await openDocument.get().ensurePageText(openDocument.get().pages[0].id);
    const line = Object.values(exportStateOf().linesById).find(({ text }) => text.includes('landlord'));
    added({ type: 'edit', lineId: line?.id, text: line?.text.replace('not ', ''), bg: '#ffffff', color: '#000000' });
    expect(await comparedWith(bytes)).toEqual(['Page 1: “not” was taken out of “landlord shall not be liable”']);
    const saved = await buildPdf(exportStateOf(), {});
    expect(await told(bytes, saved)).toEqual(['Page 1: “not” was put into “landlord shall not be liable”']);
  });

  it('tells it also when its page was not read yet, as in a document that was opened again', async () => {
    const bytes = await pdf([rows(['Nothing here']), rows(LEASE)]);
    await openBytes(bytes);
    const line = Object.values(exportStateOf().linesById).find(({ text }) => text.includes('landlord'));
    openDocument.set({
      pageText: {},
      elements: [
        {
          id: 900,
          pageId: openDocument.get().pages[1].id,
          type: 'edit',
          lineId: line?.id,
          text: line?.text.replace('not ', ''),
          bg: '#ffffff',
          color: '#000000',
        } as never,
      ],
    });
    expect(await comparedWith(bytes)).toEqual(['Page 2: “not” was taken out of “landlord shall not be liable”']);
  });
});

describe('a page with a redaction', () => {
  const REDACTED = 'Page 1: This place is redacted in the open PDF and was not compared';
  // Narrow and wide letters, so that a place that is only estimated is off.
  const texts = ['1. Willow, illicit filling: 11 mm', ...LEASE, '2. WWW ill-fit W1 i2 W3'];

  it('says nothing of what is the same beside it', async () => {
    const bytes = await pdf([rows(texts)]);
    await openBytes(bytes);
    added({ type: 'redact', x: 62, y: 56, w: 110, h: 14 });
    expect(await comparedWith(bytes)).toEqual([REDACTED]);
    expect(await comparedWith(await pdf([rows(texts.map(text => text.replace('trade', 'bread')))]))).toEqual([REDACTED, 'Page 1: “bread” became “trade”']);
  });

  describe('is written as a picture, and', () => {
    const WORDS = ['4. Costs', ...'0123456789', 'landlord', 'ill', ...'kmaF'];
    const KINDS: [name: string, size: number][] = [
      ['arimo-bold', 14],
      ['tinos-bold', 14],
      ['tinos-bold', 10],
      ['arimo-regular', 8],
    ];
    const MOVED = [{ x: 0.33 }, { x: 0.17, y: 0.5 }, { y: -20.3 }];
    interface Look {
      x?: number;
      y?: number;
      grey?: number;
      line?: number;
      /** What is drawn beside the words. */
      photo?: Uint8Array;
      hasRule?: boolean;
      hasShapes?: boolean;
    }
    /** Headings and digits, a photo, a full and an empty frame and a thin rule, so far to the right and up from where they were. */
    const sheet = ([name, size]: [string, number], { x = 0, y = 0, grey = 0, line, photo = photoOf(), hasRule = true, hasShapes = true }: Look = {}) =>
      pdf([rows(LEASE, 40, 270)], async (page, i, doc) => {
        const font = await fontOf(doc, name);
        let at = 40 + x;
        for (const text of WORDS) {
          const wide = font.widthOfTextAtSize(text, size);
          page.drawText(text, { x: at, y: 170 + y, size, font, color: rgb(grey, grey, grey) });
          if (line !== undefined) page.drawLine({ start: { x: at, y: 170 + y + line }, end: { x: at + wide, y: 170 + y + line }, thickness: 0.7 });
          at += wide + 7;
        }
        if (!hasShapes) return;
        await picture(photo, 40 + x, 50 + y, 90, 60)(page, i, doc);
        page.drawRectangle({ x: 150 + x, y: 50 + y, width: 40, height: 60, color: rgb(0.2, 0.4, 0.7) });
        page.drawRectangle({ x: 210 + x, y: 50 + y, width: 40, height: 60, borderWidth: 0.5, borderColor: rgb(0, 0, 0) });
        if (hasRule) page.drawLine({ start: { x: 40 + x, y: 140 + y }, end: { x: 270 + x, y: 140 + y }, thickness: 0.5 });
      });
    const redactedAgainst = async (now: Uint8Array, before: Uint8Array): Promise<string[]> => {
      await openBytes(now);
      const { height } = openDocument.get().pages[0];
      added({ type: 'redact', x: 62, y: height - 282, w: 110, h: 14 });
      return comparedWith(before);
    };

    it.each(KINDS.flatMap(([name, size]) => MOVED.map(moved => [name, size, moved] as const)))(
      'has the same words as the other file, wherever in a point of the picture they fall: %s, %d points, %j',
      async (name, size, moved) => {
        const before = await sheet([name, size], { hasShapes: false });
        expect(await redactedAgainst(await sheet([name, size], { hasShapes: false, ...moved }), before)).toEqual([REDACTED]);
      },
    );

    it.each([{}, ...MOVED])('has the same photo, shapes and thin lines as the other file, wherever in a point of the picture they fall: %j', async moved => {
      const [kind] = KINDS;
      expect(await redactedAgainst(await sheet(kind, moved), await sheet(kind))).toEqual([REDACTED]);
    });

    describe.each([KINDS[0], KINDS[3]])('is told to have, in %s of %d points,', (...kind) => {
      const saidOf = async (look: Look, own = kind) =>
        (await redactedAgainst(await sheet(own, { x: 0.17, y: 0.33, ...look }), await sheet(kind))).filter(line => line !== REDACTED);

      it('another colour', async () => {
        expect(await saidOf({ grey: 0.5 })).toEqual([`Page 1: “${WORDS.join(' ')}” has another colour`]);
      });

      it('a line through its words', async () => {
        const struck = (await saidOf({ line: 0.3 * kind[1] })).filter(line => line.endsWith('was crossed out or underlined')).join();
        for (const word of ['Costs', 'landlord']) expect(struck).toContain(word);
      });

      it('another type', async () => {
        const type = (await saidOf({}, ['cousine-regular', kind[1]])).filter(line => line.endsWith('is drawn in another way, as in another type')).join();
        for (const word of ['Costs', 'landlord']) expect(type).toContain(word);
      });

      it('another photo', async () => {
        expect(await saidOf({ photo: photoOf(25) })).toHaveLength(1);
      });

      it('one line less', async () => {
        expect(await saidOf({ hasRule: false })).toHaveLength(1);
      });
    });
  });

  it('is compared with what was written over the redaction, which somebody sees', async () => {
    const bytes = await pdf([rows(texts)]);
    await openBytes(bytes);
    const font = { family: 'Arimo', bold: false, italic: false };
    added({ type: 'redact', x: 62, y: 56, w: 110, h: 14 }, { type: 'text', x: 64, y: 57, w: 100, h: 12, text: 'Withheld', size: 9, color: '#ffffff', font });
    const lines = await comparedWith(bytes);
    expect(lines.join()).toContain('Withheld');
    expect(lines.join()).toContain('redacted');
    expect(lines.join()).not.toMatch(/tenant pays/);
  });

  it('does not quote it between two words beside it that have another colour', async () => {
    const parts = ['Alice ', 'Smith', ' paid in full'];
    const at = [0, 0, 0];
    const written = (red: number) =>
      pdf([rows(texts)], async (page, _index, doc) => {
        const font = await bold(doc);
        for (const n of [1, 2]) at[n] = at[n - 1] + font.widthOfTextAtSize(parts[n - 1], 12);
        page.drawText(parts.join(''), { x: 40, y: 80, size: 12, font, color: rgb(red, 0, 0) });
      });
    await openBytes(await written(0.9));
    const { height } = openDocument.get().pages[0];
    added({ type: 'redact', x: 39 + at[1], y: height - 91, w: at[2] - at[1] + 1.5, h: 15 });
    const lines = await comparedWith(await written(0));
    // Read the other way round, it is the other file that is quoted.
    expect(JSON.stringify(comparison.get().changes)).not.toContain('Smith');
    expect(lines.toSorted()).toEqual([REDACTED, 'Page 1: “Alice” has another colour', 'Page 1: “paid in full” has another colour'].toSorted());
  });

  it('says that a picture is redacted, and not how the one in the other file looks', async () => {
    const bytes = await pdf([rows(texts)], page => page.drawRectangle({ x: 200, y: 60, width: 60, height: 40, color: rgb(0.1, 0.4, 0.8) }));
    await openBytes(bytes);
    const { height } = openDocument.get().pages[0];
    added({ type: 'redact', x: 198, y: height - 102, w: 64, h: 44 });
    expect(await comparedWith(bytes)).toEqual([REDACTED]);
  });

  it('is compared with the whole of a word that reaches from over the redaction to beside it', async () => {
    const bytes = await pdf([rows(texts)]);
    await openBytes(bytes);
    const font = { family: 'Arimo', bold: false, italic: false };
    added({ type: 'redact', x: 62, y: 56, w: 110, h: 14 }, { type: 'text', x: 145, y: 57, w: 100, h: 12, text: 'Withheld', size: 9, color: '#000000', font });
    const words = (await comparedWith(bytes)).join();
    expect(words).toContain('“Withheld”');
  });

  it('says nothing either when the page was turned and cut to a part of it', async () => {
    const bytes = await pdf([rows(texts)], page => page.setRotation(degrees(90)));
    await openBytes(bytes);
    openDocument.set(({ pages }) => ({ pages: pages.map(own => ({ ...own, crop: { x: 0, y: 20, w: 300, h: 350 } })) }));
    added({ type: 'redact', x: 210, y: 60, w: 34, h: 120 });
    const cut = await buildPdf({ ...exportStateOf(), elements: [] }, {});
    expect(await comparedWith(cut)).toEqual([REDACTED]);
  });
});

describe('pages', () => {
  const [a, b, c, d] = [page('first', 'cat'), page('second', 'dog'), page('third', 'cow'), page('fourth', 'hen')];

  it('puts each beside its own, also when they are all much alike', async () => {
    expect(await told(await pdf([a, c, d, b]), await pdf([a, b, c, d]))).toEqual(['Page 4: This page was moved: it was page 2 and is page 4']);
    expect(await told(await pdf([a, c]), await pdf([a, b, c]))).toEqual(['Page 2 of the earlier PDF: This page was taken out']);
    expect(await told(await pdf([a, [], b]), await pdf([a, b]))).toEqual(['Page 2: This page was put in']);
    expect(await told(await pdf([[], []]), await pdf([[], []]))).toEqual([]);
  });

  it('does not hold two against each other that have nothing in common', async () => {
    const report = rows([
      'Quarterly report of a company in the north.',
      'Revenue grew by nine percent, more than before.',
      'Costs fell, and the outlook is good for spring.',
    ]);
    expect(await told(await pdf([a]), await pdf([report]))).toEqual(['Page 1: This page was put in', 'Page 1 of the earlier PDF: This page was taken out']);
  });

  it('says so when the font of a page does not tell its letters, and compares it as a picture', async () => {
    const garbled = async (texts: readonly string[]): Promise<Uint8Array> => {
      const doc = await written([{ lines: rows(texts) }], { wholeFont: true });
      await doc.flush();
      for (const [, object] of doc.context.enumerateIndirectObjects()) if (object instanceof PDFDict) object.delete(PDFName.of('ToUnicode'));
      return doc.save();
    };
    const lines = await told(await pdf([rows(LEASE)]), await garbled(LEASE.map(line => line.replace('30', '80'))));
    expect(lines).toEqual([
      'Page 1: The page looks different at the top',
      'Page 1: The text of this page cannot be read in the earlier PDF, because its font does not say which letters it has. The page was compared as a picture only.',
    ]);
  });
});

describe('tables that other programs wrote', () => {
  it.each(['table-chrome', 'table-typst', 'table-quartz', 'letter-chrome'] as const)(
    'says nothing of %s against itself, and finds one figure that was covered',
    async name => {
      const bytes = await madeElsewhere(name);
      expect(await told(bytes, bytes)).toEqual([]);
      await openDocument.get().ensurePageText(openDocument.get().pages[0].id);
      const lines = Object.values(exportStateOf().linesById);
      const line = lines.filter(({ text }) => /\d/.test(text)).at(-1) ?? lines[lines.length - 1];
      added({ type: 'whiteout', x: line.x - 1, y: line.top, w: line.width + 2, h: line.height + 1, color: '#ffffff' });
      const [first, ...rest] = await comparedWith(bytes);
      expect(first).toContain(line.text.trim().split(/\s+/).at(-1));
      expect(rest).toEqual([]);
    },
  );
});
