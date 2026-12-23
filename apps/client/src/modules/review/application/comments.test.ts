////////////////////////////////////////////////////////////////////////////////??PACKAGES
import { PDFDocument } from 'pdf-lib';
////////////////////////////////////////////////////////////////////////////////////??TEST
import { annotate } from '../../../test/comments';
import { blankPages, freshEditor } from '../../../test/editor';
import { installEngine, openBytes } from '../../../test/engine';
import { contains } from '../../../test/pdfs';
////////////////////////////////////////////////////////////////////////////////??CONTEXTS
import { openDocument } from '../../document';
import { download } from '../../export';
import { saveFile } from '../../export/infrastructure/saveFile';
import { commentName, giveName } from '../../markup';
import { beforeReplacing, commitTyped, hasUnsavedWork, markSaved } from '../../workspace';
import { useReplacing } from '../../workspace/application/replacing';
////////////////////////////////////////////////////////////////////////////////?USE-CASES
import { answer, conversationsNow, readAllComments, readPageComments, removeConversation, reword, useReview } from './comments';
import { beginDraft, dropDraft, keepDraft, signDraft, typeDraft } from './drafts';
////////////////////////////////////////////////////////////////////////////////////////??

vi.mock('../../export/infrastructure/saveFile', () => ({ saveFile: vi.fn() }));

beforeEach(() => {
  freshEditor();
  installEngine();
});

/** So many pages, each with a note that says which one it is. */
const file = async (count: number): Promise<Uint8Array> => {
  const doc = await PDFDocument.create();
  for (let n = 0; n < count; n += 1) annotate(doc.addPage([400, 300]), { Subtype: 'Text', T: 'Sam', Contents: `Page ${n}` });
  return doc.save();
};
const texts = () => conversationsNow().map(({ text }) => text);

describe('the comments of a document', () => {
  it('are read page by page, each once, also when they are asked for twice', async () => {
    await openBytes(await file(30));
    const [first, second] = openDocument.get().pages;
    await readPageComments(second);
    expect(texts()).toEqual(['Page 1']);
    const read = vi.spyOn(openDocument.get().sources[Object.keys(openDocument.get().sources)[0]].pdfjs, 'getPage');
    const both = [readAllComments(), readAllComments()];
    expect(useReview.getState().isReading).toBe(true);
    await Promise.all(both);
    expect(useReview.getState().isReading).toBe(false);
    expect(read).toHaveBeenCalledTimes(29);
    await readPageComments(first);
    expect(read).toHaveBeenCalledTimes(29);
    expect(texts()).toEqual(Array.from({ length: 30 }, (_, i) => `Page ${i}`));
  });

  it('are none on a blank page, and on one that cannot be read', async () => {
    await openBytes(await file(2));
    const { pages, sources } = openDocument.get();
    openDocument.set({ pages: [...blankPages(1), ...pages] });
    vi.spyOn(Object.values(sources)[0].pdfjs, 'getPage').mockRejectedValueOnce(new Error('damaged'));
    await readAllComments();
    expect(texts()).toEqual(['Page 1']);
  });

  it('are not read into a document that was opened meanwhile, and are forgotten with their own', async () => {
    await openBytes(await file(3));
    const reading = readAllComments();
    openDocument.set({ sources: {}, pages: [] });
    await reading;
    expect(useReview.getState()).toMatchObject({ isReading: false });
    expect(useReview.getState().read).toEqual({});
    useReview.setState({ chosen: 'a', shown: 'open' });
    await openBytes(await file(1));
    expect(useReview.getState()).toMatchObject({ chosen: null, shown: 'all' });
  });

  it('are the same twice on a page that is there twice, and answered on both', async () => {
    await openBytes(await file(1));
    await readAllComments();
    const [page] = openDocument.get().pages;
    openDocument.set({ pages: [page, { ...page, id: 'copy' }] });
    answer(conversationsNow()[1], 'Yes');
    expect(conversationsNow().map(({ pageId, replies }) => [pageId, replies.length])).toEqual([
      [page.id, 1],
      ['copy', 1],
    ]);
  });

  it('are signed when a name is given later', async () => {
    await openBytes(await file(1));
    await readAllComments();
    giveName('Ada');
    expect(openDocument.get().parts.review).toBeUndefined();
    giveName('');
    answer(conversationsNow()[0], 'Yes');
    expect(conversationsNow()[0].replies[0].author).toBe('');
    const { past } = openDocument.get();
    giveName('Ada');
    expect(conversationsNow()[0].replies[0].author).toBe('Ada');
    expect(openDocument.get().past).toBe(past);
  });

  it('are left as they are where there is nothing to change', async () => {
    await openBytes(await file(1));
    await readAllComments();
    const [one] = conversationsNow();
    const before = openDocument.get().parts;
    reword({ ...one, filePage: undefined }, one, 'New');
    answer({ ...one, filePage: undefined }, 'New');
    expect(openDocument.get().parts).toBe(before);
  });
});

