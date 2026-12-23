////////////////////////////////////////////////////////////////////////////////??PACKAGES
import { act, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
////////////////////////////////////////////////////////////////////////////////////??TEST
import { blankPages, editorWith, freshEditor } from '../../../test/editor';
import { renderApp } from '../../../test/harness';
import { installIndexedDb, libraryKeys, openLibrary } from '../../../test/indexedDb';
////////////////////////////////////////////////////////////////////////////////??CONTEXTS
import { openDocument } from '../../document';
import { runCommand } from '../../workspace';
////////////////////////////////////////////////////////////////////////////////?USE-CASES
import { library } from '../application/library';
import * as recentDocuments from '../application/recent';
//////////////////////////////////////////////////////////////////////////////////??DOMAIN
import type { KeptRecord } from '../domain/record';
////////////////////////////////////////////////////////////////////////////////////?INFRA
import { isKeepingChosen } from '../infrastructure/choice';
import { disconnect, saveDocument } from '../infrastructure/libraryDb';
//////////////////////////////////////////////////////////////////////////////??COMPONENTS
import LibraryHost from './LibraryHost';
import RecentButton from './RecentButton';
import RecentDocuments from './RecentDocuments';
import WelcomeRecent from './WelcomeRecent';
////////////////////////////////////////////////////////////////////////////////////////??

const PICTURE = 'data:image/jpeg;base64,AAAA';
const MINUTE = 60_000;

/** Documents in the browser, the first of them used last. */
const kept = async (...documents: Partial<KeptRecord>[]): Promise<void> => {
  for (const [i, over] of documents.entries())
    await saveDocument({
      record: {
        id: `d${i + 1}`,
        version: 1,
        name: `Document ${i + 1}`,
        pageCount: 3,
        bytes: 3,
        savedAt: Date.now() - (i * 5 + 1) * MINUTE,
        work: 'downloaded',
        picture: null,
        sources: [{ id: 'src-1', name: 'lease', pageCount: 3 }],
        assets: [],
        lastNid: 0,
        ...over,
      },
      snapshot: { pages: [] },
      added: new Map([['src-1', new ArrayBuffer(3)]]),
      dropped: [],
      isNew: true,
      open: new Set(),
    });
};
const button = (name: string | RegExp) => screen.getByRole('button', { name });
const rows = () => screen.queryAllByRole('listitem').map(row => row.textContent);
const keeping = () => screen.getByRole('checkbox', { name: 'Keep the documents I work on in this browser' });
const question = () => screen.getByRole('group');

beforeEach(() => {
  disconnect();
  installIndexedDb();
  freshEditor();
});

describe('recent documents', () => {
  it('says nothing but the choice while there are none', async () => {
    renderApp(<WelcomeRecent />);
    await waitFor(() => expect(library.get().recent).toEqual([]));
    expect(screen.queryByRole('heading')).toBeNull();
    expect(screen.queryByRole('list')).toBeNull();
    expect(keeping()).toBeChecked();
    expect(keeping()).toHaveAccessibleDescription(/They stay on this device and are never sent/);
  });

  it('are listed with their name, pages, how long ago, and whether something would be lost with them', async () => {
    await kept({ picture: PICTURE }, { work: 'here', pageCount: 1 }, { savedAt: 1, version: 2 as never }, { savedAt: 0, assets: 7 as never });
    renderApp(<RecentDocuments />);
    await screen.findByRole('heading', { name: 'Recent documents' });
    expect(rows()).toEqual([
      'Document 13 pages · 1 minute agoOpen',
      'Document 21 page · 6 minutes ago · changes not downloadedOpen',
      'Document 3Kept by a newer version of the editor. Reload this page to open it.',
      'Document 4Part of it is missing or damaged, so it cannot be opened.',
    ]);
    expect(document.querySelector('img')).toHaveAttribute('src', PICTURE);
    // Those that cannot be opened offer only to be removed.
    expect(screen.getAllByRole('button', { name: /^Document/ })).toHaveLength(2);
    expect(screen.getAllByRole('button', { name: /^Remove Document/ })).toHaveLength(4);
  });

  it('are opened with a click or a key', async () => {
    const open = vi.spyOn(recentDocuments, 'openRecent').mockResolvedValue();
    await kept({});
    renderApp(<RecentDocuments />);
    (await screen.findByRole('button', { name: /^Document 1/ })).focus();
    await userEvent.keyboard('{Enter}');
    expect(open).toHaveBeenCalledWith(expect.objectContaining({ id: 'd1' }));
  });

  it('do not offer to open the one that is open', async () => {
    await kept({}, {});
    editorWith([], blankPages(1));
    openDocument.set({ documentId: 'd2' });
    renderApp(<RecentDocuments />);
    await screen.findByText(/3 pages · open now/);
    expect(screen.queryByRole('button', { name: /^Document 2/ })).toBeNull();
    expect(button('Remove Document 2')).toBeEnabled();
  });

  it('are read again when something was kept or removed', async () => {
    renderApp(<RecentDocuments />);
    await waitFor(() => expect(library.get().recent).toEqual([]));
    await kept({});
    act(() => library.set({ changes: 1 }));
    expect(await screen.findByText('Document 1')).toBeInTheDocument();
  });

  it('are the newest four on the desk, and all of them in the dialog', async () => {
    await kept({}, {}, {}, {}, {}, {});
    renderApp(
      <>
        <WelcomeRecent />
        <LibraryHost />
      </>,
    );
    await userEvent.click(await screen.findByRole('button', { name: 'Show all 6' }));
    const dialog = within(screen.getByRole('dialog', { name: 'Recent documents' }));
    expect(await dialog.findAllByRole('listitem')).toHaveLength(6);
    expect(dialog.getByRole('region', { name: '6 documents' })).toBeInTheDocument();
    expect(dialog.getAllByRole('heading')).toHaveLength(1);
    expect(rows()).toHaveLength(10);
    await userEvent.keyboard('{Escape}');
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(rows()).toHaveLength(4);
  });
});

describe('removing', () => {
  it('goes at once when all of the work is in a file', async () => {
    await kept({}, {});
    renderApp(<RecentDocuments />);
    await userEvent.click(await screen.findByRole('button', { name: 'Remove Document 1' }));
    await waitFor(() => expect(rows()).toHaveLength(1));
    expect(await libraryKeys()).toEqual(['d2', 'd2/snapshot', 'd2/src-1']);
  });

  it('asks first when something would be lost, and the answer that loses nothing has the focus', async () => {
    await kept({ work: 'here' });
    renderApp(<RecentDocuments />);
    await userEvent.click(await screen.findByRole('button', { name: 'Remove Document 1' }));
    expect(question()).toHaveAccessibleName(/^Remove Document 1/);
    expect(question()).toHaveTextContent('Remove Document 1? It has changes that were not downloaded. They cannot be brought back.');
    expect(button('Keep it')).toHaveFocus();
    await userEvent.keyboard('{Enter}');
    await waitFor(() => expect(button('Remove Document 1')).toHaveFocus());
    expect(await libraryKeys()).toHaveLength(3);
    await userEvent.keyboard('{Enter}');
    await userEvent.click(button('Remove it'));
    await waitFor(() => expect(rows()).toHaveLength(0));
    expect(await libraryKeys()).toEqual([]);
  });

  it('asks before it takes all of them', async () => {
    await kept({}, {});
    renderApp(<RecentDocuments />);
    await userEvent.click(await screen.findByRole('button', { name: 'Remove all' }));
    expect(question()).toHaveAccessibleName(/^Remove 2 documents from this browser\?/);
    await userEvent.click(button('Keep them'));
    expect(screen.queryByRole('group')).toBeNull();
    await userEvent.click(button('Remove all'));
    await userEvent.click(within(question()).getByRole('button', { name: 'Remove all' }));
    await waitFor(() => expect(screen.queryByRole('heading')).toBeNull());
    expect(await libraryKeys()).toEqual([]);
  });
});

describe('the choice to keep them', () => {
  it('is remembered, and asks what becomes of those that are kept', async () => {
    await kept({}, {});
    renderApp(<RecentDocuments />);
    await screen.findByText('Document 1');
    await userEvent.click(keeping());
    expect(keeping()).not.toBeChecked();
    expect(isKeepingChosen()).toBe(false);
    expect(question()).toHaveAccessibleName('From now on nothing is added. Remove the 2 documents kept so far as well?');
    await userEvent.click(button('Leave them'));
    expect(rows()).toHaveLength(2);
    await userEvent.click(keeping());
    expect(isKeepingChosen()).toBe(true);
    expect(screen.queryByRole('group')).toBeNull();
    await userEvent.click(keeping());
    await userEvent.click(button('Remove them'));
    await waitFor(() => expect(rows()).toHaveLength(0));
    expect(await libraryKeys()).toEqual([]);
    expect(keeping()).not.toBeChecked();
  });

  it('asks nothing when nothing is kept', async () => {
    renderApp(<RecentDocuments />);
    await waitFor(() => expect(library.get().recent).toEqual([]));
    await userEvent.click(keeping());
    expect(screen.queryByRole('group')).toBeNull();
  });
});

describe('what is not kept', () => {
  it.each([
    ['protected', /because a PDF in it was protected/],
    ['large', /because it is larger than 100 MB/],
    ['room', /because this browser has no room for it/],
    ['failed', /because this browser refused it/],
    ['removed', /because it was removed/],
  ] as const)('is said of the open document when it is %s', async (notKept, words) => {
    editorWith([], blankPages(1));
    openDocument.set({ documentId: 'd9' });
    library.set({ notKept });
    renderApp(<RecentDocuments />);
    expect(screen.getByText(words)).toHaveTextContent(/Download it to keep your changes\.$/);
    await userEvent.click(keeping());
    expect(screen.queryByText(words)).toBeNull();
  });

  it('is everything in a browser that keeps nothing', async () => {
    vi.stubGlobal('indexedDB', undefined);
    renderApp(<RecentDocuments />);
    expect(await screen.findByText(/This browser keeps nothing for this page/)).toBeInTheDocument();
    expect(screen.queryByRole('checkbox')).toBeNull();
  });
});

describe('while a document is open', () => {
  it.each([
    ['open', false],
    ['folded', true],
  ])('the sidebar has the way to them, when it is %s', async (_, folded) => {
    const { rerender } = renderApp(<RecentButton folded={folded} />);
    expect(screen.queryByRole('button')).toBeNull();
    rerender(<></>);
    editorWith([], blankPages(1));
    renderApp(
      <>
        <RecentButton folded={folded} />
        <LibraryHost />
      </>,
    );
    await userEvent.click(button('Recent documents'));
    expect(screen.getByRole('dialog', { name: 'Recent documents' })).toBeInTheDocument();
  });

  it('a command does the same, and before that it does nothing', () => {
    runCommand('recent-documents');
    expect(library.get().dialogOpen).toBe(false);
    editorWith([], blankPages(1));
    runCommand('recent-documents');
    expect(library.get().dialogOpen).toBe(true);
  });

  it('the editor keeps it, for as long as it is there', async () => {
    const { unmount } = renderApp(<LibraryHost />);
    openDocument.set({ documentId: 'd1', pages: blankPages(1) });
    await waitFor(async () => expect(await openLibrary()).not.toBeNull(), { timeout: 2_000 });
    unmount();
    openDocument.set({ documentId: 'd2', pages: blankPages(1) });
    await new Promise(resolve => setTimeout(resolve, 400));
    expect((await libraryKeys()).filter(key => key.startsWith('d2'))).toEqual([]);
  });
});
