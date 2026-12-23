////////////////////////////////////////////////////////////////////////////////??PACKAGES
import { act, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createRef } from 'react';
////////////////////////////////////////////////////////////////////////////////////??TEST
import { blankPages, editorWith, elements } from '../../../test/editor';
import { renderApp } from '../../../test/harness';
import { formField } from '../../../test/pdfs';
import { wordsOn } from '../../../test/words';
////////////////////////////////////////////////////////////////////////////////??CONTEXTS
import { openDocument, type Page } from '../../document';
import { editor } from '../../workspace';
import { undo } from '../../workspace/application/elements';
////////////////////////////////////////////////////////////////////////////////?USE-CASES
import { search } from '../contribution';
import { findBy, useKinds } from '../application/kindsStore';
import { useSearch } from '../application/searchStore';
//////////////////////////////////////////////////////////////////////////////??COMPONENTS
import MatchLayer from './MatchLayer';
import SearchPanel from './SearchPanel';
////////////////////////////////////////////////////////////////////////////////////////??

const TEXT = {
  p1: wordsOn('p1', [
    ['Write to jane@example.com', 40, 250],
    ['or call 07700 900123', 40, 200],
  ]),
  p2: wordsOn('p2', [['Jane Example, tom@example.com', 40, 250]]),
};

const box = (name: string | RegExp) => screen.getByRole('checkbox', { name });
const button = (name: string | RegExp) => screen.getByRole('button', { name });
const says = () => screen.getByRole('status').textContent;
const own = () => screen.getByRole('textbox', { name: 'Words of your own' });
const list = () => screen.queryAllByRole('listitem').map(row => within(row).getByRole('checkbox'));
const listed = () =>
  list().map(tick => [tick.getAttribute('aria-label') ?? (tick as HTMLInputElement).labels?.[0]?.textContent, (tick as HTMLInputElement).checked]);
const places = () => elements().map(({ type, pageId }) => [type, pageId]);
const command = (id: string) => search.commands?.find(one => one.id === id);

const pdfPages = (count: number): Page[] => blankPages(count).map((page, pageIndex) => ({ ...page, source: { kind: 'pdf', docId: 'd1', pageIndex } }));
const open = () => {
  findBy('kinds');
  return renderApp(<SearchPanel />);
};

beforeEach(() => {
  editorWith([], blankPages(2));
  openDocument.set({ pageText: TEXT });
  editor.get().openPanel('search');
});

describe('finding by kind', () => {
  it('shows everything of every kind, with its words and its page, and ticks it', () => {
    open();
    expect(says()).toBe('3 found');
    expect(listed()).toEqual([
      ['jane@example.com', true],
      ['07700 900123', true],
      ['tom@example.com', true],
    ]);
    expect(button('Page 1: show 07700 900123')).toBeInTheDocument();
    expect(button('Page 2: show tom@example.com')).toBeInTheDocument();
    expect(box(/^Email addresses 2/)).toBeChecked();
    expect(box(/^IBANs$/)).toBeChecked();
  });

  it('says that it can miss some', () => {
    open();
    expect(screen.getByText(/This can miss some\. .* Look through every page yourself\./)).toBeInTheDocument();
  });

  it('looks only for what is ticked, and says when there is nothing to look for', async () => {
    open();
    await userEvent.click(box(/^Email addresses/));
    expect(listed()).toEqual([['07700 900123', true]]);
    await userEvent.click(box(/^Phone numbers/));
    expect(says()).toBe('Nothing like this was found in the text');
    for (const name of [/^Card numbers/, /^National Insurance/, /^IBANs/]) await userEvent.click(box(name));
    expect(says()).toBe('Choose what to look for');
    expect(button('Redact')).toBeDisabled();
    await userEvent.click(box(/^Email addresses/));
    expect(says()).toBe('2 found');
  });

  it('finds words of one’s own, and whole ones only when asked', async () => {
    open();
    expect(screen.queryByRole('checkbox', { name: 'Whole words only' })).toBeNull();
    await userEvent.type(own(), 'exam{Enter}Jane');
    // In the addresses too.
    expect(says()).toBe('8 found');
    await userEvent.click(box('Whole words only'));
    expect(listed().filter(([words]) => words === 'Jane' || words === 'jane')).toHaveLength(2);
    expect(says()).toBe('5 found');
  });

  it('searches the answers of a form', () => {
    openDocument.set({ formFields: { p2: [formField({ id: 'f', name: 'contact', pageId: 'p2' })] }, formValues: { contact: 'sue@example.com' } });
    open();
    expect(listed().map(([words]) => words)).toContain('sue@example.com');
  });

  it('brings one into view', async () => {
    open();
    await userEvent.click(button('Page 2: show tom@example.com'));
    expect(editor.get().activePageId).toBe('p2');
    expect(useSearch.getState().matches[useSearch.getState().index]).toMatchObject({ pageId: 'p2', text: 'tom@example.com' });
  });

  it('brings the one into view again that is looked at already, after somebody has scrolled away', async () => {
    const [page] = blankPages(1);
    render(<MatchLayer page={page} index={0} elements={[]} canvasRef={createRef<HTMLCanvasElement>()} />, {
      container: document.body.appendChild(document.createElement('section')),
    });
    open();
    const scrolled = vi.spyOn(Element.prototype, 'scrollIntoView');
    await userEvent.click(button('Page 1: show jane@example.com'));
    await userEvent.click(button('Page 1: show jane@example.com'));
    expect(scrolled).toHaveBeenCalledTimes(2);
  });
});