describe('what is still being typed in the list', () => {
  /** An answer to the first comment, and other words for the second, which one wrote oneself. */
  const typing = async () => {
    await openBytes(await file(2));
    await readAllComments();
    giveName('Sam');
    markSaved();
    const [first, second] = conversationsNow();
    const drafts = [
      { key: first.key, text: '' },
      { key: second.key, name: second.name, text: second.text },
    ];
    for (const draft of drafts) beginDraft(draft);
    return { first, second, drafts };
  };

  it('is in the file that is downloaded, and in the document after that', async () => {
    const { drafts } = await typing();
    typeDraft(drafts[0], 'HALFANSWER');
    typeDraft(drafts[1], 'HALFCHANGE');
    vi.mocked(saveFile).mockClear();
    await download([{}]);
    const [[bytes]] = vi.mocked(saveFile).mock.calls;
    expect(['HALFANSWER', 'HALFCHANGE', 'Page 1'].filter(word => contains(bytes as Uint8Array, word))).toEqual(['HALFANSWER', 'HALFCHANGE']);
    expect(conversationsNow().map(({ text, replies }) => [text, replies.map(reply => reply.text)])).toEqual([
      ['Page 0', ['HALFANSWER']],
      ['HALFCHANGE', []],
    ]);
    expect(useReview.getState().drafts).toEqual([]);
    expect(hasUnsavedWork()).toBe(false);
  });

  it('is signed there with the name that was typed beside it', async () => {
    await openBytes(await file(1));
    await readAllComments();
    const draft = { key: conversationsNow()[0].key, text: '' };
    beginDraft(draft);
    typeDraft(draft, 'HALFANSWER');
    signDraft(draft, 'TYPEDNAME');
    vi.mocked(saveFile).mockClear();
    await download([{}]);
    const [[bytes]] = vi.mocked(saveFile).mock.calls;
    expect(['HALFANSWER', 'TYPEDNAME'].filter(word => contains(bytes as Uint8Array, word))).toEqual(['HALFANSWER', 'TYPEDNAME']);
    expect(commentName()).toBe('TYPEDNAME');
  });

  it('does not put back the old words of a comment that was only opened there, and changed on its page', async () => {
    const { drafts } = await typing();
    reword(conversationsNow()[1], conversationsNow()[1], 'Changed on the page');
    commitTyped();
    expect(texts()).toEqual(['Page 0', 'Changed on the page']);
    typeDraft(drafts[1], 'Changed here');
    commitTyped();
    expect(texts()).toEqual(['Page 0', 'Changed here']);
  });

  it('is what the box says, also when the comment was put back to other words meanwhile', async () => {
    const { drafts } = await typing();
    dropDraft(drafts[1]);
    reword(conversationsNow()[1], conversationsNow()[1], 'Better words');
    const change = { ...drafts[1], text: 'Better words' };
    beginDraft(change);
    openDocument.get().undo();
    expect(texts()).toEqual(['Page 0', 'Page 1']);
    // The words are nowhere else now, and nobody has said that they are to be posted.
    expect(hasUnsavedWork()).toBe(true);
    commitTyped();
    expect(texts()).toEqual(['Page 0', 'Page 1']);
    keepDraft(conversationsNow()[1], useReview.getState().drafts[1]);
    expect(texts()).toEqual(['Page 0', 'Better words']);
    expect(useReview.getState().drafts).toHaveLength(1);
  });

  it('is work that another document may not take the place of unasked', async () => {
    const { first, drafts } = await typing();
    const go = vi.fn();
    // Nothing was typed yet.
    await beforeReplacing(go);
    expect(go).toHaveBeenCalledOnce();
    beginDraft(drafts[0]);
    typeDraft(drafts[0], 'Half');
    await beforeReplacing(go);
    expect(go).toHaveBeenCalledOnce();
    // Whoever stays finds it as it was.
    expect(useReplacing.getState()).toEqual({ go, lost: { hasChanges: false, typed: ['a comment or reply that you have not finished'] } });
    expect(useReview.getState().drafts).toMatchObject([{ key: first.key, text: 'Half' }, { text: 'Page 1' }]);
    expect(conversationsNow()[0].replies).toEqual([]);
    // What was being said to a comment that is gone has nothing to be said to.
    removeConversation(first);
    const { parts } = openDocument.get();
    commitTyped();
    expect(openDocument.get().parts).toBe(parts);
    expect(useReview.getState().drafts).toMatchObject([{ key: first.key, text: 'Half' }, { text: 'Page 1' }]);
  });
});
