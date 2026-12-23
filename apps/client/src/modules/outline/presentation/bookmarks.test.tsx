////////////////////////////////////////////////////////////////////////////////??PACKAGES
import { act, fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { PDFDocument, PDFString } from 'pdf-lib';
////////////////////////////////////////////////////////////////////////////////////??TEST
import { fileOf, installEngine, openBytes } from '../../../test/engine';
import { blankPages, editorWith, freshEditor } from '../../../test/editor';
import { renderApp } from '../../../test/harness';
import { bookmark, type Entry } from '../../../test/outlines';
import { element } from '../../../test/pdfs';
////////////////////////////////////////////////////////////////////////////////??CONTEXTS
import { openDocument } from '../../document';
import { editor, runCommand } from '../../workspace';
////////////////////////////////////////////////////////////////////////////////?USE-CASES
import { addBookmark, bookmarksNow, readBookmarks, useBookmarksView } from '../application/bookmarks';
//////////////////////////////////////////////////////////////////////////////////??DOMAIN
import type { Bookmark } from '../domain/outline';
//////////////////////////////////////////////////////////////////////////////??COMPONENTS
import BookmarksNote from './BookmarksNote';
import BookmarksSection from './BookmarksSection';
////////////////////////////////////////////////////////////////////////////////////////??

const ENTRIES: Entry[] = [
  {
    title: 'Start',
    to: 0,
    children: [
      { title: 'Aim', to: 0, at: ['XYZ', 50, 200, null] },
      { title: 'Scope', to: 1 },
    ],
  },
  { title: 'Rest', to: 2, more: { Count: -1 }, children: [{ title: 'Deep', to: 2 }] },
  { title: 'Web', more: { A: { S: 'URI', URI: PDFString.of('https://example.com/') } } },
];

const fileWith = async (entries: Entry[], count = 3): Promise<Uint8Array> => {
  const doc = await PDFDocument.create();
  for (let n = 0; n < count; n += 1) doc.addPage([400, 300]);
  if (entries.length) bookmark(doc, entries);
  return doc.save();
};

const show = async (entries = ENTRIES) => {
  freshEditor();
  installEngine();
  await openBytes(await fileWith(entries));
  const shown = renderApp(<BookmarksSection />);
  await waitFor(() => expect(Object.keys(useBookmarksView.getState().originals)).toHaveLength(1));
  return shown;
};

const row = (name: string) => screen.getByRole('button', { name });
const action = (name: string) => within(screen.getByRole('group', { name: /^Change/ })).getByRole('button', { name });
const outline = (list: readonly Bookmark[] = bookmarksNow()): string =>
  list.map(({ title, children }) => (children.length ? `${title} (${outline(children)})` : title)).join(', ');
const AS_IT_CAME = 'Start (Aim, Scope), Rest (Deep), Web';

describe('the bookmarks in the panel', () => {
  it('are shown as they came, folded where the document says so, with the page of each', async () => {
    await show();
    expect(screen.getByRole('region', { name: 'Bookmarks 6' })).toBeInTheDocument();
    expect(screen.getAllByRole('listitem').map(item => item.textContent)).toEqual(['Start1Aim1Scope2', 'Aim1', 'Scope2', 'Rest3', 'WebWeb']);
    expect(row('What is under “Start”')).toHaveAttribute('aria-expanded', 'true');
    await userEvent.click(row('What is under “Rest”'));
    expect(row('Deep, page 3')).toBeInTheDocument();
    await userEvent.click(row('What is under “Start”'));
    expect(screen.queryByRole('button', { name: 'Aim, page 1' })).toBeNull();
    // Looking changes nothing of the document.
    expect(openDocument.get().past).toEqual([]);
  });

  it('go to their page, and to the place on it', async () => {
    await show();
    await userEvent.click(row('Scope, page 2'));
    expect(editor.get()).toMatchObject({ activePageId: openDocument.get().pages[1].id, pageTop: undefined });
    await userEvent.click(row('Aim, page 1'));
    await waitFor(() => expect(editor.get()).toMatchObject({ activePageId: openDocument.get().pages[0].id, pageTop: 100 }));
    expect(row('Aim, page 1')).toHaveAttribute('aria-current', 'true');
    const { pageCalls } = editor.get();
    await userEvent.click(row('Web'));
    expect(row('Web')).toHaveAttribute('title', 'Web (https://example.com/)');
    expect(editor.get().pageCalls).toBe(pageCalls);
  });

  it('go to the same place on a page that was turned', async () => {
    await show();
    act(() => openDocument.get().commit(s => ({ ...s, pages: s.pages.map(page => ({ ...page, rotation: 90, width: 300, height: 400 })) })));
    await userEvent.click(row('Aim, page 1'));
    await waitFor(() => expect(editor.get().pageTop).toBe(50));
  });

  it('are folded away as a whole, and stand open only where there are any', async () => {
    await show();
    await userEvent.click(row('Bookmarks 6'));
    expect(screen.queryByRole('list')).toBeNull();
    act(() => editorWith([], blankPages(1)));
    expect(row('Bookmarks')).toHaveAttribute('aria-expanded', 'false');
    await userEvent.click(row('Bookmarks'));
    expect(screen.getByText(/There are none yet/)).toBeInTheDocument();
  });

  it('come with another file that is added', async () => {
    await show();
    const file = fileOf(await fileWith([{ title: 'Annex', to: 0 }], 1));
    await act(() => openDocument.get().addSource(file));
    expect(await screen.findByRole('button', { name: 'Annex, page 4' })).toBeInTheDocument();
    expect(outline()).toBe(`${AS_IT_CAME}, Annex`);
  });

  it('forget what they knew of a document that is closed', async () => {
    await show();
    await userEvent.click(row('Scope, page 2'));
    act(() => openDocument.get().closeDocument());
    expect(useBookmarksView.getState()).toEqual(useBookmarksView.getInitialState());
  });

  it('are not mixed up with those of a document that was opened while they were read', async () => {
    freshEditor();
    installEngine();
    await openBytes(await fileWith(ENTRIES));
    const reading = readBookmarks();
    await openDocument.get().openFile(fileOf(await fileWith([])));
    await reading;
    expect(useBookmarksView.getState().originals).toEqual({});
  });
});

describe('changing a bookmark', () => {
  it('stay the ones of the file when a name was opened and left as it was', async () => {
    await show();
    await userEvent.dblClick(row('Scope, page 2'));
    await userEvent.keyboard('{Enter}');
    await userEvent.dblClick(row('Aim, page 1'));
    await userEvent.tab();
    // One that is somebody's own is written into a redacted file as well.
    const all = (list: readonly Bookmark[]): Bookmark[] => list.flatMap(one => [one, ...all(one.children)]);
    expect(all(bookmarksNow()).filter(({ own }) => own)).toEqual([]);
    expect(openDocument.get().parts.outline).toBeUndefined();
  });

  it('gives it another name with Enter, in one step, and keeps the focus on it', async () => {
    await show();
    await userEvent.dblClick(row('Scope, page 2'));
    const field = screen.getByRole('textbox', { name: 'Name of the bookmark' });
    expect(field).toHaveFocus();
    await userEvent.keyboard('  What it   covers {Enter}');
    expect(outline()).toBe('Start (Aim, What it covers), Rest (Deep), Web');
    expect(row('What it covers, page 2')).toHaveFocus();
    expect(openDocument.get().past).toHaveLength(1);
    act(() => void openDocument.get().undo());
    expect(outline()).toBe(AS_IT_CAME);
    expect(openDocument.get().parts.outline).toBeUndefined();
  });

  it('leaves the name with Escape, and when nothing was typed', async () => {
    await show();
    const heard = vi.fn();
    window.addEventListener('keydown', heard);
    row('Scope, page 2').focus();
    await userEvent.keyboard('{F2}');
    heard.mockClear();
    await userEvent.keyboard('x{Escape}');
    expect(heard).toHaveBeenCalledTimes(1);
    expect(row('Scope, page 2')).toHaveFocus();
    await userEvent.keyboard('{F2}');
    await userEvent.clear(screen.getByRole('textbox'));
    await userEvent.keyboard('{Enter}');
    expect(outline()).toBe(AS_IT_CAME);
    expect(openDocument.get().past).toEqual([]);
    window.removeEventListener('keydown', heard);
  });

  it('keeps what was typed when somebody goes on elsewhere, and leaves a word that is still being composed', async () => {
    await show();
    await userEvent.click(row('Scope, page 2'));
    await userEvent.click(action('Rename'));
    const field = screen.getByRole('textbox');
    fireEvent.keyDown(field, { key: 'Enter', isComposing: true });
    fireEvent.change(field, { target: { value: 'Reach' } });
    fireEvent.blur(field);
    expect(outline()).toBe('Start (Aim, Reach), Rest (Deep), Web');
  });

  it('moves it up, down, under another and out again, and the focus with it', async () => {
    await show();
    await userEvent.click(row('Rest, page 3'));
    await userEvent.click(action('Move up'));
    expect(outline()).toBe('Rest (Deep), Start (Aim, Scope), Web');
    // It is the first now, so there is no more up.
    expect(action('Move up')).toBeDisabled();
    expect(row('Rest, page 3')).toHaveFocus();
    await userEvent.click(action('Move down'));
    expect(action('Move down')).toHaveFocus();
    await userEvent.click(action('Put under the one above'));
    expect(outline()).toBe('Start (Aim, Scope, Rest (Deep)), Web');
    await userEvent.click(action('Take out one level'));
    expect(outline()).toBe(AS_IT_CAME);
    expect(action('Take out one level')).toBeDisabled();
    expect(row('Rest, page 3')).toHaveFocus();
    expect(openDocument.get().past).toHaveLength(4);
  });

  it('takes it out, and what was under it stays', async () => {
    await show();
    await userEvent.click(row('Start, page 1'));
    await userEvent.click(action('Remove'));
    expect(outline()).toBe('Aim, Scope, Rest (Deep), Web');
    expect(screen.queryByRole('group')).toBeNull();
    expect(row('Bookmarks 5')).toHaveFocus();
  });
});

describe('a new bookmark', () => {
  it('leads to the page in view, and is named in the same step', async () => {
    await show();
    act(() => editor.get().showPage(openDocument.get().pages[1].id));
    await userEvent.click(row('Add a bookmark for this page'));
    expect(await screen.findByRole('textbox')).toHaveValue('Page 2');
    await userEvent.keyboard('Costs{Enter}');
    expect(outline()).toBe('Start (Aim, Scope), Costs, Rest (Deep), Web');
    expect(row('Costs, page 2')).toHaveFocus();
    expect(openDocument.get().past).toHaveLength(1);
    expect(openDocument.get().parts.outline?.bookmarks[1]).toMatchObject({ title: 'Costs', own: true, pageId: openDocument.get().pages[1].id });
  });

  it('is there for a document of blank pages, and none without a document', async () => {
    editorWith([], blankPages(2));
    renderApp(<BookmarksSection />);
    await act(addBookmark);
    fireEvent.blur(screen.getByRole('textbox'));
    expect(outline()).toBe('Page 1');
    act(freshEditor);
    await act(addBookmark);
    expect(bookmarksNow()).toEqual([]);
  });

  it('is a command, and so is the list', async () => {
    editorWith([], blankPages(1));
    runCommand('show-bookmarks');
    expect(editor.get().panel).toBe('pages');
    expect(useBookmarksView.getState().isOpen).toBe(true);
    runCommand('add-bookmark');
    await waitFor(() => expect(outline()).toBe('Page 1'));
  });
});

describe('the download dialog', () => {
  const note = () => screen.queryByText(/bookmarks that came with the document are left out/)?.textContent;
  const redact = () =>
    openDocument.get().commit(s => ({ ...s, elements: [element({ id: 1, type: 'redact', pageId: s.pages[0].id, x: 1, y: 1, w: 9, h: 9 })] }));

  it('says that bookmarks stay behind when something is redacted, and that one’s own do not', async () => {
    freshEditor();
    installEngine();
    await openBytes(await fileWith(ENTRIES));
    const { pages } = openDocument.get();
    const { rerender } = renderApp(<BookmarksNote options={{}} change={() => undefined} pageIds={pages.map(({ id }) => id)} />);
    await waitFor(() => expect(bookmarksNow()).toHaveLength(3));
    expect(note()).toBeUndefined();
    act(redact);
    expect(note()).toMatch(/redacted\.$/);
    await act(addBookmark);
    expect(note()).toMatch(/you made or renamed here stay\.$/);
    // The page with the redaction is not asked for.
    rerender(<BookmarksNote options={{}} change={() => undefined} pageIds={[pages[1].id]} />);
    expect(note()).toBeUndefined();
  });

  it('says nothing of it where there are none', async () => {
    freshEditor();
    installEngine();
    await openBytes(await fileWith([]));
    redact();
    renderApp(<BookmarksNote options={{}} change={() => undefined} pageIds={openDocument.get().pages.map(({ id }) => id)} />);
    await waitFor(() => expect(Object.keys(useBookmarksView.getState().originals)).toHaveLength(1));
    expect(note()).toBeUndefined();
  });
});
