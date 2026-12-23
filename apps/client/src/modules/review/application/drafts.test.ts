////////////////////////////////////////////////////////////////////////////////??PACKAGES
import { PDFDocument } from 'pdf-lib';
////////////////////////////////////////////////////////////////////////////////////??TEST
import { annotate } from '../../../test/comments';
import { freshEditor } from '../../../test/editor';
import { fileOf, installEngine } from '../../../test/engine';
import { installIndexedDb, installTab, libraryKeys } from '../../../test/indexedDb';
////////////////////////////////////////////////////////////////////////////////??CONTEXTS
import { openDocument } from '../../document';
import { inTurn, startKeeping } from '../../library/application/keeping';
import { library } from '../../library/application/library';
import { keepDocuments, openRecent, refreshRecent, removeAllRecent } from '../../library/application/recent';
import { listRecords } from '../../library/infrastructure/libraryDb';
import { commentName, giveName } from '../../markup';
import { beforeReplacing, commitTyped, editor, hasUnsavedWork, openPdf } from '../../workspace';
import { useReplacing } from '../../workspace/application/replacing';
////////////////////////////////////////////////////////////////////////////////?USE-CASES
import { answer, conversationsNow, readAllComments, removeConversation, useReview, type Draft } from './comments';
import { beginDraft, draftsNow, dropDraft, keepDraft, signDraft, takeDraftsBack, typeDraft } from './drafts';
////////////////////////////////////////////////////////////////////////////////////////??

let stop = (): void => undefined;
let tab: ReturnType<typeof installTab>;

/** The editor in a tab that was just opened. What is in the browser is there still. */
const newTab = (): void => {
  stop();
  freshEditor();
  stop = startKeeping();
};
beforeEach(() => {
  installEngine();
  installIndexedDb();
  tab = installTab();
  newTab();
});
afterEach(async () => {
  stop();
  await inTurn(async () => undefined);
});

const drafts = () => useReview.getState().drafts;
const said = () => conversationsNow().map(({ text, replies }) => [text, replies.map(reply => reply.text)]);
const isKept = () => vi.waitFor(() => expect(hasUnsavedWork()).toBe(false), { timeout: 5_000 });
const records = async () => [...(await listRecords()).values()] as { work: string; typed?: unknown }[];

/** A file with two comments that is kept in this browser. Somebody answers the first, and gives the second, their own, other words. */
const typing = async (): Promise<[Draft, Draft]> => {
  const doc = await PDFDocument.create();
  for (const Contents of ['Theirs', 'Mine']) annotate(doc.addPage([400, 300]), { Subtype: 'Text', T: 'Ada', Contents });
  await openPdf(fileOf(await doc.save()), 400);
  await vi.waitFor(async () => expect(await libraryKeys()).not.toEqual([]), { timeout: 5_000 });
  await readAllComments();
  const [first, second] = conversationsNow();
  const begun: [Draft, Draft] = [
    { key: first.key, text: '' },
    { key: second.key, name: second.name, text: second.text },
  ];
  for (const draft of begun) beginDraft(draft);
  return begun;
};
/** The tab is left for something else, and the browser ends it without a word. */
const loseTab = async (): Promise<void> => {
  tab.hide();
  await isKept();
  newTab();
  expect(drafts()).toEqual([]);
};
const openNewest = async (): Promise<void> => {
  await refreshRecent();
  await openRecent(library.get().recent![0]);
  await vi.waitFor(() => expect(openDocument.get().pages).not.toEqual([]), { timeout: 5_000 });
};