describe('what is marked', () => {
  it('is everything that is ticked, and one step to undo', async () => {
    open();
    await userEvent.click(button('Redact 3'));
    expect(places()).toEqual([
      ['redact', 'p1'],
      ['redact', 'p1'],
      ['redact', 'p2'],
    ]);
    expect(says()).toBe('3 marked. What is under the boxes is removed from the file you download.');
    expect(listed()).toEqual([]);
    expect(button('Redact')).toBeDisabled();
    act(undo);
    expect(elements()).toEqual([]);
    expect(says()).toBe('3 found');
  });

  it('is not what was left out', async () => {
    open();
    await userEvent.click(list()[1]);
    expect(box('2 of 3 ticked')).toBePartiallyChecked();
    await userEvent.click(button('Redact 2'));
    expect(places()).toEqual([
      ['redact', 'p1'],
      ['redact', 'p2'],
    ]);
    expect(says()).toBe('1 found, and 2 marked before');
    expect(listed()).toEqual([['07700 900123', false]]);
    expect(button('Redact')).toBeDisabled();
  });

  it('can be left out and taken up again all at once', async () => {
    open();
    await userEvent.click(box('3 of 3 ticked'));
    expect(listed().map(([, ticked]) => ticked)).toEqual([false, false, false]);
    expect(button('Redact')).toBeDisabled();
    await userEvent.click(box('0 of 3 ticked'));
    expect(button('Redact 3')).toBeEnabled();
  });

  it('is said without a promise', async () => {
    open();
    await userEvent.click(list()[0]);
    await userEvent.click(list()[1]);
    await userEvent.click(button('Redact 1'));
    expect(editor.get().notice?.msg).toBe('1 place marked. Look through every page before you share the file.');
  });

  it('stays out when the panel is closed and opened again, and is asked for again in another document', async () => {
    const { unmount } = open();
    await userEvent.click(list()[0]);
    await userEvent.type(own(), 'Falcon');
    unmount();
    expect(useSearch.getState().matches).toEqual([]);
    const again = open();
    expect(listed()[0]).toEqual(['jane@example.com', false]);
    again.unmount();
    act(() => search.onDocumentClosed?.());
    expect(useKinds.getState().leftOut.size).toBe(0);
    // The words are for a whole pile of documents.
    expect(useKinds.getState().own).toBe('Falcon');
  });
});

