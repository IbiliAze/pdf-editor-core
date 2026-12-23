////////////////////////////////////////////////////////////////////////////////////??TEST
import { editorWith } from '../../../test/editor';
import { installEngine, openBytes } from '../../../test/engine';
import { engineThatKnows, inkOn, scanned, type Sheet } from '../../../test/scans';
////////////////////////////////////////////////////////////////////////////////??CONTEXTS
import { framePoint, openDocument, type Line } from '../../document';
import { rotatePages } from '../../pages/application/pageActions';
////////////////////////////////////////////////////////////////////////////////?USE-CASES
import { readPage } from './readPage';
//////////////////////////////////////////////////////////////////////////////////??DOMAIN
import { textOf } from '../domain/recognised';
////////////////////////////////////////////////////////////////////////////////////////??

const SHEET: Sheet = {
  lines: [
    ['Dear Kowalski,', 40, 60, 14],
    ['the heron waits by the water', 40, 100],
    ['until the boats come home.', 40, 116],
    ['Yours, Grebe', 260, 250],
  ],
};
const [WIDTH, HEIGHT] = [400, 300];
const wordsOf = ({ spans }: Line) => spans.filter(({ str }) => str.trim());

beforeEach(() => {
  installEngine();
  editorWith();
});

const page = () => openDocument.get().pages[0];
const open = async (sheet: Sheet): Promise<void> => openBytes(await scanned([sheet]));
const read = async (sheet: Sheet, own: Line[] = [], how?: { cut: number }) => {
  const engine = engineThatKnows([sheet], how);
  const source = Object.values(openDocument.get().sources)[0];
  const heard: number[] = [];
  const found = await readPage(engine, source, page(), own, { onProgress: done => heard.push(done), signal: new AbortController().signal });
  return { found, engine, ...textOf(page(), found) };
};

/** Every word lies on its own ink, on a page that shows the sheet turned by so many degrees from the way it is read. */
const expectInPlace = (lines: readonly Line[], turned: number, sheet = SHEET): void => {
  const seen = lines.flatMap(line => wordsOf(line).map(({ str, x, extent }) => ({ str, at: framePoint(line, (x + extent.right) / 2, line.baseline) })));
  const ink = inkOn(sheet).flat();
  expect(seen.map(({ str }) => str)).toEqual(ink.map(({ text }) => text));
  const angle = (turned * Math.PI) / 180;
  const isOnItsSide = Math.round(turned / 90) % 2 !== 0;
  const middle = isOnItsSide ? [HEIGHT / 2, WIDTH / 2] : [WIDTH / 2, HEIGHT / 2];
  seen.forEach(({ at }, i) => {
    const [x, y] = [(ink[i].left + ink[i].right) / 2 - WIDTH / 2, ink[i].baseline - HEIGHT / 2];
    const place = { x: middle[0] + x * Math.cos(angle) - y * Math.sin(angle), y: middle[1] + x * Math.sin(angle) + y * Math.cos(angle) };
    expect(Math.hypot(at.x - place.x, at.y - place.y)).toBeLessThan(1.2);
  });
};