describe('what is being typed in the list', () => {
  it('is not posted when the tab goes out of sight, and is kept with the document as it is', async () => {
    const [reply, change] = await typing();
    giveName('Ada');
    // Something that is finished is in the document.
    answer(conversationsNow()[0], 'Finished');
    typeDraft(reply, 'Half an answ');
    typeDraft(change, 'Mi');
    const { parts } = openDocument.get();
    const before = drafts();
    expect(hasUnsavedWork()).toBe(true);
    tab.hide();
    expect(openDocument.get().parts).toBe(parts);
    expect(drafts()).toBe(before);
    await isKept();
    expect(said()).toEqual([
      ['Theirs', ['Finished']],
      ['Mine', []],
    ]);
  });

  it('is there again, unfinished, when the document is opened from what is kept', async () => {
    const [reply, change] = await typing();
    typeDraft(reply, 'Half an answ');
    signDraft(reply, 'Ada Exam');
    typeDraft(change, 'Mi');
    await loseTab();

    await openNewest();
    expect(drafts()).toEqual([
      { ...reply, text: 'Half an answ', author: 'Ada Exam' },
      { ...change, text: 'Mi', before: 'Mine' },
    ]);
    // It is seen at once, and is no part of the document, nor a step that can be taken back.
    expect(editor.get().panel).toBe('comments');
    expect(useReview.getState().chosen).toBe(change.key);
    expect(openDocument.get()).toMatchObject({ past: [], future: [] });
    expect(openDocument.get().parts.review).toBeUndefined();
    expect(hasUnsavedWork()).toBe(false);

    // The comments of its pages are read for it, so that a download takes it along although nobody looked at the list.
    await vi.waitFor(() => expect(conversationsNow()).toHaveLength(2));
    commitTyped();
    expect(said()).toEqual([
      ['Theirs', ['Half an answ']],
      ['Mi', []],
    ]);
    expect(conversationsNow()[0].replies[0].author).toBe('Ada Exam');
  });

  it('stays a draft when another document is opened, and is there when the first one is opened again', async () => {
    const [reply] = await typing();
    typeDraft(reply, 'Half an answ');
    signDraft(reply, 'Ada Exam');
    const { documentId } = openDocument.get();
    const other = await PDFDocument.create();
    other.addPage();
    const second = fileOf(await other.save(), 'second.pdf');
    // At once, before anything of it was written.
    await beforeReplacing(() => void openPdf(second, 400));
    await vi.waitFor(() => expect(openDocument.get().fileName).toBe('second'), { timeout: 5_000 });
    expect(useReplacing.getState().go).toBeNull();
    expect(drafts()).toEqual([]);

    await refreshRecent();
    await openRecent(library.get().recent!.find(({ id }) => id === documentId)!);
    await vi.waitFor(() => expect(drafts()).toEqual([{ ...reply, text: 'Half an answ', author: 'Ada Exam' }]), { timeout: 5_000 });
    await readAllComments();
    expect(said()).toEqual([
      ['Theirs', []],
      ['Mine', []],
    ]);
    expect(commentName()).toBeNull();
  });

  it('is kept no longer once it was posted, or thrown away', async () => {
    const [reply, change] = await typing();
    typeDraft(reply, 'Half an answ');
    typeDraft(change, 'Mi');
    await isKept();
    expect(await records()).toMatchObject([{ work: 'none', typed: { review: [{ text: 'Half an answ' }, { text: 'Mi' }] } }]);
    keepDraft(conversationsNow()[0], drafts()[0]);
    await isKept();
    expect(await records()).toMatchObject([{ typed: { review: [{ text: 'Mi' }] } }]);
    dropDraft(change);
    await vi.waitFor(async () => expect((await records())[0]).not.toHaveProperty('typed'), { timeout: 5_000 });
    await loseTab();
    await openNewest();
    expect(drafts()).toEqual([]);
    expect(editor.get().panel).toBeNull();
    await readAllComments();
    expect(said()[0]).toEqual(['Theirs', ['Half an answ']]);
  });

  it('is not taken for nothing before the page was read that says what it is for', async () => {
    const [, change] = await typing();
    useReview.setState({ read: {}, drafts: [] });
    const back = takeDraftsBack([{ ...change, before: 'Mine' }]);
    expect(draftsNow()).toMatchObject([{ text: 'Mine' }]);
    await back;
    // The comment has the same words.
    expect(draftsNow()).toBeNull();
  });

  it('says nothing of the document itself, which is as it was in its file once the draft is thrown away', async () => {
    const [reply] = await typing();
    typeDraft(reply, 'Half an answ');
    await loseTab();
    await openNewest();
    // Now it is listed as one with work in it that is nowhere else, and it is asked about before it is removed.
    expect(library.get().recent![0].work).toBe('here');
    dropDraft(reply);
    await vi.waitFor(async () => expect((await records())[0]).not.toHaveProperty('typed'), { timeout: 5_000 });
    await refreshRecent();
    expect(library.get().recent![0].work).toBe('none');
    keepDocuments(false);
    await removeAllRecent();
    expect(hasUnsavedWork()).toBe(false);
  });

  it('is not lost with the comment that it was for, also when another document is opened', async () => {
    const [reply] = await typing();
    typeDraft(reply, 'Half an answ');
    removeConversation(conversationsNow()[0]);
    expect(hasUnsavedWork()).toBe(true);
    const other = await PDFDocument.create();
    other.addPage();
    const { documentId } = openDocument.get();
    await isKept();
    await openPdf(fileOf(await other.save()), 400);
    expect(drafts()).toEqual([]);
    await vi.waitFor(async () => expect(await records()).toHaveLength(2), { timeout: 5_000 });
    expect((await listRecords()).get(documentId)).toMatchObject({ typed: { review: [{ text: 'Half an answ' }] } });
  });

  it('is asked about when nothing is kept in this browser', async () => {
    keepDocuments(false);
    const doc = await PDFDocument.create();
    annotate(doc.addPage([400, 300]), { Subtype: 'Text', T: 'Ada', Contents: 'Theirs' });
    await openPdf(fileOf(await doc.save()), 400);
    await readAllComments();
    const reply = { key: conversationsNow()[0].key, text: '' };
    beginDraft(reply);
    expect(hasUnsavedWork()).toBe(false);
    typeDraft(reply, 'Half an answ');
    tab.hide();
    await inTurn(async () => undefined);
    expect(await libraryKeys()).toEqual([]);
    expect(hasUnsavedWork()).toBe(true);
    // And before another document is opened.
    const go = vi.fn();
    await beforeReplacing(go);
    expect(useReplacing.getState()).toMatchObject({ go, lost: { typed: ['a comment or reply that you have not finished'] } });
    expect(go).not.toHaveBeenCalled();
    expect(drafts()).toMatchObject([{ text: 'Half an answ' }]);
    typeDraft(reply, ' ');
    expect(hasUnsavedWork()).toBe(false);
  });

  it('is left alone where what was kept of it is damaged', async () => {
    await typing();
    const { takeBack } = (await import('../contribution')).review.typing!;
    for (const kept of [undefined, null, 7, 'text', {}, [null, 7, {}, { key: 'a' }, { key: 1, text: 'a' }, { key: 'a', text: '' }]]) await takeBack(kept);
    expect(drafts()).toHaveLength(2);
    expect(editor.get().panel).toBeNull();
  });
});
