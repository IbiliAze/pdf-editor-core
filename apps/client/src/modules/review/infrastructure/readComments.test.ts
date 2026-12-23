////////////////////////////////////////////////////////////////////////////////??PACKAGES
import { PDFDocument, PDFName, PDFNumber, PDFString } from 'pdf-lib';
////////////////////////////////////////////////////////////////////////////////////??TEST
import { annotate, commentsIn } from '../../../test/comments';
import { installEngine } from '../../../test/engine';
////////////////////////////////////////////////////////////////////////////////??CONTEXTS
import { pdfjsLib } from '../../document';
////////////////////////////////////////////////////////////////////////////////////?INFRA
import { readComments } from './readComments';
////////////////////////////////////////////////////////////////////////////////////////??

beforeEach(installEngine);

const MARK = { Rect: [50, 148, 80, 176], QuadPoints: [50, 162, 80, 162, 50, 148, 80, 148, 50, 176, 60, 176, 50, 164, 60, 164] };
const page = async () => {
  const doc = await PDFDocument.create();
  return { doc, first: doc.addPage([400, 300]) };
};

describe('the comments on a page of a file', () => {
  it('are read with whom they are from, when, where, and what they answer', async () => {
    const { doc, first } = await page();
    const note = annotate(first, {
      Subtype: 'Text',
      T: ' Żaneta ',
      Contents: 'Zażółć (to)',
      M: PDFString.of('D:20260105093000Z'),
      CreationDate: PDFString.of('D:20260104093000Z'),
      C: [1, 0.5, 0],
    });
    const reply = annotate(first, { Subtype: 'Text', T: 'Kim', Contents: 'Yes', IRT: note, RT: 'R', F: 30 });
    annotate(first, { Subtype: 'Text', T: 'Kim', IRT: note, F: 30, State: PDFString.of('Completed'), StateModel: PDFString.of('Review') });
    annotate(first, { Subtype: 'StrikeOut', IRT: note, RT: 'Group', ...MARK });
    annotate(first, { Subtype: 'Highlight', Contents: 'Here', C: [1, 1, 0], ...MARK });
    const [one, two, three, part, mark] = await commentsIn(await doc.save());
    expect(one).toEqual({
      name: `${note.objectNumber}R`,
      subtype: 'Text',
      author: 'Żaneta',
      text: 'Zażółć (to)',
      at: Date.UTC(2026, 0, 4, 9, 30),
      changed: Date.UTC(2026, 0, 5, 9, 30),
      rect: [50, 198, 72, 220],
      color: '#ff8000',
    });
    expect(two).toMatchObject({ name: `${reply.objectNumber}R`, author: 'Kim', answers: `${note.objectNumber}R`, isHidden: true });
    expect(three).toMatchObject({ state: 'Completed', answers: `${note.objectNumber}R` });
    expect(part).toMatchObject({ subtype: 'StrikeOut', isPart: true });
    expect(mark).toMatchObject({
      subtype: 'Highlight',
      color: '#ffff00',
      areas: [
        [50, 148, 80, 162],
        [50, 164, 60, 176],
      ],
    });
  });

  it('have the words of their rich text when they have no others', async () => {
    const { doc, first } = await page();
    annotate(first, { Subtype: 'Text', RC: PDFString.of('<?xml version="1.0"?><body xmlns="http://www.w3.org/1999/xhtml"><p>Rich words</p></body>') });
    expect((await commentsIn(await doc.save()))[0].text).toBe('Rich words');
  });

  it('may have a state that is written as a name or in wide letters, and none that is of another kind', async () => {
    const { doc, first } = await page();
    const note = annotate(first, { Subtype: 'Text' });
    for (const State of [PDFName.of('Rejected'), 'Accepted', PDFString.of('Marked'), PDFString.of('Nonsense'), PDFNumber.of(3)])
      annotate(first, { Subtype: 'Text', IRT: note, State });
    annotate(first, { Subtype: 'Text', IRT: note, State: PDFString.of('None'), StateModel: PDFString.of('Marked') });
    const states = (await commentsIn(await doc.save())).slice(1).map(({ state, isOther }) => state ?? isOther);
    expect(states).toEqual(['Rejected', 'Accepted', true, true, true, true]);
  });

  it('are not the boxes of a form, links, or the windows of comments', async () => {
    const { doc, first } = await page();
    doc.getForm().createTextField('name').addToPage(first, { x: 10, y: 10, width: 50, height: 20 });
    const note = annotate(first, { Subtype: 'Text', Contents: 'Here' });
    annotate(first, { Subtype: 'Popup', Parent: note, Contents: 'Here' });
    annotate(first, { Subtype: 'Link' });
    expect((await commentsIn(await doc.save())).map(({ subtype }) => subtype)).toEqual(['Text']);
  });

  it('are of any kind that says something, and each is one although the page lists it twice', async () => {
    const { doc, first } = await page();
    const note = annotate(first, { Subtype: 'Text', Contents: 'Twice' });
    first.node.Annots()?.push(note);
    annotate(first, { Subtype: 'Redact', Contents: 'To go' });
    annotate(first, { Subtype: 'Projection', Contents: 'Shown' });
    annotate(first, { Subtype: 'Watermark', Contents: 'Behind' });
    const found = await commentsIn(await doc.save());
    expect(found.map(({ subtype, text }) => [subtype, text])).toEqual([
      ['Text', 'Twice'],
      ['Redact', 'To go'],
      ['Projection', 'Shown'],
    ]);
  });

  it('are read from a file that was made badly, whatever they have', async () => {
    const { doc, first } = await page();
    annotate(first, {
      Subtype: 'Highlight',
      Rect: [80, 220, 50, 200],
      QuadPoints: [1, 2, 3],
      C: [0.5],
      M: PDFString.of('soon'),
      T: PDFNumber.of(3),
      Contents: PDFNumber.of(3),
    });
    annotate(first, { Contents: 'No kind' });
    const one = annotate(first, { Subtype: 'Text', Contents: 'Ring' });
    const two = annotate(first, { Subtype: 'Text', Contents: 'Ring', IRT: one });
    (doc.context.lookup(one) as never as Map<unknown, unknown>).set(PDFName.of('IRT'), two);
    first.node.Annots()?.push(doc.context.obj({ Type: 'Annot', Subtype: 'Text', Rect: [1, 1, 2, 2], Contents: PDFString.of('Direct') }));
    const found = await commentsIn(await doc.save());
    expect(found[0]).toMatchObject({ rect: [50, 200, 80, 220], author: '', text: '' });
    expect(found[0]).not.toHaveProperty('areas');
    expect(found.filter(({ text }) => text === 'Ring').map(({ answers }) => answers)).toEqual([`${two.objectNumber}R`, `${one.objectNumber}R`]);
    expect(found.at(-1)).toMatchObject({ text: 'Direct', name: expect.stringMatching(/^direct:Text:\w+:1\/1$/) });
  });

  it('come with what it takes to find a place on the page', async () => {
    const { doc, first } = await page();
    first.setCropBox(10, 20, 300, 200);
    first.node.set(PDFName.of('UserUnit'), PDFNumber.of(2));
    const read = await pdfjsLib.getDocument({ data: await doc.save() }).promise;
    expect(await readComments(read, 0)).toEqual({ comments: [], view: [10, 20, 310, 220], unit: 2 });
    await read.destroy();
  });
});