describe('the words of a scan', () => {
  it('are found where they are on the page, in lines and paragraphs', async () => {
    await open(SHEET);
    const { found, lines, engine } = await read(SHEET);
    expectInPlace(lines, 0);
    expect(found).toMatchObject({ sure: 95, unsure: 0, runs: [{ turn: 0, lean: 0 }] });
    expect(engine.reads).toBe(1);
  });

  it.each([1.7, -3.2])('are found on a sheet that leans by %f degrees', async lean => {
    await open({ ...SHEET, lean });
    const { lines } = await read(SHEET);
    expectInPlace(lines, lean);
  });

  it('are found on a page that its file turns, and on one that was turned by hand', async () => {
    await open({ ...SHEET, turn: 270, rotate: 90 });
    expectInPlace((await read(SHEET)).lines, 0);
    rotatePages([page().id], 90);
    expectInPlace((await read(SHEET)).lines, 90);
  });

  it.each([90, 270] as const)('are found when they lie on their side, turned by %i degrees', async turn => {
    await open({ ...SHEET, turn, lean: 1 });
    const { lines, engine } = await read(SHEET);
    expectInPlace(lines, turn + 1);
    expect(engine.reads).toBe(1);
  });

  it('are found when the sheet was put in upside down, by reading it a second time', async () => {
    await open({ ...SHEET, turn: 180, lean: 1 });
    const { lines, engine, found } = await read(SHEET);
    expectInPlace(lines, 181);
    expect(found.sure).toBe(95);
    expect(engine.reads).toBe(2);
  });

  it('are found on a page that is shown in part, and on one that is measured in larger units', async () => {
    await open({ ...SHEET, crop: 37 });
    expectInPlace((await read(SHEET)).lines, 0);
    await open({ ...SHEET, unit: 2 });
    expectInPlace((await read(SHEET)).lines, 0);
  });

  it('are as wide as their ink, however narrow the engine takes them for', async () => {
    await open(SHEET);
    const { lines } = await read(SHEET, [], { cut: 2 });
    lines.forEach((line, i) =>
      wordsOf(line).forEach(({ x, extent }, n) => {
        const { left, right } = inkOn(SHEET)[i][n];
        expect(x).toBeLessThan(left + 0.4);
        expect(extent.right).toBeGreaterThan(right - 0.4);
      }),
    );
  });

  it('are kept as they were when the second reading finds no more', async () => {
    await open(SHEET);
    const engine = engineThatKnows([SHEET]);
    const { read: readAll } = engine;
    // Faint print, which the engine is sure of neither way up.
    engine.read = async (...args) => (await readAll(...args)).map(line => ({ ...line, words: line.words.map(word => ({ ...word, sure: 40 })) }));
    const source = Object.values(openDocument.get().sources)[0];
    const found = await readPage(engine, source, page(), [], { onProgress: () => undefined, signal: new AbortController().signal });
    expect(engine.reads).toBe(2);
    expect(found).toMatchObject({ sure: 40, unsure: 15, runs: [{ turn: 0 }] });
  });

  it('are found on one page that has lines both ways, each once', async () => {
    await open(SHEET);
    const engine = engineThatKnows([SHEET]);
    const { read: readLevel } = engine;
    // A note along the edge, which runs down the page.
    engine.read = async (picture, onProgress) => [
      ...(await readLevel(picture, onProgress)),
      {
        turn: 90,
        opens: true,
        baseline: picture.width - 1200,
        words: [{ text: 'Filed', left: 400, right: 500, top: picture.width - 1230, bottom: picture.width - 1200, sure: 90 }],
      },
    ];
    const source = Object.values(openDocument.get().sources)[0];
    const found = await readPage(engine, source, page(), [], { onProgress: () => undefined, signal: new AbortController().signal });
    expect(found.runs.map(({ turn, text }) => [turn, text.split(/\s+/).length])).toEqual([
      [0, 15],
      [270, 1],
    ]);
    const { lines } = textOf(page(), found);
    expectInPlace(lines.slice(0, 4), 0);
    const [filed] = wordsOf(lines[4]);
    const at = framePoint(lines[4], filed.x, lines[4].baseline);
    expect([lines[4].angle, at.x, at.y].map(Math.round)).toEqual([90, Math.round((1200 * 72) / 250), Math.round((400 * 72) / 250)]);
  });

  it('are not found again where the page has them as text', async () => {
    await open(SHEET);
    const { lines } = await read(SHEET);
    const again = await read(SHEET, [{ ...lines[0], recognised: undefined }]);
    expect(again.lines.map(({ text }) => text)).toEqual(['the heron waits by the water', 'until the boats come home.', 'Yours, Grebe']);
  });
});
