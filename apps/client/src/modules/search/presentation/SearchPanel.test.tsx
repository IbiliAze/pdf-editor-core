////////////////////////////////////////////////////////////////////////////////??PACKAGES
import { act, fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createRef } from 'react';
////////////////////////////////////////////////////////////////////////////////////??TEST
import { blankPages, editorWith, elements } from '../../../test/editor';
import { renderApp } from '../../../test/harness';
import { formField } from '../../../test/pdfs';
import { wordsOn } from '../../../test/words';
////////////////////////////////////////////////////////////////////////////////??CONTEXTS
import { openDocument, type Page, type PageText } from '../../document';
import { editor } from '../../workspace';
////////////////////////////////////////////////////////////////////////////////?USE-CASES
import { askForWords, useSearch } from '../application/searchStore';
//////////////////////////////////////////////////////////////////////////////??COMPONENTS
import MatchLayer from './MatchLayer';
import SearchPanel from './SearchPanel';
////////////////////////////////////////////////////////////////////////////////////////??

const TEXT = {
  p1: wordsOn('p1', [
    ['The invoice of March', 40, 250],
    ['Invoices are paid at once', 40, 200],
  ]),
  p2: wordsOn('p2', [['An invoice by itself', 40, 250]]),
};

const field = () => screen.getByRole('searchbox', { name: 'Find in document' });
const says = () => screen.getByRole('status').textContent;
const button = (name: string) => screen.getByRole('button', { name });
const find = async (words: string) => {
  renderApp(<SearchPanel />);
  await userEvent.type(field(), words);
};

beforeEach(() => {
  editorWith([], blankPages(2));
  openDocument.set({ pageText: TEXT });
  editor.get().openPanel('search');
});

describe('finding words', () => {
  it('starts in the field for them, and says how much it looks through', () => {
    renderApp(<SearchPanel />);
    expect(field()).toHaveFocus();
    expect(says()).toBe('Looks through 2 pages');
    expect(button('Next match')).toBeDisabled();
    expect(button('Highlight all')).toBeDisabled();
    expect(button('Redact all')).toBeDisabled();
    act(() => openDocument.set({ pages: blankPages(1) }));
    expect(says()).toBe('Looks through 1 page');
  });

  it('takes the focus again, with the words selected, when the shortcut asks for it', async () => {
    await find('invoice');
    act(() => field().blur());
    act(askForWords);
    expect(field()).toHaveFocus();
    await userEvent.keyboard('March');
    expect(field()).toHaveValue('March');
  });

  it('counts them on every page, and says when there are none', async () => {
    await find('invoice');
    expect(says()).toBe('1 of 3');
    await userEvent.clear(field());
    await userEvent.type(field(), 'receipt');
    expect(says()).toBe('No matches');
    expect(button('Next match')).toBeDisabled();
  });

  it('can be told to mind the case, and to take whole words only', async () => {
    await find('Invoice');
    await userEvent.click(screen.getByRole('checkbox', { name: 'Match case' }));
    expect(says()).toBe('1 of 1');
    await userEvent.click(screen.getByRole('checkbox', { name: 'Whole word' }));
    expect(says()).toBe('No matches');
    await userEvent.click(screen.getByRole('checkbox', { name: 'Match case' }));
    expect(says()).toBe('1 of 2');
  });

  it('goes from one to the next and round again, and brings its page into view', async () => {
    await find('invoice');
    await userEvent.click(button('Next match'));
    expect(says()).toBe('2 of 3');
    expect(editor.get().activePageId).toBe('p1');
    await userEvent.keyboard('{Enter}');
    expect(editor.get().activePageId).toBe('p2');
    await userEvent.click(button('Next match'));
    expect(says()).toBe('1 of 3');
    await userEvent.click(button('Previous match'));
    expect(says()).toBe('3 of 3');
  });

  it('goes forward with Enter, back with Shift and Enter, and nowhere when nothing is found', async () => {
    await find('invoice{Enter}');
    expect(says()).toBe('2 of 3');
    await userEvent.keyboard('{Shift>}{Enter}{/Shift}');
    expect(says()).toBe('1 of 3');
    await userEvent.clear(field());
    await userEvent.type(field(), 'receipt{Enter}');
    expect(useSearch.getState().index).toBe(0);
  });

  it('is left with Escape, and nothing stays marked', async () => {
    renderApp(<SearchPanel />).unmount();
    const { unmount } = renderApp(<SearchPanel />);
    await userEvent.type(field(), 'invoice');
    expect(useSearch.getState().matches).toHaveLength(3);
    await userEvent.keyboard('{Escape}');
    expect(editor.get().panel).toBeNull();
    unmount();
    expect(useSearch.getState().matches).toEqual([]);
  });
});

