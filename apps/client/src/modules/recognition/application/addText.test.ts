////////////////////////////////////////////////////////////////////////////////////??TEST
import { blankPages } from '../../../test/editor';
import { LETTER, wordsOn } from '../../../test/words';
////////////////////////////////////////////////////////////////////////////////??CONTEXTS
import type { Page, PageText } from '../../document';
////////////////////////////////////////////////////////////////////////////////?USE-CASES
import { addRecognised } from './addText';
//////////////////////////////////////////////////////////////////////////////////??DOMAIN
import { packed, type RecognisedPage } from '../domain/recognised';
////////////////////////////////////////////////////////////////////////////////////////??

const PAGE: Page = { ...blankPages(1)[0], source: { kind: 'pdf', docId: 'd', pageIndex: 0 } };
const OWN = wordsOn('p1', LETTER);
const read = (...lines: string[]): RecognisedPage => ({
  sure: 95,
  unsure: 0,
  runs: [
    {
      turn: 0,
      lean: 0,
      ...packed(
        lines.map((text, i) => ({
          words: [{ text, left: 40, right: 90 }],
          baseline: 200 + i * 14,
          top: 192 + i * 14,
          bottom: 202 + i * 14,
          size: 11,
          opens: i === 0,
        })),
      ),
    },
  ],
});
const add = (text: PageText, found?: RecognisedPage) => addRecognised(text, PAGE, found ? { recognised: { 'd:0': found } } : {});
const said = ({ lines }: PageText) => lines.map(({ text }) => text);

describe('the text of a page with what was recognised on it', () => {
  it('has the page’s own first, whole, and then the rest with its paragraphs', () => {
    const both = add(OWN, read('heron', 'grebe'));
    expect(said(both)).toEqual([...said(OWN), 'heron', 'grebe']);
    expect(both.lines.slice(0, 4)).toEqual(OWN.lines);
    expect(both.blocks).toHaveLength(OWN.blocks.length + 1);
  });

  it('has the new words in place of the old, and none when they were taken out', () => {
    const first = add(OWN, read('heron'));
    expect(said(add(first, read('grebe')))).toEqual([...said(OWN), 'grebe']);
    expect(add(first)).toEqual(OWN);
  });

  it('is the same object as long as nothing was recognised anew, so that nobody draws it again', () => {
    const found = read('heron');
    const both = add(OWN, found);
    expect(add(both, found)).toBe(both);
    expect(add(OWN)).toBe(OWN);
  });
});
