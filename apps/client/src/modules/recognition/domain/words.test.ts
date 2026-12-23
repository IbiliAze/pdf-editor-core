//////////////////////////////////////////////////////////////////////////////////??DOMAIN
import { LANGUAGES, megabytesFor, modelsFor } from './languages';
import type { RecognisedPage } from './recognised';
import { aboutPage, aboutRun, isPoor } from './words';
////////////////////////////////////////////////////////////////////////////////////////??

const read = (words: number, sure = 95, unsure = 0): RecognisedPage => ({
  sure,
  unsure,
  runs: words ? [{ turn: 0, lean: 0, text: Array.from({ length: words }, () => 'heron').join(' '), places: [] }] : [],
});

describe('what is said of a page', () => {
  it('is how many words there are, and how sure it was of them', () => {
    expect(aboutPage(read(1204, 93, 17))).toBe('1,204 words. 93% sure on average, and not sure of 17.');
    expect(aboutPage(read(1, 95))).toBe('1 word. 95% sure on average.');
    expect(aboutPage(read(3, 30, 3))).toBe('3 words. 30% sure on average, and not sure of any.');
    expect(aboutPage(read(0, 0))).toBe('No words were recognised.');
  });

  it('is a warning when most of it may be wrong', () => {
    expect([isPoor(read(40, 59)), isPoor(read(40, 60)), isPoor(read(0, 0))]).toEqual([true, false, false]);
  });
});

describe('what is said of a run', () => {
  const DONE = { failed: [], isStopped: false };
  const FOUND = 'Recognised 5 words on 2 pages. Some may be wrong or missing: the Document panel says how sure it was of each page.';

  it('never says that all was found', () => {
    expect(aboutRun({ ...DONE, read: [read(2), read(3)] })).toEqual({ type: 'success', message: FOUND });
    expect(aboutRun({ ...DONE, read: [read(0)] })).toEqual({ type: 'info', message: 'No words were recognised. There may be only pictures or handwriting.' });
  });

  it('says what was kept when it was stopped', () => {
    expect(aboutRun({ ...DONE, read: [read(2), read(3)], isStopped: true })).toEqual({ type: 'info', message: `Stopped. ${FOUND}` });
    expect(aboutRun({ ...DONE, read: [], isStopped: true })).toEqual({ type: 'info', message: 'Stopped. Nothing was recognised.' });
  });

  it('names the pages that could not be read', () => {
    expect(aboutRun({ ...DONE, read: [read(2), read(3)], failed: [4] })).toEqual({
      type: 'error',
      message: `${FOUND} Page 4 could not be read. Try it again alone.`,
    });
    expect(aboutRun({ ...DONE, read: [], failed: [4, 6] })).toEqual({ type: 'error', message: 'Pages 4, 6 could not be read. Try them again alone.' });
  });

  it('says why the engine did not start', () => {
    expect(aboutRun({ ...DONE, read: [], notStarted: 'It did not come.' })).toEqual({ type: 'error', message: 'It did not come.' });
    expect(aboutRun({ ...DONE, read: [read(2), read(3)], notStarted: 'It did not come.' }).message).toBe(`It did not come. ${FOUND}`);
  });
});

describe('what is loaded for a language', () => {
  it('is its own model, and the English one where its own has no @', () => {
    expect(LANGUAGES.map(({ id }) => modelsFor(id).join('+'))).toEqual(['eng', 'nld', 'fra', 'deu', 'ita', 'pol+eng', 'por+eng', 'spa+eng']);
  });

  it('is said in whole megabytes, and never too few', () => {
    expect([megabytesFor('eng'), megabytesFor('fra'), megabytesFor('pol')]).toEqual([5, 2, 7]);
  });
});