describe('what is done with all of them', () => {
  const places = () => elements().map(({ type, pageId }) => [type, pageId]);

  it('is a highlight over each', async () => {
    await find('invoice');
    await userEvent.click(button('Highlight all'));
    expect(places()).toEqual([
      ['highlight', 'p1'],
      ['highlight', 'p1'],
      ['highlight', 'p2'],
    ]);
  });

  it('is no highlight where nobody sees the words, and that is said', async () => {
    const [first, second] = TEXT.p1.lines;
    const hidden = { ...second, spans: second.spans.map(span => ({ ...span, off: Array.from(span.str, () => true) })) };
    openDocument.set({
      pageText: { ...TEXT, p1: { ...TEXT.p1, lines: [first, hidden] } },
      formFields: { p2: [formField({ id: 'f1', pageId: 'p2', name: 'payee', defaultValue: 'The invoice', isOff: true, isHidden: true })] },
    });
    await find('invoice');
    expect(says()).toBe('1 of 4');
    expect(
      screen.getByText('2 of these are hidden in the document. “Highlight all” leaves them out, and “Redact all” marks them as well.'),
    ).toBeInTheDocument();
    await userEvent.click(button('Highlight all'));
    expect(places()).toEqual([
      ['highlight', 'p1'],
      ['highlight', 'p2'],
    ]);
    act(() => openDocument.set({ elements: [] }));
    await userEvent.click(button('Redact all'));
    expect(places()).toHaveLength(4);
  });

  it('is no highlight at all when nobody sees any of the words', async () => {
    openDocument.set({ formFields: { p2: [formField({ id: 'f1', pageId: 'p2', name: 'payee', defaultValue: 'Kestrel', isOff: true, isHidden: true })] } });
    await find('kestrel');
    expect(screen.getByText(/^This one is hidden in the document\./)).toBeInTheDocument();
    expect(button('Highlight all')).toBeDisabled();
    expect(button('Redact all')).toBeEnabled();
  });

  it('is a highlight over a field that is seen and has no name', async () => {
    openDocument.set({ formFields: { p2: [formField({ id: 'f1', pageId: 'p2', name: '', defaultValue: 'Kestrel', isOff: true })] } });
    await find('kestrel');
    await userEvent.click(button('Highlight all'));
    expect(places()).toEqual([['highlight', 'p2']]);
  });

  it('are found in the answers of a form as well, and there the whole field goes', async () => {
    const rect = { x: 100, y: 60, w: 120, h: 20 };
    openDocument.set({
      formFields: { p2: [formField({ id: 'f1', pageId: 'p2', name: 'payee', rect })] },
      formValues: { payee: 'For the invoice, and the other INVOICE' },
    });
    await find('invoice');
    expect(says()).toBe('1 of 4');
    await userEvent.click(button('Redact all'));
    expect(
      elements()
        .filter(({ pageId }) => pageId === 'p2')
        .at(-1),
    ).toMatchObject({ type: 'redact', x: 99, y: 59, w: 122, h: 22 });
    expect(elements()).toHaveLength(4);
  });

  it('says what it does not look at', async () => {
    await find('invoice');
    expect(screen.getByText(/^Pictures, and text you added or changed here, are not searched\./)).toBeInTheDocument();
  });

  it('or a mark for removal', async () => {
    await find('invoice');
    await userEvent.click(button('Redact all'));
    expect(places()).toEqual([
      ['redact', 'p1'],
      ['redact', 'p1'],
      ['redact', 'p2'],
    ]);
  });
});

describe('a document that is still being read', () => {
  it('says how far it is, and removes nothing until every page has been seen', async () => {
    let read = (_done: number) => undefined as void;
    let finish = () => undefined as void;
    openDocument.set({
      pageText: { p1: TEXT.p1 },
      ensureAllPageText: tell =>
        new Promise(done => {
          read = n => tell?.(n, 2);
          finish = done;
        }),
    });
    await find('invoice');
    expect(says()).toBe('Reading pages… 0%');
    act(() => read(1));
    expect(says()).toBe('Reading pages… 50%');
    expect(button('Highlight all')).toBeEnabled();
    expect(button('Redact all')).toBeDisabled();
    act(() => openDocument.set({ pageText: TEXT }));
    await act(async () => finish());
    expect(says()).toBe('1 of 3');
    expect(button('Redact all')).toBeEnabled();
  });

  it('is not read again when every page has been, or when there is none', () => {
    const ensureAllPageText = vi.fn(async () => undefined);
    openDocument.set({ ensureAllPageText });
    renderApp(<SearchPanel />);
    act(() => openDocument.set({ pages: [] as Page[], pageText: {} as Record<string, PageText> }));
    expect(ensureAllPageText).not.toHaveBeenCalled();
  });
});

describe('the marks over the pages', () => {
  const layers = () => (
    <>
      {blankPages(2).map((page, index) => (
        <section key={page.id} aria-label={page.id}>
          <MatchLayer page={page} index={index} elements={[]} canvasRef={createRef<HTMLCanvasElement>()} />
        </section>
      ))}
    </>
  );
  const marksOn = (pageId: string) => [...screen.getByRole('region', { name: pageId }).children] as HTMLElement[];

  it('are on the page they belong to, in their places at any size, with the one that is looked at standing out', async () => {
    const scrolled = vi.spyOn(Element.prototype, 'scrollIntoView');
    render(layers());
    await find('invoice');
    expect(marksOn('p1')).toHaveLength(2);
    expect(marksOn('p2')).toHaveLength(1);
    expect(marksOn('p1').map(mark => mark.dataset.current)).toEqual(['true', undefined]);
    const top = Number.parseFloat(marksOn('p1')[0].style.top);
    expect(top).toBeGreaterThan(30);
    expect(top).toBeLessThan(50);
    act(() => editor.set({ zoom: 2 }));
    expect(Number.parseFloat(marksOn('p1')[0].style.top)).toBeCloseTo(top * 2);
    fireEvent.keyDown(field(), { key: 'Enter', shiftKey: true });
    expect(marksOn('p2')[0]).toHaveAttribute('data-current');
    expect(scrolled.mock.contexts.at(-1)).toBe(marksOn('p2')[0]);
  });

  it('are gone when another panel is open', async () => {
    render(layers());
    await find('invoice');
    act(() => editor.set({ panel: 'style' }));
    expect(marksOn('p1')).toEqual([]);
  });
});
