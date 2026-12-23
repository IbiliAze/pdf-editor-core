////////////////////////////////////////////////////////////////////////////////////??TEST
import { editorWith } from '../../../test/editor';
import { installEngine, openBytes } from '../../../test/engine';
import { engineThatKnows, greyPictureOf, inkOn, scanned, type Sheet } from '../../../test/scans';
////////////////////////////////////////////////////////////////////////////////??CONTEXTS
import { openDocument } from '../../document';
import { exportStateOf } from '../../export/application/exportState';
import { buildPdf } from '../../export/infrastructure/buildPdf';
import { boxesForRange } from '../../search/application/find';
////////////////////////////////////////////////////////////////////////////////?USE-CASES
import { readWith, recognise } from '../application/recognise';
////////////////////////////////////////////////////////////////////////////////////////??

const LINES = [
  'Kowalski wrote to jane.doe@example.com on Friday about the heron',
  'waffles beside fluffy fjords, where quizzical judges adjusted maps',
  'incomprehensibilities of jurisprudence follow; ring 020 7946 0958',
];
const SHEET: Sheet = { size: [500, 340], lines: LINES.map((text, i) => [text, 60, 160 + i * 15]) };
const FINE = 3;

beforeEach(() => {
  installEngine();
  editorWith();
});
afterEach(() => readWith());

/** The lines of a scan that was recognised, downloaded, and opened again: its words are now text of the file. */
const openedAgain = async (sheet: Sheet) => {
  await openBytes(await scanned([sheet]));
  readWith(async () => engineThatKnows([sheet]));
  await recognise([openDocument.get().pages[0].id], 'eng');
  await openBytes(await buildPdf(exportStateOf()));
  const { pages, pageText } = openDocument.get();
  return pageText[pages[0].id].lines;
};

/** Where on the page each word is dark, in points. */
const inkOf = (sheet: Sheet) => {
  const { width, height, grey } = greyPictureOf(sheet, FINE);
  const [w, h] = sheet.size!;
  const angle = (((sheet.turn ?? 0) + (sheet.lean ?? 0)) * Math.PI) / 180;
  const words = inkOn(sheet)
    .flat()
    .map(ink => ({ ...ink, dark: [] as [number, number][] }));
  for (let y = 0; y < height; y += 1)
    for (let x = 0; x < width; x += 1) {
      if (grey[y * width + x] > 140) continue;
      const [dx, dy] = [(x + 0.5 - width / 2) / FINE, (y + 0.5 - height / 2) / FINE];
      const [u, v] = [dx * Math.cos(angle) + dy * Math.sin(angle) + w / 2, dy * Math.cos(angle) - dx * Math.sin(angle) + h / 2];
      words
        .find(({ left, right, top, bottom }) => u >= left - 0.4 && u <= right + 0.4 && v >= top - 0.4 && v <= bottom + 0.4)
        ?.dark.push([(x + 0.5) / FINE, (y + 0.5) / FINE]);
    }
  return words;
};

describe('a file with recognised words that is opened again', () => {
  it.each<[string, Partial<Sheet>]>([
    ['straight', {}],
    ['leaning a little', { lean: 0.4 }],
    ['leaning', { lean: 1.7 }],
    ['leaning the other way', { lean: -3.2 }],
    ['leaning more than anybody puts it', { lean: 7 }],
    ['on its side, and leaning', { turn: 90, lean: 2 }],
    ['leaning, on a page with a larger unit', { lean: 1.7, unit: 2 }],
  ])('has each of them covered whole when it is redacted: %s', async (_, how) => {
    const sheet = { ...SHEET, ...how };
    const lines = await openedAgain(sheet);
    // A search for two words finds them where they stand side by side.
    expect(lines.map(({ text }) => text.trim())).toEqual(LINES);
    for (const { text, dark } of inkOf(sheet)) {
      const line = lines.find(one => ` ${one.text} `.includes(` ${text} `))!;
      const from = line.text.indexOf(text);
      const { cover } = boxesForRange(line, from, from + text.length);
      expect(dark.length).toBeGreaterThan(20);
      expect([text, dark.filter(([x, y]) => x < cover.x || x > cover.x + cover.w || y < cover.y || y > cover.y + cover.h)]).toEqual([text, []]);
    }
  });

  it('has the whole of a word covered when a part of it is redacted: its letters are not where a font has them', async () => {
    const [line] = await openedAgain(SHEET);
    const whole = line.text.indexOf('jane.doe@example.com');
    const at = line.text.indexOf('example');
    expect(boxesForRange(line, at, at + 7).cover).toEqual(boxesForRange(line, whole, whole + 20).cover);
  });
});
