////////////////////////////////////////////////////////////////////////////////??PACKAGES
import { act, fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { MockInstance } from 'vitest';
////////////////////////////////////////////////////////////////////////////////////??TEST
import { blankPages, editorWith } from '../../../test/editor';
import { renderApp } from '../../../test/harness';
import { wordsOn } from '../../../test/words';
////////////////////////////////////////////////////////////////////////////////??CONTEXTS
import { openDocument, type Page, type PageText } from '../../document';
import { editor } from '../../workspace';
import { startTask } from '../../workspace/application/tasks';
////////////////////////////////////////////////////////////////////////////////?USE-CASES
import { askToRecognise } from '../application/pages';
import * as recognising from '../application/recognise';
//////////////////////////////////////////////////////////////////////////////////??DOMAIN
import type { RecognisedPage } from '../domain/recognised';
//////////////////////////////////////////////////////////////////////////////??COMPONENTS
import ReadingCard from './ReadingCard';
import RecogniseDialog from './RecogniseDialog';
import RecognisedSection from './RecognisedSection';
////////////////////////////////////////////////////////////////////////////////////////??

const { useRecognition } = recognising;
const NONE: PageText = { lines: [], blocks: [] };
const scans = (count: number): Page[] => blankPages(count).map((page, pageIndex) => ({ ...page, source: { kind: 'pdf', docId: 'd', pageIndex } }));
const read = (words: number, sure = 95, unsure = 0): RecognisedPage => ({
  sure,
  unsure,
  runs: words
    ? [{ turn: 0, lean: 0, text: Array.from({ length: words }, () => 'heron').join(' '), places: Array.from({ length: 4 + words * 2 }, () => 10) }]
    : [],
});
const button = (name: string | RegExp) => screen.getByRole('button', { name });
const dialog = () => screen.queryByRole('dialog', { name: 'Recognise text' });
const status = () => within(dialog()!).getByRole('status').textContent;

beforeEach(() => {
  editorWith([], scans(4));
  // The second page has text of its own.
  openDocument.set({ pageText: { p1: NONE, p2: wordsOn('p2', [['The heron', 40, 250]]), p3: NONE, p4: NONE } });
});

describe('asking what to read', () => {
  let recognise: MockInstance<typeof recognising.recognise>;
  beforeEach(() => {
    recognise = vi.spyOn(recognising, 'recognise').mockResolvedValue();
  });
  const open = () => {
    const shown = renderApp(<RecogniseDialog />);
    act(askToRecognise);
    return shown;
  };

  it('offers the pages without text, and says what it can and cannot do', async () => {
    open();
    expect(screen.getByRole('combobox', { name: 'Pages' })).toHaveDisplayValue('Pages without text (3)');
    expect(status()).toBe('3 pages, a few seconds for each.');
    expect(within(dialog()!).getByText(/no page is sent anywhere/)).toBeInTheDocument();
    expect(within(dialog()!).getByText(/It will miss some words and misread others.* Find and Redact do not find those\./)).toBeInTheDocument();
    await userEvent.click(button('Recognise'));
    expect(recognise).toHaveBeenCalledWith(['p1', 'p3', 'p4'], 'eng');
    expect(dialog()).toBeNull();
  });

  it('reads this page, or pages by number, in the language that is chosen', async () => {
    open();
    const pages = screen.getByRole('combobox', { name: 'Pages' });
    const language = screen.getByRole('combobox', { name: 'Language of the words' });
    expect(language).toHaveAccessibleDescription('The first time, about 5 MB is loaded from this site.');
    await userEvent.selectOptions(language, 'Polish');
    expect(language).toHaveAccessibleDescription('The first time, about 7 MB is loaded from this site.');
    await userEvent.selectOptions(pages, 'This page (1)');
    expect(status()).toBe('1 page, a few seconds for each.');
    await userEvent.selectOptions(pages, 'Pages by number');
    const range = screen.getByRole('textbox', { name: 'Page numbers' });
    await userEvent.clear(range);
    await userEvent.type(range, '9');
    expect(range).toHaveAccessibleDescription(expect.stringContaining('There is no page to read in that range.'));
    expect(button('Recognise')).toBeDisabled();
    // The field says what is wrong. "0 pages, a few seconds for each" would be one thing too many.
    expect(status()).toBe('');
    await userEvent.clear(range);
    await userEvent.type(range, '2-3');
    expect(status()).toBe('2 pages, a few seconds for each. Where a page has text of its own, only words that are not in it are added.');
    await userEvent.click(button('Recognise'));
    expect(recognise).toHaveBeenCalledWith(['p2', 'p3'], 'pol');
    // And that language is the one that is offered the next time.
    act(askToRecognise);
    expect(screen.getByRole('combobox', { name: 'Language of the words' })).toHaveDisplayValue('Polish');
  });

  it('waits until every page was looked at before it says which have no text', async () => {
    const ensureAllPageText = vi.fn();
    openDocument.set({ pageText: { p1: NONE }, ensureAllPageText });
    open();
    expect(ensureAllPageText).toHaveBeenCalledOnce();
    expect(status()).toBe('Looking for pages without text…');
    expect(button('Recognise')).toBeDisabled();
    act(() => openDocument.set({ pageText: { p1: NONE, p2: NONE, p3: NONE, p4: NONE } }));
    expect(status()).toBe('4 pages, a few seconds for each.');
    expect(button('Recognise')).toBeEnabled();
  });

  it('offers this page when every page has text, and says so when the choice is still for those without', async () => {
    openDocument.set({ parts: { recognised: { 'd:0': read(3), 'd:2': read(3), 'd:3': read(0) } } });
    open();
    expect(screen.getByRole('combobox', { name: 'Pages' })).toHaveDisplayValue('This page (1)');
    await userEvent.selectOptions(screen.getByRole('combobox', { name: 'Pages' }), 'Pages without text (0)');
    expect(status()).toBe('Every page has text of its own, or was read before. Choose the pages by number.');
    expect(button('Recognise')).toBeDisabled();
  });

  it('says that there is nothing to read on a page that was added empty', async () => {
    openDocument.set({ pages: [...blankPages(1), ...scans(4).slice(1)] });
    open();
    await userEvent.selectOptions(screen.getByRole('combobox', { name: 'Pages' }), 'This page (1)');
    expect(status()).toBe('This page was added empty, so there is nothing on it to read.');
  });

  it('is what the site’s page for it leads to, as soon as a document is open', () => {
    const { pages } = openDocument.get();
    openDocument.set({ pages: [] });
    renderApp(<RecogniseDialog />);
    act(() => startTask('ocr'));
    expect(dialog()).toBeNull();
    act(() => openDocument.set({ pages }));
    expect(dialog()).toBeInTheDocument();
  });

  it('goes with Cancel, and is not there when there is nothing to read', async () => {
    open();
    await userEvent.click(button('Cancel'));
    expect(dialog()).toBeNull();
    expect(recognise).not.toHaveBeenCalled();
    act(() => openDocument.set({ pages: blankPages(2) }));
    act(askToRecognise);
    expect(dialog()).toBeNull();
  });
});

describe('while it reads', () => {
  it('says which page it is, how far it is, and stops at a press', async () => {
    renderApp(<ReadingCard />);
    expect(screen.queryByRole('region')).toBeNull();
    const stop = vi.fn();
    act(() => useRecognition.setState({ underway: { nth: 1, total: 3, done: 0, stop } }));
    const card = screen.getByRole('region', { name: 'Recognising text' });
    expect(within(card).getByRole('status')).toHaveTextContent('Getting ready…');
    act(() => useRecognition.setState({ underway: { page: 7, nth: 2, total: 3, done: 0.4, stop } }));
    expect(within(card).getByRole('status')).toHaveTextContent('Page 7, 2 of 3');
    expect(within(card).getByRole('progressbar', { name: 'Recognising text' })).toHaveAttribute('aria-valuenow', '40');
    act(() => useRecognition.setState({ underway: { page: 7, nth: 1, total: 1, done: 0.4, stop } }));
    expect(within(card).getByRole('status').textContent).toBe('Page 7');
    fireEvent.click(button('Cancel'));
    expect(stop).toHaveBeenCalledOnce();
  });
});

describe('what was recognised, in the Document panel', () => {
  it('is offered first', async () => {
    renderApp(<RecognisedSection />);
    expect(screen.getByRole('region', { name: 'Recognised text' })).toHaveTextContent(/A scan is a picture of its words/);
    expect(screen.queryByRole('list')).toBeNull();
    fireEvent.click(button('Recognise text'));
    expect(useRecognition.getState().asking).toEqual({ pageId: 'p1' });
    act(() => useRecognition.setState({ underway: { nth: 1, total: 3, done: 0, stop: () => undefined } }));
    expect(button('Recognise text')).toBeDisabled();
  });

  it('is told page by page, with how sure it is, and that the rest is not found', async () => {
    const showPage = vi.fn();
    editor.set({ showPage });
    openDocument.set({ parts: { recognised: { 'd:0': read(120, 94, 3), 'd:2': read(40, 38, 31), 'd:3': read(0) } } });
    renderApp(<RecognisedSection />);
    expect(screen.getByText(/What was missed or misread is not found by Find or Redact\./)).toBeInTheDocument();
    expect(
      within(screen.getByRole('list', { name: 'Pages that were read' }))
        .getAllByRole('listitem')
        .map(({ textContent }) => textContent),
    ).toEqual([
      'Page 1120 words. 94% sure on average, and not sure of 3.',
      'Page 340 words. 38% sure on average, and not sure of 31. Most of it may be wrong. Try another language.',
      'Page 4No words were recognised.',
    ]);
    await userEvent.click(button('Show page 3'));
    expect(showPage).toHaveBeenCalledWith('p3');
    expect(button('Recognise more')).toBeEnabled();
  });

  it('can be taken out again', async () => {
    openDocument.set({ parts: { recognised: { 'd:0': read(120) } } });
    renderApp(<RecognisedSection />);
    await userEvent.click(button('Remove recognised text'));
    await waitFor(() => expect(screen.queryByRole('list')).toBeNull());
    expect(openDocument.get().parts.recognised).toBeUndefined();
  });
});
