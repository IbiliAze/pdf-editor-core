////////////////////////////////////////////////////////////////////////////////??PACKAGES
import { PDFDocument, rgb } from 'pdf-lib';
////////////////////////////////////////////////////////////////////////////////////??TEST
import { annotate } from '../../../test/comments';
import { freshEditor } from '../../../test/editor';
import { installEngine, openBytes } from '../../../test/engine';
import { contains, element } from '../../../test/pdfs';
////////////////////////////////////////////////////////////////////////////////??CONTEXTS
import { openDocument } from '../../document';
import { buildPdf, exportStateOf } from '../../export';
import { addElement, registry } from '../../workspace';
////////////////////////////////////////////////////////////////////////////////?USE-CASES
import { answer, conversationsNow, judge, readAllComments, removeConversation, reword } from '../application/comments';
////////////////////////////////////////////////////////////////////////////////////////??

beforeEach(() => {
  freshEditor();
  installEngine();
});

const NAMED = ['THEIRS', 'SECRETAUTHOR', 'MYANSWER', 'MYNOTE', 'MYMARK', 'MYLINE'];

/** A page with words on it and a comment, which was answered here, and what one said oneself in each way. */
const discussed = async (): Promise<void> => {
  const doc = await PDFDocument.create();
  const page = doc.addPage([400, 300]);
  page.drawText('Words of the page', { x: 50, y: 150, size: 12 });
  // A table, for the format that takes nothing else.
  for (const row of [0, 1, 2]) {
    for (const column of [0, 1, 2]) {
      page.drawRectangle({ x: 50 + column * 80, y: 30 + row * 20, width: 80, height: 20, borderWidth: 1, borderColor: rgb(0, 0, 0) });
      page.drawText(`Cell ${row}${column}`, { x: 54 + column * 80, y: 36 + row * 20, size: 10 });
    }
  }
  annotate(page, { Subtype: 'Text', T: 'SECRETAUTHOR', Contents: 'THEIRS' });
  await openBytes(await doc.save());
  await readAllComments();
  answer(conversationsNow()[0], 'MYANSWER');
  const pageId = openDocument.get().pages[0].id;
  const said = (text: string) => ({ comment: { text, name: text, at: 1 } });
  addElement(element({ id: 1, type: 'note', pageId, x: 300, y: 20, text: 'MYNOTE', color: '#fde047' }));
  addElement(element({ id: 2, type: 'highlight', pageId, x: 50, y: 136, w: 40, h: 16, color: '#fde047', ...said('MYMARK') }));
  addElement(element({ id: 3, type: 'linemark', kind: 'underline', pageId, rects: [{ x: 50, y: 136, w: 40, h: 16 }], color: '#dc2626', ...said('MYLINE') }));
};

describe('what was said about a document', () => {
  it.each(['text', 'markdown', 'csv'])('is in no text and no table that is made of it: %s', async id => {
    await discussed();
    const exporter = registry().exporters.find(other => other.id === id)!;
    const { bytes } = await exporter.write(exportStateOf(), {});
    const text = await new Blob([bytes as BlobPart]).text();
    expect(text).toContain('Cell 11');
    expect(NAMED.filter(word => text.includes(word))).toEqual([]);
  });

  it('is kept by the browser as plain data, and makes the same file after that', async () => {
    await discussed();
    const [theirs] = conversationsNow().filter(({ isFromFile }) => isFromFile);
    judge(theirs, 'Completed');
    reword(theirs, theirs, 'New words');
    const before = await buildPdf(exportStateOf());
    const { parts, elements } = openDocument.get();
    const kept = JSON.parse(JSON.stringify({ parts, elements }));
    expect(kept.parts).toEqual(parts);
    openDocument.set(kept);
    expect(await buildPdf(exportStateOf())).toEqual(before);
    removeConversation(theirs);
    const { parts: after } = openDocument.get();
    expect(JSON.parse(JSON.stringify(after))).toEqual(after);
  });

  it('is not in a picture that a page becomes, and one’s own is on it as a comment', async () => {
    await discussed();
    addElement(element({ id: 9, type: 'redact', pageId: openDocument.get().pages[0].id, x: 100, y: 200, w: 50, h: 20 }));
    const out = await buildPdf(exportStateOf());
    expect(NAMED.filter(word => contains(out, word))).toEqual(['MYNOTE', 'MYMARK', 'MYLINE']);
    const none = await buildPdf(exportStateOf(), { comments: 'none' });
    expect(NAMED.filter(word => contains(none, word))).toEqual([]);
  });
});