describe('what cannot be searched', () => {
  const nothing = { lines: [], blocks: [] };

  it('is said by the numbers of the pages, without the blank ones that were added', () => {
    const [first, second, third, fourth] = pdfPages(4);
    openDocument.set({ pages: [first, second, third, { ...fourth, source: { kind: 'blank' } }], pageText: { ...TEXT, p3: nothing, p4: nothing } });
    open();
    expect(screen.getByText('Page 3 has no text and was not searched. A scan is a picture: look through it yourself.')).toBeInTheDocument();
    act(() => openDocument.set({ pageText: { p1: TEXT.p1, p2: nothing, p3: nothing, p4: nothing } }));
    expect(screen.getByText(/^Pages 2 and 3 have no text and were not searched\./)).toBeInTheDocument();
  });

  it('is not said, and nothing is marked, until every page has been read', async () => {
    let finish = () => undefined as void;
    openDocument.set({
      pages: pdfPages(2),
      pageText: { p1: nothing },
      ensureAllPageText: tell =>
        new Promise(done => {
          tell?.(1, 2);
          finish = done;
        }),
    });
    open();
    expect(says()).toBe('Reading pages… 50%');
    expect(screen.queryByText(/not searched/)).toBeNull();
    act(() => openDocument.set({ pageText: { p1: nothing, p2: TEXT.p2 } }));
    expect(listed()).toHaveLength(1);
    expect(button('Redact 1')).toBeDisabled();
    await act(async () => finish());
    expect(button('Redact 1')).toBeEnabled();
    expect(screen.getByText(/^Page 1 has no text/)).toBeInTheDocument();
  });

  it('waits for the document that is open now, and not for the one before it', async () => {
    const finish: (() => void)[] = [];
    const ensureAllPageText = () => new Promise<void>(done => void finish.push(done));
    openDocument.set({ pages: pdfPages(2), pageText: {}, ensureAllPageText });
    open();
    act(() => openDocument.set({ pages: pdfPages(2), pageText: { p2: TEXT.p2 } }));
    await act(async () => finish[0]());
    expect(says()).toMatch(/^Reading pages/);
    expect(button('Redact 1')).toBeDisabled();
    await act(async () => finish[1]());
    expect(button('Redact 1')).toBeEnabled();
    act(() => openDocument.set({ pages: pdfPages(2), pageText: {} }));
    act(() => openDocument.set({ pages: pdfPages(2), pageText: TEXT }));
    expect(button('Redact 3')).toBeEnabled();
  });
});

describe('the way there', () => {
  it('is a command, which puts the keyboard on the first of the kinds each time', () => {
    renderApp(<SearchPanel />);
    act(() => editor.set({ panel: null }));
    act(() => void command('redact-kinds')?.run());
    expect(editor.get().panel).toBe('search');
    expect(box(/^Email addresses/)).toHaveFocus();
    act(() => own().focus());
    act(() => void command('redact-kinds')?.run());
    expect(box(/^Email addresses/)).toHaveFocus();
    act(() => void command('find')?.run());
    expect(screen.getByRole('searchbox', { name: 'Find in document' })).toHaveFocus();
  });

  it('is offered only when something is open', () => {
    expect(command('redact-kinds')?.enabled?.()).toBe(true);
    openDocument.set({ pages: [] });
    expect(command('redact-kinds')?.enabled?.()).toBe(false);
  });

  it('is a switch as well, which keeps the keyboard', async () => {
    renderApp(<SearchPanel />);
    await userEvent.click(screen.getByRole('radio', { name: 'By kind' }));
    expect(says()).toBe('3 found');
    screen.getByRole('radio', { name: 'By kind' }).focus();
    await userEvent.keyboard('{ArrowLeft}');
    expect(screen.getByRole('searchbox', { name: 'Find in document' })).not.toHaveFocus();
    expect(screen.getByRole('radio', { name: 'Words' })).toHaveFocus();
  });
});

describe('the outlines over the pages', () => {
  it('are around all of them, and tell what is left out', async () => {
    const [page] = blankPages(1);
    render(<MatchLayer page={page} index={0} elements={[]} canvasRef={createRef<HTMLCanvasElement>()} />, {
      container: document.body.appendChild(document.createElement('section')),
    });
    open();
    const outlines = () => [...(document.querySelector('section')?.children ?? [])] as HTMLElement[];
    expect(outlines().map(({ dataset }) => 'leftOut' in dataset)).toEqual([false, false]);
    await userEvent.click(list()[1]);
    expect(outlines().map(({ dataset }) => 'leftOut' in dataset)).toEqual([false, true]);
  });
});
