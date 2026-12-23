////////////////////////////////////////////////////////////////////////////////??PACKAGES
import { act, fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { PDFDocument } from '@cantoo/pdf-lib';
////////////////////////////////////////////////////////////////////////////////////??TEST
import { LEASE, pdf, rows } from '../../../test/comparedFiles';
import { finish, redactedSheet, sheet, type Line } from '../../../test/comparing';
import { freshEditor } from '../../../test/editor';
import { fileOf, installEngine, openBytes } from '../../../test/engine';
import { createFakeApi, refusal } from '../../../test/fakeApi';
import { renderApp } from '../../../test/harness';
import { installIndexedDb } from '../../../test/indexedDb';
////////////////////////////////////////////////////////////////////////////////??CONTEXTS
import { editor, runCommand } from '../../workspace';
import Editor from '../../workspace/presentation/Editor';
////////////////////////////////////////////////////////////////////////////////?USE-CASES
import { comparison } from '../application/comparison';
//////////////////////////////////////////////////////////////////////////////////??DOMAIN
import { pairPages } from '../domain/pairing';
import { findText } from '../domain/textChanges';
import { tellWords } from '../domain/wordChanges';
////////////////////////////////////////////////////////////////////////////////////////??

const earlier = () => pdf([rows(LEASE.map(line => line.replace('30', '60').replace(' alone', '')))]);

const view = () => screen.queryByRole('dialog', { name: 'Compare two PDFs' });
const button = (name: string | RegExp) => within(view() as HTMLElement).getByRole('button', { name });
/** What the list says, each as a screen reader says it. */
const listed = (): string[] => [...document.querySelectorAll('[data-change]')].map(({ textContent }) => textContent as string);
const chosen = (): string | null | undefined => document.querySelector('[data-change][aria-current]')?.textContent;
const choose = async (bytes: Uint8Array, name = 'earlier.pdf'): Promise<void> => {
  await userEvent.upload(screen.getByLabelText('The PDF to compare with'), fileOf(bytes, name));
};
/** Reading two files takes a while on a busy build runner. */
const PATIENT = { timeout: 15_000 };
const found = (title = '2 changes') => screen.findByRole('heading', { name: title }, PATIENT);
const compared = async (): Promise<void> => {
  await choose(await earlier());
  await found();
  // A list is put together a moment after its title.
  await screen.findByText(/^This page could not be drawn/, undefined, PATIENT);
};
/** A window as wide as a phone's. jsdom lays nothing out, so this is the media query and no more. */
const onPhone = (): void => {
  vi.stubGlobal('matchMedia', (query: string) => ({
    matches: query.startsWith('not all'),
    media: query,
    addEventListener: () => undefined,
    removeEventListener: () => undefined,
  }));
};

const FIRST = 'Page 1: “60 days” became “30 days”';
const SECOND = 'Page 1: “alone” was put into “the tenant alone.”';

const show = async (): Promise<void> => {
  createFakeApi()
    .install()
    .on('getAccount', refusal(401, 'unauthenticated', 'Sign in first.'));
  installEngine();
  // The page needs its own canvases, and those draw nothing here. So only the words are compared, and the view says so.
  vi.mocked(document.createElement).mockRestore();
  installIndexedDb();
  freshEditor();
  await openBytes(await pdf([rows(LEASE)]), 'lease.pdf');
  renderApp(<Editor />);
  act(() => runCommand('compare'));
};

describe('choosing the other PDF', () => {
  it('says what is compared and that nothing is sent, with the focus on what to press', async () => {
    await show();
    expect(view()).toHaveAttribute('aria-modal', 'true');
    expect(view()).toHaveTextContent('lease is compared as it is now, with all that you changed.');
    expect(view()).toHaveTextContent('It is never sent anywhere, it is not kept, and nothing of it is added to your document.');
    await waitFor(() => expect(button('Choose a PDF')).toHaveFocus());
    const asked = vi.spyOn(screen.getByLabelText<HTMLInputElement>('The PDF to compare with'), 'click');
    await userEvent.keyboard('{Enter}');
    expect(asked).toHaveBeenCalledOnce();
  });

  it('takes a file that is dropped, and one that is dropped beside its place does not take the place of the editor', async () => {
    await show();
    const place = screen.getByRole('heading', { name: 'Choose the PDF to compare with' }).parentElement as HTMLElement;
    fireEvent.dragOver(place);
    expect(place).toHaveAttribute('data-over');
    fireEvent.dragLeave(place);
    expect(place).not.toHaveAttribute('data-over');
    // `false` says that the browser was told not to open it.
    expect(fireEvent.drop(screen.getByRole('heading', { name: 'Compare two PDFs' }), { dataTransfer: { files: [] } })).toBe(false);
    expect(fireEvent.drop(place, { dataTransfer: { files: [] } })).toBe(false);
    expect(comparison.get().stage).toBe('choosing');
    fireEvent.drop(place, { dataTransfer: { files: [fileOf(await earlier())] } });
    expect(await found()).toBeInTheDocument();
  });

  it('says what to do about a file that is no PDF', async () => {
    await show();
    await choose(new TextEncoder().encode('hello'), 'notes.pdf');
    expect(await screen.findByRole('alert', undefined, PATIENT)).toHaveTextContent('That file could not be read as a PDF. Choose another one.');
    await choose(await earlier());
    expect(await found()).toBeInTheDocument();
  });

  it('asks for a password over the view, and Escape then takes only the question away', async () => {
    await show();
    const doc = await PDFDocument.load(await earlier());
    doc.encrypt({ userPassword: 'open sesame', ownerPassword: 'owner' });
    const bytes = await doc.save();
    await choose(bytes);
    const field = await screen.findByLabelText('Password', undefined, PATIENT);
    await waitFor(() => expect(field).toHaveFocus());
    await userEvent.keyboard('{Escape}');
    expect(screen.queryByLabelText('Password')).not.toBeInTheDocument();
    expect(view()).toBeInTheDocument();
    await choose(bytes);
    await userEvent.type(await screen.findByLabelText('Password', undefined, PATIENT), 'open sesame');
    await userEvent.click(within(screen.getByRole('dialog', { name: 'This PDF is protected' })).getByRole('button', { name: 'Open' }));
    expect(await found()).toBeInTheDocument();
  });

  it('is closed with Escape, and the focus is in the document again', async () => {
    await show();
    await waitFor(() => expect(button('Choose a PDF')).toHaveFocus());
    await userEvent.keyboard('{Escape}');
    expect(view()).not.toBeInTheDocument();
    expect(comparison.get().stage).toBe('closed');
    expect(document.querySelector('main')).toHaveFocus();
  });

  it('gives the focus back to the button that it was opened with', async () => {
    await show();
    await userEvent.keyboard('{Escape}');
    act(() => editor.set({ panel: 'document' }));
    const opener = await screen.findByRole('button', { name: 'Compare with another PDF…' });
    await userEvent.click(opener);
    expect(view()).toBeInTheDocument();
    await userEvent.click(button('Close the comparison'));
    expect(view()).not.toBeInTheDocument();
    expect(opener).toHaveFocus();
  });
});

describe('what was found', () => {
  it('is listed in words with its page, and says what could not be compared and what is not', async () => {
    await show();
    await compared();
    expect(listed()).toEqual([FIRST, SECOND]);
    const list = screen.getByRole('complementary', { name: 'Changes' });
    expect(within(list).getByRole('heading', { name: 'Page 1' })).toBeInTheDocument();
    expect(list).toHaveTextContent('1 page could not be compared in full. What was left out is said with the page.');
    expect(list).toHaveTextContent('This page could not be drawn in the later PDF, so only its words were compared.');
    expect(list).toHaveTextContent('Not compared: links, form scripts, attachments, bookmarks, what is written in comments, hidden text');
    expect(within(list).getAllByRole('status')[0]).toHaveTextContent('The comparison is done. 2 changes. 1 page could not be compared in full.');
  });

  it('is gone through with the arrows, and the Tab key passes the list in one step', async () => {
    await show();
    await compared();
    const [first, second] = document.querySelectorAll<HTMLElement>('[data-change]');
    expect([first.tabIndex, second.tabIndex]).toEqual([0, -1]);
    const scrolled = vi.spyOn(Element.prototype, 'scrollIntoView');
    act(() => first.focus());
    await userEvent.keyboard('{ArrowDown}');
    expect(second).toHaveFocus();
    expect(chosen()).toBe(SECOND);
    expect(scrolled.mock.contexts).toEqual([second]);
    expect([first.tabIndex, second.tabIndex]).toEqual([-1, 0]);
    await userEvent.keyboard('{ArrowDown}');
    expect(second).toHaveFocus();
    await userEvent.keyboard('{Home}');
    expect(first).toHaveFocus();
    await userEvent.keyboard('{End}');
    expect(chosen()).toBe(SECOND);
    await userEvent.keyboard('{ArrowUp}');
    expect(chosen()).toBe(FIRST);
    await userEvent.keyboard('x');
    expect(first).toHaveFocus();
  });

  it('is gone through with the buttons over the list, or by pressing one', async () => {
    await show();
    await compared();
    await userEvent.click(button('Next change'));
    expect(chosen()).toBe(FIRST);
    await userEvent.click(button('Next change'));
    expect(chosen()).toBe(SECOND);
    await userEvent.click(button('Previous change'));
    expect(chosen()).toBe(FIRST);
    await userEvent.click(button(SECOND));
    expect(chosen()).toBe(SECOND);
  });

  it('is read the other way round when the open one is the earlier', async () => {
    await show();
    await compared();
    const names = () => [...document.querySelectorAll('[data-role] > span')].map(({ textContent }) => textContent).filter(Boolean);
    expect(names()).toEqual(['Earlier', 'earlier', 'Later', 'lease (open now)']);
    await userEvent.click(button('Swap earlier and later'));
    expect(listed()).toEqual(['Page 1: “30 days” became “60 days”', 'Page 1: “alone” was taken out of “the tenant alone.”']);
    expect(names()).toEqual(['Earlier', 'lease (open now)', 'Later', 'earlier']);
  });

  it('is copied as text by whoever wants to keep it', async () => {
    await show();
    await compared();
    const user = userEvent.setup();
    await user.click(button('Copy the list'));
    expect(await screen.findByText('Copied')).toBeInTheDocument();
    const text = await navigator.clipboard.readText();
    expect(text).toContain(`Changes from “earlier” to “lease”\n\n${FIRST}\n${SECOND}\nPage 1: This page could not be drawn`);
    expect(text).toContain('Not compared: links');
    vi.spyOn(navigator.clipboard, 'writeText').mockRejectedValue(new Error('no'));
    await user.click(button('Copy the list'));
    expect(await screen.findByText('This browser did not allow it')).toBeInTheDocument();
  });

  it('has nothing in it that is redacted, read either way, for no eye and for no screen reader', async () => {
    const lines = (name: string, last: string): Line[] => [`${name} is the tenant.`, ...LEASE, last].map((text, i) => [text, 50, 100 + i * 18]);
    const [a, b] = [[redactedSheet(lines('Marker Person', 'The keys are left at the door.'), /Marker Person/g)], [sheet(lines('Marker Person', 'MARKER PERSON has the keys.'))]];
    const pairs = finish(pairPages(a, b));
    const { changes } = finish(tellWords(finish(findText(a, b, pairs)), pairs, a, b));
    await show();
    await compared();
    act(() => comparison.set({ pairs, changes: changes.map((change, i) => ({ ...change, id: `change-${i}` })), notes: [] }));
    const user = userEvent.setup();
    for (const said of ['“[redacted] has the keys” became “The keys are left at the door”', '“The keys are left at the door” became “[redacted] has the keys”']) {
      await waitFor(() => expect(listed()).toEqual(['Page 1: This place is redacted in the open PDF and was not compared', `Page 1: ${said}`]));
      expect(document.documentElement.outerHTML).not.toMatch(/Marker|Person/i);
      await user.click(button('Copy the list'));
      expect(await navigator.clipboard.readText()).toContain('[redacted] has the keys');
      expect(await navigator.clipboard.readText()).not.toMatch(/Marker|Person/i);
      await user.click(button('Swap earlier and later'));
    }
  });

  it('has the focus as soon as a file is chosen, so that the next key does not go to the page behind it', async () => {
    await show();
    await waitFor(() => expect(button('Choose a PDF')).toHaveFocus());
    await choose(await earlier());
    await waitFor(() => expect(view()).toHaveFocus());
    await found();
    expect(view()).toContainElement(document.activeElement as HTMLElement);
    await userEvent.click(button('Choose another PDF'));
    await waitFor(() => expect(button('Choose a PDF')).toHaveFocus());
  });

  it('gives way to another PDF', async () => {
    await show();
    await compared();
    await userEvent.click(button('Choose another PDF'));
    expect(screen.getByRole('heading', { name: 'Choose the PDF to compare with' })).toBeInTheDocument();
    await choose(await pdf([rows(LEASE)]));
    expect(await found('No changes were found')).toBeInTheDocument();
    expect(button('Next change')).toBeDisabled();
  });
});

describe('on a phone', () => {
  it('shows the list or the pages, and goes from change to change under the pages', async () => {
    onPhone();
    await show();
    await compared();
    const list = screen.getByRole('complementary', { name: 'Changes' });
    const pages = (view() as HTMLElement).querySelector<HTMLElement>('section[aria-label="Pages"]') as HTMLElement;
    expect([list.hidden, pages.hidden]).toEqual([false, true]);
    await userEvent.click(within(list).getByRole('button', { name: FIRST }));
    expect([list.hidden, pages.hidden]).toEqual([true, false]);
    const bar = within(screen.getByRole('group', { name: 'Go through the changes' }));
    expect(bar.getByRole('status')).toHaveTextContent('1 of 2: “60 days” became “30 days”');
    expect(bar.getByRole('button', { name: 'Previous change' })).toBeDisabled();
    await userEvent.click(bar.getByRole('button', { name: 'Next change' }));
    expect(bar.getByRole('status')).toHaveTextContent('2 of 2');
    expect(bar.getByRole('button', { name: 'Next change' })).toBeDisabled();
    await userEvent.click(bar.getByRole('button', { name: 'Previous change' }));
    expect(bar.getByRole('status')).toHaveTextContent('1 of 2');
    // Two pages beside each other would be too small to read.
    expect(screen.getByRole('radio', { name: 'Overlaid' })).toBeChecked();
    await userEvent.click(screen.getByRole('radio', { name: 'Side by side' }));
    expect(screen.queryByRole('slider')).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole('radio', { name: 'Changes' }));
    expect(list.hidden).toBe(false);
    await userEvent.click(within(list).getByRole('button', { name: 'Swap earlier and later' }));
    expect(listed()[0]).toBe('Page 1: “30 days” became “60 days”');
    await userEvent.click(within(list).getByRole('button', { name: 'Choose another PDF' }));
    expect(screen.getByRole('heading', { name: 'Choose the PDF to compare with' })).toBeInTheDocument();
  });
});
