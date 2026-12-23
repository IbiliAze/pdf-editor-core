////////////////////////////////////////////////////////////////////////////////??PACKAGES
import { act, cleanup, fireEvent, renderHook, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
////////////////////////////////////////////////////////////////////////////////////??TEST
import { blankPages, editorWith, elements } from '../../../test/editor';
import { renderApp } from '../../../test/harness';
import { element } from '../../../test/pdfs';
////////////////////////////////////////////////////////////////////////////////??CONTEXTS
import { openDocument, type EditorElement, type Page } from '../../document';
import { giveName, type Comment } from '../../markup';
import { commitTyped, editor, markSaved, runCommand } from '../../workspace';
import { useWindowEvents } from '../../workspace/presentation/useWindowEvents';
////////////////////////////////////////////////////////////////////////////////?USE-CASES
import { showInList, useReview } from '../application/comments';
//////////////////////////////////////////////////////////////////////////////////??DOMAIN
import type { FileComment } from '../domain/fileComments';
import { commentsTouched } from '../domain/review';
//////////////////////////////////////////////////////////////////////////////??COMPONENTS
import CommentsPanel from './CommentsPanel';
////////////////////////////////////////////////////////////////////////////////////////??

const T = new Date(2026, 0, 5, 9, 30).getTime();
const WHEN = '5 Jan 2026, 09:30';
const pages = (count: number): Page[] => blankPages(count).map((page, i) => ({ ...page, source: { kind: 'pdf', docId: 'd', pageIndex: i } }));
const note = (id: number, text: string, more: object = {}): EditorElement =>
  element({ id, type: 'note', pageId: 'p1', x: 10, y: id * 30, text, color: '#fde047', name: `c${id}`, at: T, ...more });
const inFile = (name: string, more: Partial<FileComment> = {}): FileComment => ({
  name,
  subtype: 'Text',
  author: 'Sam',
  text: name,
  at: T,
  rect: [50, 200, 70, 220],
  ...more,
});

/** The panel beside these notes of one's own, and these comments on the pages of a file. */
const show = (own: EditorElement[], ...read: FileComment[][]) => {
  editorWith(own, pages(Math.max(1, read.length)));
  useReview.setState({ read: Object.fromEntries((read.length ? read : [[]]).map((comments, i) => [`d/${i}`, { comments, view: [0, 0, 400, 300], unit: 1 }])) });
  return renderApp(<CommentsPanel />);
};

const button = (name: string | RegExp) => screen.queryByRole('button', { name });
const press = (name: string | RegExp) => userEvent.click(screen.getByRole('button', { name }));
const box = (name: string) => screen.queryByRole('textbox', { name });
const card = (name: string | RegExp) => screen.getByRole('button', { name }).closest('li')!;
const cards = () => [...document.querySelectorAll('[data-comment]')].map(each => each.getAttribute('data-comment'));
const review = () => openDocument.get().parts.review?.['d/0'];
const said = (id = 1) => elements().find(el => el.id === id) as unknown as Comment;
const count = () => screen.getByRole('status').textContent;

const scrolled = vi.fn();
beforeEach(() => {
  scrolled.mockClear();
  Element.prototype.scrollIntoView = scrolled;
});

describe('the list of comments', () => {
  it('says what to do when there are none', () => {
    show([]);
    expect(screen.getByText(/^There are no comments yet\. Put down a note/)).toBeInTheDocument();
    expect(count()).toBe('');
    expect(screen.queryByRole('radiogroup')).toBeNull();
  });

  it('has them by page with whom they are from and when, whoever wrote them', () => {
    show(
      [note(1, 'Mine', { author: 'Ada' }), note(2, 'Nameless')],
      [inFile('Theirs', { rect: [50, 285, 70, 295] }), inFile('No name', { author: '', at: undefined })],
      [inFile('Second page')],
    );
    expect(count()).toBe('5 comments');
    const [first, second] = screen.getAllByRole('region');
    expect(within(first).getByRole('heading', { name: 'Page 1' })).toBeInTheDocument();
    expect(
      within(first)
        .getAllByRole('button')
        .map(each => each.getAttribute('aria-label')),
    ).toEqual([`Note by Sam, page 1, ${WHEN}`, `Note by Ada, page 1, ${WHEN}`, `Note by You, page 1, ${WHEN}`, 'Note by No name, page 1, No date']);
    expect(within(second).getByText('Second page')).toBeInTheDocument();
  });

  it('shows what strangers wrote as text and nothing else', () => {
    const { container } = show([], [inFile('a', { text: '<img src=x onerror=alert(1)> https://example.com javascript:alert(1)', author: '<b>Sam</b>' })]);
    expect(screen.getByText('<img src=x onerror=alert(1)> https://example.com javascript:alert(1)')).toBeInTheDocument();
    expect(screen.getByText('<b>Sam</b>')).toBeInTheDocument();
    expect(container.querySelector('img, a, b')).toBeNull();
  });

  it('tells of one without words, one that is hidden, and how one stands', () => {
    show(
      [],
      [
        inFile('a', { text: '', isHidden: true }),
        inFile('b', { answers: 'a', text: 'Yes' }),
        inFile('c', { answers: 'a', state: 'Completed', author: 'Kim' }),
        inFile('d', { subtype: 'Highlight', changed: T + 120_000 }),
      ],
    );
    const one = within(card(/^Note by Sam/));
    for (const text of ['No words', 'Hidden on the page by whoever made the file', 'Resolved by Kim', '1 reply'])
      expect(one.getByText(text)).toBeInTheDocument();
    expect(button('Highlight by Sam, page 1, 5 Jan 2026, 09:32, changed')).toBeInTheDocument();
  });

  it('shows a hundred at first, and the rest when somebody asks or goes there', async () => {
    const many = Array.from({ length: 250 }, (_, i) => inFile(`n${i}`, { rect: [10, 290 - i, 20, 300 - i] }));
    show([], many);
    expect(count()).toBe('250 comments');
    expect(cards()).toHaveLength(100);
    await press('Show 100 more');
    expect(cards()).toHaveLength(200);
    act(() => showInList('d/0/n249'));
    expect(cards()).toHaveLength(250);
    expect(button(/^Show \d+ more/)).toBeNull();
  });

  it('cuts very long words, and shows more of them in the one that is looked at', async () => {
    show([], [inFile('a', { text: 'x'.repeat(30_000) })]);
    const length = () => document.querySelector('[data-comment]')!.textContent!.length;
    expect(length()).toBeLessThan(1000);
    await press(/^Note by Sam/);
    expect(length()).toBeGreaterThan(20_000);
    expect(length()).toBeLessThan(21_000);
  });

  it('says that those of a redacted page will not be in the file', () => {
    show([element({ id: 1, type: 'redact', pageId: 'p1', x: 1, y: 1, w: 9, h: 9 })], [inFile('a')]);
    expect(
      screen.getByText(/^Something is redacted here, so the comments that came with this page will not be in the download, nor what you say to them\.$/),
    ).toBeInTheDocument();
  });

  it('says it at one’s own comment when a redaction was laid over it, and not at one beside it', () => {
    const redaction = element({ id: 9, type: 'redact', pageId: 'p1', x: 5, y: 25, w: 40, h: 20 });
    show([note(1, 'Beneath'), note(5, 'Beside'), redaction]);
    const says = 'A redaction lies over this, so it will not be in the download.';
    expect(within(document.querySelector<HTMLElement>('[data-comment="own/1"]')!).getByText(says)).toBeInTheDocument();
    expect(screen.getAllByText(says)).toHaveLength(1);
  });
});

describe('the filters', () => {
  const some = () =>
    show(
      [note(1, 'Mine', { author: 'Ada' })],
      [inFile('open'), inFile('done'), inFile('x', { answers: 'done', state: 'Completed' }), inFile('y', { answers: 'done', author: '' })],
    );

  it('leave what is open, or what is resolved', async () => {
    some();
    await userEvent.click(screen.getByRole('radio', { name: 'Open' }));
    expect(count()).toBe('2 of 3 comments');
    await userEvent.click(screen.getByRole('radio', { name: 'Resolved' }));
    expect(cards()).toEqual(['d/0/done']);
  });

  it('leave what one person had a part in, also one without a name', async () => {
    some();
    const from = screen.getByRole('combobox', { name: 'From whom' });
    await userEvent.selectOptions(from, 'Ada');
    expect(cards()).toEqual(['own/1']);
    await userEvent.selectOptions(from, 'Without a name');
    expect(cards()).toEqual(['d/0/done']);
    await userEvent.click(screen.getByRole('radio', { name: 'Open' }));
    expect(screen.getByText('None of the comments fits what you chose above.')).toBeInTheDocument();
    await userEvent.selectOptions(from, 'From everybody');
    expect(count()).toBe('2 of 3 comments');
  });

  it('do not ask from whom when all are from one', () => {
    show([], [inFile('a')]);
    expect(screen.queryByRole('combobox')).toBeNull();
  });
});

describe('a comment that is pressed', () => {
  it('is gone to on its page, and selected when it was added here', async () => {
    show([note(1, 'Mine')], [], [inFile('there')]);
    const showPage = vi.spyOn(editor.get(), 'showPage');
    await press(/^Note by You/);
    expect(editor.get().selectedIds).toEqual([1]);
    expect(showPage).toHaveBeenLastCalledWith('p1', 0);
    expect(button(/^Note by You/)).toHaveAttribute('aria-current', 'true');
    // All of the card can be pressed.
    await userEvent.click(screen.getByText('there'));
    expect(showPage).toHaveBeenLastCalledWith('p2', 40);
    expect(editor.get().selectedIds).toEqual([]);
  });

  it('is found in the list when it is pressed on its page, whatever was filtered', () => {
    show([note(1, 'Mine')], [inFile('a')]);
    act(() => useReview.setState({ shown: 'resolved', person: 'Sam' }));
    act(() => showInList('d/0/a'));
    expect(button(/^Note by Sam/)).toHaveFocus();
    expect(useReview.getState()).toMatchObject({ shown: 'all', person: null });
    expect(scrolled).toHaveBeenCalled();
    act(() => editor.set({ selectedIds: [1] }));
    expect(card(/^Note by You/)).toHaveAttribute('data-chosen');
    // To select something is not to leave the page.
    expect(button(/^Note by Sam/)).toHaveFocus();
  });

  it('shows its answers, the last twenty first', async () => {
    show([], [inFile('a'), ...Array.from({ length: 23 }, (_, i) => inFile(`r${i}`, { answers: 'a', at: T + i }))]);
    expect(screen.queryByRole('list', { name: 'Replies' })).toBeNull();
    await press(/^Note by Sam/);
    const replies = () => within(screen.getByRole('list', { name: 'Replies' })).getAllByRole('listitem');
    expect(replies()).toHaveLength(20);
    expect(replies()[0]).toHaveTextContent('r3');
    await press('Show 3 earlier replies');
    expect(replies()).toHaveLength(23);
  });
});

describe('what is said to a comment', () => {
  it('is an answer, and the name is asked for with the first', async () => {
    show([], [inFile('a')]);
    await press(/^Note by Sam/);
    await press('Reply');
    expect(box('Reply')).toHaveFocus();
    expect(button('Reply')).toBeDisabled();
    await userEvent.keyboard('Yes, indeed');
    await userEvent.type(box('Your name')!, 'Ada');
    await press('Reply');
    expect(review()?.threads?.a.replies).toEqual([{ name: expect.any(String), text: 'Yes, indeed', at: expect.any(Number), author: 'Ada' }]);
    expect(screen.getByText('Yes, indeed')).toBeInTheDocument();
    expect(button('Reply')).toHaveFocus();
    await press('Reply');
    expect(box('Your name')).toBeNull();
    await userEvent.keyboard('Twice{Control>}{Enter}{/Control}');
    expect(review()?.threads?.a.replies).toHaveLength(2);
    // Each is one step to undo.
    act(() => void openDocument.get().undo());
    expect(review()?.threads?.a.replies).toHaveLength(1);
  });

  it('is kept while somebody looks at another comment, and not thrown away by one key', async () => {
    show([note(1, 'Mine')], [inFile('a')]);
    await press(/^Note by Sam/);
    await press('Reply');
    await userEvent.keyboard('Half a tho{Escape}');
    expect(box('Reply')).toHaveValue('Half a tho');
    await press(/^Note by You/);
    expect(box('Reply')).toHaveValue('Half a tho');
    await press('Cancel');
    expect(box('Reply')).toBeNull();
    await press('Reply');
    await userEvent.keyboard('{Escape}');
    expect(box('Reply')).toBeNull();
    expect(button('Reply')).toHaveFocus();
    expect(review()).toBeUndefined();
  });

  it('is there again when the list is left and opened later', async () => {
    const { unmount } = show([], [inFile('a')]);
    await press(/^Note by Sam/);
    await press('Reply');
    await userEvent.keyboard('Half a tho');
    unmount();
    renderApp(<CommentsPanel />);
    expect(box('Reply')).toHaveValue('Half a tho');
  });

  it('is left open when the tab is about to be closed, which is held back for it', async () => {
    show([], [inFile('a')]);
    renderHook(useWindowEvents);
    markSaved();
    const isHeldBack = (): boolean => {
      const leaving = new Event('beforeunload', { cancelable: true });
      act(() => void window.dispatchEvent(leaving));
      return leaving.defaultPrevented;
    };
    await press(/^Note by Sam/);
    await press('Reply');
    expect(isHeldBack()).toBe(false);
    await userEvent.keyboard('Half a tho');
    expect(isHeldBack()).toBe(true);
    expect(box('Reply')).toHaveValue('Half a tho');
    expect(review()).toBeUndefined();
  });

  it('takes the name that was typed beside it along when the document is downloaded', async () => {
    const { unmount } = show([], [inFile('a'), inFile('b', { rect: [50, 100, 70, 120] })]);
    for (const [key, name] of [
      ['a', ''],
      ['b', 'Ada'],
    ] as const) {
      const one = within(document.querySelector<HTMLElement>(`[data-comment="d/0/${key}"]`)!);
      await userEvent.click(one.getByRole('button', { name: /^Note by Sam/ }));
      await userEvent.click(one.getByRole('button', { name: 'Reply' }));
      await userEvent.keyboard('Half a tho');
      if (name) await userEvent.type(one.getByRole('textbox', { name: 'Your name' }), name);
    }
    // It is there again as well when the list was left meanwhile.
    unmount();
    renderApp(<CommentsPanel />);
    expect(screen.getAllByRole('textbox', { name: 'Your name' }).map(field => (field as HTMLInputElement).value)).toEqual(['', 'Ada']);
    act(commitTyped);
    expect(['a', 'b'].map(key => review()?.threads?.[key].replies?.map(({ text, author }) => [text, author]))).toEqual([
      [['Half a tho', 'Ada']],
      [['Half a tho', 'Ada']],
    ]);
    expect(screen.getByText('You sign as Ada')).toBeInTheDocument();
    expect(box('Your name')).toBeNull();
  });

  it('asks for the name no more once it was given elsewhere, and does not take it away', async () => {
    show([], [inFile('a')]);
    await press(/^Note by Sam/);
    await press('Reply');
    await userEvent.keyboard('Yes');
    act(() => giveName('Ada'));
    expect(box('Your name')).toBeNull();
    await press('Reply');
    expect(review()?.threads?.a.replies).toMatchObject([{ text: 'Yes', author: 'Ada' }]);
    expect(screen.getByText('You sign as Ada')).toBeInTheDocument();
  });

  it('can be copied when the comment is gone that it was for, until it is thrown away', async () => {
    show([note(1, 'Mine')], [inFile('a')]);
    await press(/^Note by Sam/);
    await press('Reply');
    await userEvent.keyboard('Half a tho');
    scrolled.mockClear();
    act(() => openDocument.get().setParts({ removedComments: { 'd/0': ['a'] } }));
    // Whoever is further down in the list would not see it.
    expect(scrolled.mock.contexts.map(each => (each as Element).closest('section')?.getAttribute('aria-label'))).toContain('Not posted');
    const gone = within(screen.getByRole('region', { name: 'Not posted' }));
    const words = gone.getByRole('textbox', { name: 'What you were writing' });
    expect(words).toHaveValue('Half a tho');
    expect(words).toHaveAttribute('readonly');
    expect(box('Reply')).toBeNull();
    const written = vi.fn(async () => undefined).mockRejectedValueOnce(new Error('Not allowed.'));
    vi.stubGlobal('navigator', Object.assign(Object.create(navigator), { clipboard: { writeText: written } }));
    await userEvent.click(gone.getByRole('button', { name: 'Copy' }));
    expect(gone.getByRole('status')).toHaveTextContent('This browser did not allow it');
    await userEvent.click(gone.getByRole('button', { name: 'Copy' }));
    expect(written).toHaveBeenLastCalledWith('Half a tho');
    expect(gone.getByRole('status')).toHaveTextContent('Copied');
    // The comment may come back.
    act(() => openDocument.get().setParts({ removedComments: {} }));
    expect(box('Reply')).toHaveValue('Half a tho');
    expect(screen.queryByRole('region', { name: 'Not posted' })).toBeNull();
    act(() => openDocument.get().setParts({ removedComments: { 'd/0': ['a'] } }));
    await press('Throw away');
    expect(useReview.getState().drafts).toEqual([]);
    expect(screen.queryByRole('region', { name: 'Not posted' })).toBeNull();
    expect(document.activeElement).not.toBe(document.body);
  });

  it('is not said to be without its comment while that was not read yet, or where nothing was typed', async () => {
    show([], [inFile('a')], [inFile('b')]);
    act(() => useReview.setState(({ read }) => ({ read: { 'd/0': read['d/0'] }, isReading: true, drafts: [{ key: 'd/1/b', text: 'Half' }] })));
    expect(screen.queryByRole('region', { name: 'Not posted' })).toBeNull();
    act(() => useReview.setState({ drafts: [{ key: 'd/0/gone', text: ' ' }] }));
    expect(screen.queryByRole('region', { name: 'Not posted' })).toBeNull();
    // A change of an answer that was taken out.
    act(() => useReview.setState({ drafts: [{ key: 'd/0/a', name: 'gone', text: 'Half' }] }));
    expect(screen.getByRole('region', { name: 'Not posted' })).toBeInTheDocument();
  });

  it('is not closed by Escape when the comment says something else by now', async () => {
    show([note(1, 'Before')]);
    act(() => openDocument.get().commit(s => ({ ...s, elements: [note(1, 'After')] })));
    await press(/^Note by You/);
    await press('Edit the comment');
    act(() => void openDocument.get().undo());
    expect(said().text).toBe('Before');
    await userEvent.type(box('Change the comment')!, '{Escape}');
    expect(box('Change the comment')).toHaveValue('After');
    await press('Save');
    expect(said().text).toBe('After');
  });

  it('is seen wherever it is: on a card that is not chosen, in an answer from long ago, under a choice that hides its comment, and far down', async () => {
    const replies = Array.from({ length: 25 }, (_, i) => ({ name: `r${i}`, text: `Answer ${i}`, at: T + i }));
    const many = Array.from({ length: 150 }, (_, i) => inFile(`n${i}`, { rect: [50, 290 - i, 70, 295 - i] }));
    show([note(1, 'Mine', { replies })], many);
    const drafts = [
      { key: 'own/1', name: 'r2', text: 'Other words', before: 'Answer 2' },
      { key: 'd/0/n140', text: 'Half' },
      { key: 'd/0/n3', text: 'The last one' },
    ];
    act(() => useReview.setState({ drafts, chosen: 'd/0/n3' }));
    const mine = within(card(/^Note by You/));
    expect(mine.getByRole('textbox', { name: 'Change the comment' })).toHaveValue('Other words');
    expect(mine.getByText('You have not finished writing here')).toBeInTheDocument();
    // The others of its answers are shown when it is chosen.
    expect(mine.queryByText('Answer 24')).toBeNull();
    const last = within(document.querySelector<HTMLElement>('[data-comment="d/0/n140"]')!);
    expect(last.getByRole('textbox', { name: 'Reply' })).toHaveValue('Half');
    expect(last.getByText('You have not finished writing here')).toBeInTheDocument();
    // Where somebody is, the box says it.
    expect(screen.getAllByText('You have not finished writing here')).toHaveLength(2);

    await userEvent.click(mine.getByRole('button', { name: /^Note by You/ }));
    expect(mine.getByRole('textbox', { name: 'Change the comment' })).toHaveValue('Other words');
    expect(mine.getByText('Answer 24')).toBeInTheDocument();
    expect(mine.queryByText('Answer 1')).toBeNull();
    expect(mine.getByRole('button', { name: 'Show 4 earlier replies' })).toBeInTheDocument();

    await userEvent.click(screen.getByRole('radio', { name: 'Resolved' }));
    expect(cards().toSorted()).toEqual(['d/0/n140', 'd/0/n3', 'own/1']);
    act(() => useReview.setState({ drafts: [] }));
    expect(cards()).toEqual([]);
  });

  it('is not said to be unfinished while nothing was changed, and does not keep its comment in the list', async () => {
    show([note(1, 'Mine'), note(2, 'Another', { author: 'Kim' })]);
    await press(/^Note by You/);
    await press('Edit the comment');
    await press(/^Note by Kim/);
    expect(box('Change the comment')).toHaveValue('Mine');
    expect(screen.queryByText('You have not finished writing here')).toBeNull();
    await userEvent.click(screen.getByRole('radio', { name: 'Resolved' }));
    expect(cards()).toEqual([]);
  });

  it('keeps its comment in the list for as long as somebody is in it, whatever it says', async () => {
    show([note(1, 'Mine')]);
    await press(/^Note by You/);
    await press('Edit the comment');
    await userEvent.type(box('Change the comment')!, '!');
    await userEvent.click(screen.getByRole('radio', { name: 'Resolved' }));
    await userEvent.type(box('Change the comment')!, '{Backspace}');
    expect(box('Change the comment')).toHaveValue('Mine');
    expect(cards()).toEqual(['own/1']);
  });

  it('is put aside for a change of the comment only when nothing was typed', async () => {
    show([note(1, 'Mine')]);
    await press(/^Note by You/);
    await press('Reply');
    act(() => useReview.setState(({ drafts }) => ({ drafts: [...drafts] })));
    expect(useReview.getState().drafts).toHaveLength(1);
    await press('Cancel');
    await press('Edit the comment');
    expect(box('Change the comment')).toHaveValue('Mine');
    expect(useReview.getState().drafts).toHaveLength(1);
  });

  it('does not end while a letter is being put together', async () => {
    show([note(1, 'Mine')]);
    await press(/^Note by You/);
    await press('Reply');
    fireEvent.keyDown(box('Reply')!, { key: 'Escape', isComposing: true });
    expect(box('Reply')).toBeInTheDocument();
    fireEvent.keyDown(box('Reply')!, { key: 'Enter', ctrlKey: true });
    expect(box('Reply')).toBeInTheDocument();
  });

  it('may be that it is resolved, and that it is open again', async () => {
    giveName('Ada');
    show([note(1, 'Mine')], [inFile('a')]);
    await press(/^Note by Sam/);
    await press('Resolve');
    expect(screen.getByText('Resolved by Ada')).toBeInTheDocument();
    expect(button('Open again')).toHaveFocus();
    await press('Open again');
    expect(screen.queryByText(/^Resolved by/)).toBeNull();
    expect(review()?.threads?.a.states?.map(({ state, author }) => [state, author])).toEqual([
      ['Completed', 'Ada'],
      ['None', 'Ada'],
    ]);
    await press(/^Note by You/);
    await press('Resolve');
    expect(said().states).toMatchObject([{ state: 'Completed' }]);
  });
});

describe('the words of a comment', () => {
  it('can be changed when they are one’s own, in the document and in a file', async () => {
    giveName('Sam');
    show([note(1, 'Mine')], [inFile('a'), inFile('r', { answers: 'a' }), inFile('b', { author: 'Kim' })]);
    await press(/^Note by You/);
    await press('Edit the comment');
    await userEvent.type(box('Change the comment')!, ' too');
    await press('Save');
    expect(said()).toMatchObject({ text: 'Mine too', changed: expect.any(Number) });
    expect(button('Reply')).toHaveFocus();

    await press(/^Note by Sam/);
    await press('Edit the comment');
    await userEvent.clear(box('Change the comment')!);
    expect(button('Save')).toBeDisabled();
    await userEvent.type(box('Change the comment')!, 'New');
    await press('Save');
    await press('Edit the reply by Sam');
    await userEvent.type(box('Change the comment')!, '!');
    await press('Save');
    expect(review()?.texts).toMatchObject({ a: { text: 'New' }, r: { text: 'r!' } });

    await press(/^Note by Kim/);
    expect(button('Edit the comment')).toBeNull();
  });

  it('leave nothing to undo when they are saved as they were', async () => {
    show([note(1, 'Mine')]);
    await press(/^Note by You/);
    await press('Edit the comment');
    await press('Save');
    expect(openDocument.get().past).toEqual([]);
    expect(box('Change the comment')).toBeNull();
  });

  it('can be changed in one’s own answer to somebody else, and that can be removed', async () => {
    giveName('Ada');
    show([], [inFile('a')]);
    await press(/^Note by Sam/);
    await press('Reply');
    await userEvent.keyboard('Yes{Control>}{Enter}{/Control}');
    await press('Edit the reply by Ada');
    await userEvent.type(box('Change the comment')!, ' and no{Control>}{Enter}{/Control}');
    expect(review()?.threads?.a.replies).toMatchObject([{ text: 'Yes and no', changed: expect.any(Number) }]);
    await press('Remove the reply by Ada');
    expect(review()?.threads?.a.replies).toEqual([]);
    expect(button('Reply')).toHaveFocus();
  });
});

describe('a comment that is removed', () => {
  const remove = 'Remove the comment and its replies';
  const removed = () => openDocument.get().parts.removedComments;

  it('goes with its answers, and the focus goes to the next one', async () => {
    show([], [inFile('a'), inFile('r', { answers: 'a' }), inFile('b', { author: 'Kim', rect: [50, 100, 70, 120] })]);
    await press(/^Note by Sam/);
    await press(remove);
    expect(removed()).toEqual({ 'd/0': ['a', 'r'] });
    expect(commentsTouched(openDocument.get().parts)).toBe(1);
    expect(cards()).toEqual(['d/0/b']);
    expect(button(/^Note by Kim/)).toHaveFocus();
    await press(/^Note by Kim/);
    await press(remove);
    expect(cards()).toEqual([]);
    expect(screen.getByRole('status').parentElement).toHaveFocus();
    act(() => void openDocument.get().undo());
    expect(cards()).toEqual(['d/0/b']);
  });

  it('is a note, or what was said about a mark, which stays', async () => {
    show([
      note(1, 'Mine'),
      element({ id: 2, type: 'highlight', pageId: 'p1', x: 1, y: 200, w: 9, h: 9, color: '#fde047', comment: { text: 'Here', at: T, name: 'c' } }),
    ]);
    await press(/^Note by You/);
    await press(remove);
    await press(/^Highlight by You/);
    await press(remove);
    expect(elements()).toEqual([expect.objectContaining({ id: 2, type: 'highlight' })]);
    expect(elements()[0]).not.toHaveProperty('comment');
  });

  it('may be an answer by itself', async () => {
    show(
      [],
      [
        inFile('a'),
        inFile('r', { answers: 'a', author: 'Kim' }),
        inFile('s', { answers: 'r', state: 'Rejected' }),
        inFile('rr', { answers: 'r', text: 'Stays' }),
      ],
    );
    await press(/^Note by Sam/);
    await press('Remove the reply by Kim');
    expect(removed()).toEqual({ 'd/0': ['r', 's'] });
    expect(screen.getByText('Stays')).toBeInTheDocument();
  });
});

describe('the name at the foot of the list', () => {
  it('can be given and changed at any time, and signs what has none', async () => {
    show([note(1, 'Mine')]);
    expect(screen.getByText('You sign without a name')).toBeInTheDocument();
    await press('Give a name');
    expect(box('Your name')).toHaveFocus();
    await userEvent.keyboard('Ada{Enter}');
    expect(screen.getByText('You sign as Ada')).toBeInTheDocument();
    expect(button('Change')).toHaveFocus();
    expect(said()).toMatchObject({ author: 'Ada' });
    await press('Change');
    expect(box('Your name')).toHaveValue('Ada');
    await userEvent.keyboard('m{Escape}');
    expect(screen.getByText('You sign as Ada')).toBeInTheDocument();
    await press('Change');
    await userEvent.clear(box('Your name')!);
    await press('Save');
    expect(screen.getByText('You sign without a name')).toBeInTheDocument();
    await press('Give a name');
    await press('Cancel');
    expect(box('Your name')).toBeNull();
  });
});

describe('the button for another comment', () => {
  it('puts a note on the page, and makes way for it on a phone', async () => {
    show([]);
    editor.get().openPanel('comments');
    await press('Comment on this page');
    expect(elements()).toMatchObject([{ type: 'note', pageId: 'p1' }]);
    expect(editor.get().panel).toBe('comments');
    cleanup();
    vi.stubGlobal('matchMedia', () => ({ matches: true, addEventListener: () => {}, removeEventListener: () => {} }));
    show([]);
    editor.get().openPanel('comments');
    await press('Comment on this page');
    expect(editor.get().panel).toBeNull();
  });
});

describe('the commands', () => {
  it('open the list with the focus in it, and go to the comment of what is selected', async () => {
    show([note(1, 'Mine')]);
    act(() => runCommand('show-comments'));
    expect(editor.get().panel).toBe('comments');
    expect(screen.getByRole('status').parentElement).toHaveFocus();
    act(() => runCommand('show-comment'));
    expect(useReview.getState().chosen).toBeNull();
    act(() => editor.set({ selectedIds: [1] }));
    act(() => runCommand('show-comment'));
    expect(button(/^Note by You/)).toHaveFocus();
  });

  it('take the focus once, and not again when the list is opened later', () => {
    const { unmount } = show([note(1, 'Mine')]);
    act(() => showInList('own/1'));
    expect(button(/^Note by You/)).toHaveFocus();
    unmount();
    renderApp(<CommentsPanel />);
    expect(card(/^Note by You/)).toHaveAttribute('data-chosen');
    expect(document.body).toHaveFocus();
  });
});
