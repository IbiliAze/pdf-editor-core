////////////////////////////////////////////////////////////////////////////////??PACKAGES
import { PDFDict, PDFDocument, PDFName, type PDFObject } from 'pdf-lib';
////////////////////////////////////////////////////////////////////////////////////??TEST
import { annotate } from '../../../test/comments';
////////////////////////////////////////////////////////////////////////////////////?INFRA
import { commentsOn, writesWords } from './knownComments';
////////////////////////////////////////////////////////////////////////////////////////??

const page = async () => {
  const out = await PDFDocument.create();
  return { out, first: out.addPage() };
};

describe('the comments of a page that is written', () => {
  it('come after what they are said to, though the file has them before it', async () => {
    const { out, first } = await page();
    const reply = annotate(first, { Subtype: 'Text', State: 'None' });
    const state = annotate(first, { Subtype: 'Text', State: 'None' });
    const note = annotate(first, { Subtype: 'Text' });
    const widget = annotate(first, { Subtype: 'Widget' });
    const link = (from: PDFObject, to: PDFObject) => out.context.lookup(from, PDFDict).set(PDFName.of('IRT'), to);
    link(state, note);
    link(reply, state);
    const annotations = new Map<string, PDFObject>([
      ['reply', reply],
      ['state', state],
      ['note', note],
      ['widget', widget],
      ['gone', out.context.nextRef()],
    ]);
    const found = commentsOn({ out, annotations });
    expect(found.map(({ name }) => name)).toEqual(['note', 'state', 'reply']);
    // Whoever changes their mind says so of what they said before, and means the comment.
    expect(found.map(({ about }) => about?.name)).toEqual([undefined, 'note', 'note']);
  });

  it('are each there once when they answer one another in a ring', async () => {
    const { out, first } = await page();
    const refs = [0, 1, 2].map(() => annotate(first, { Subtype: 'Text' }));
    refs.forEach((ref, i) => out.context.lookup(ref, PDFDict).set(PDFName.of('IRT'), refs[(i + 1) % 3]));
    const found = commentsOn({ out, annotations: new Map(refs.map((ref, i) => [String(i), ref])) });
    expect(found.map(({ name, parent }) => [name, parent?.name])).toEqual([
      ['2', undefined],
      ['1', '2'],
      ['0', '1'],
    ]);
  });
});

describe('a drawing that may have words in it', () => {
  it('is one with letters, in any of its looks and in what those draw', async () => {
    const { out } = await page();
    const form = (Resources?: object) =>
      out.context.register(out.context.stream('', { Type: 'XObject', Subtype: 'Form', ...(Resources ? { Resources } : {}) } as never));
    const plain = form({ ExtGState: {} });
    const lettered = form({ Font: {} });
    const look = (value: object) => out.context.obj(value as never);
    expect(writesWords(undefined)).toBe(false);
    expect(writesWords(look({ N: plain }))).toBe(false);
    expect(writesWords(look({ N: lettered }))).toBe(true);
    expect(writesWords(look({ N: plain, D: { On: lettered } }))).toBe(true);
    expect(writesWords(look({ N: form({ XObject: { Inner: lettered } }) }))).toBe(true);
    expect(writesWords(look({ N: form({ XObject: { Inner: plain } }) }))).toBe(false);
    expect(writesWords(look({ N: form() }))).toBe(true);
  });

  it('is looked at once when it draws itself', async () => {
    const { out } = await page();
    const XObject = out.context.obj({}) as PDFDict;
    const form = out.context.register(out.context.stream('', { Type: 'XObject', Subtype: 'Form', Resources: { XObject } } as never));
    XObject.set(PDFName.of('Self'), form);
    expect(writesWords(out.context.obj({ N: form }))).toBe(false);
  });
});
