////////////////////////////////////////////////////////////////////////////////??PACKAGES
import { act, createEvent, fireEvent, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
////////////////////////////////////////////////////////////////////////////////////??TEST
import { blankPages, editorWith, elements } from '../../../test/editor';
import { renderApp } from '../../../test/harness';
import { element } from '../../../test/pdfs';
import { LETTER, wordsOn } from '../../../test/words';
////////////////////////////////////////////////////////////////////////////////??CONTEXTS
import { openDocument, type EditorElement, type Line, type PageText } from '../../document';
import { editor } from '../../workspace';
import PageView from '../../workspace/presentation/PageView';
import StylePanel from '../../workspace/presentation/StylePanel';
////////////////////////////////////////////////////////////////////////////////////////??

const PAPER = [254, 243, 199, 255];
const INK = [30, 58, 138, 255];

/** jsdom draws nothing. Here a letter is half as wide as it is high, and a page is yellow with blue words along the middle of whatever is looked at. */
const drawing = (): void => {
  const context = {
    font: '',
    fillRect: () => undefined,
    measureText(words: string) {
      return { width: words.length * Number(/([\d.]+)px/.exec(this.font)?.[1]) * 0.5 };
    },
    getImageData: (_x: number, _y: number, w: number, h: number) => ({
      data: Uint8ClampedArray.from(
        Array.from({ length: w * h }, (_, i) => (Math.floor(i / w) === Math.floor(h / 2) && i % w > 0 && i % w < w - 1 ? INK : PAPER)).flat(),
      ),
    }),
  };
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(context as never);
};

const [PAGE] = blankPages(1);
const HEADING = 'Quarterly report';
const PARAGRAPH = LETTER.slice(1)
  .map(([words]) => words)
  .join(' ');

/** A page with a letter on it, and the panel that changes how its words look. */
const show = (tool: string, { text = wordsOn('p1', LETTER), added = [] as EditorElement[], zoom = 1 } = {}) => {
  editorWith(added);
  openDocument.set({ pageText: { p1: text } });
  editor.set({ tool, zoom });
  return renderApp(
    <>
      <PageView page={PAGE} index={0} />
      <StylePanel />
      <button type="button">Elsewhere</button>
    </>,
  );
};
const lines = () => screen.queryAllByTitle('Click to edit this text');
const inParagraphs = () => screen.queryAllByTitle('Click to edit this paragraph');
const lineField = () => screen.getByRole<HTMLInputElement>('textbox', { name: 'Text of this line' });
const blockField = () => screen.getByRole<HTMLTextAreaElement>('textbox', { name: 'Text of this paragraph' });
const isTyping = () => screen.queryByRole('textbox', { name: /^Text of this/ }) !== null;
/** Presses a box so far from its left edge. */
const press = (box: HTMLElement, clientX = 2) => fireEvent.pointerDown(box, { clientX });
/** The words that cover the page's own. */
const cover = (words: string) => screen.getByText(words);
const cancelled = (type: 'pointerDown' | 'mouseDown', box: HTMLElement) => !fireEvent[type](box);

const retypeHeading = async (words: string): Promise<void> => {
  press(lines()[0]);
  await userEvent.clear(lineField());
  await userEvent.type(lineField(), `${words}{Enter}`);
};
const retypeParagraph = async (words: string): Promise<void> => {
  press(inParagraphs()[0]);
  await userEvent.clear(blockField());
  await userEvent.type(blockField(), words);
  await userEvent.keyboard('{Control>}{Enter}{/Control}');
};

beforeEach(drawing);

describe('the words of a page', () => {
  it('can be pressed line by line with one tool, paragraph by paragraph with the other, and not at all with the rest', () => {
    show('edittext');
    expect(lines()).toHaveLength(4);
    act(() => editor.set({ tool: 'editpara' }));
    // The heading is no paragraph.
    expect(inParagraphs()).toHaveLength(3);
    act(() => editor.set({ tool: 'select' }));
    expect([...lines(), ...inParagraphs()]).toEqual([]);
  });

  it('have a box a little larger than they are, wherever the zoom puts them', () => {
    show('edittext');
    expect(lines()[0]).toHaveStyle({ left: '38px', top: '32px', width: '164px', height: '24px' });
    act(() => editor.set({ zoom: 2 }));
    expect(lines()[0]).toHaveStyle({ left: '76px', top: '64px', width: '328px', height: '48px' });
  });

  it('have one that a finger can hit, however small they are', () => {
    show('edittext', { text: wordsOn('p1', [['The small print', 40, 100, 3]]) });
    expect(lines()[0]).toHaveStyle({ height: '9px' });
    act(() => editor.set({ zoom: 0.5 }));
    expect(lines()[0]).toHaveStyle({ height: '9px' });
  });

  it('cannot be pressed where they were recognised in a picture, because there is nothing to rewrite', () => {
    const text = wordsOn('p1', LETTER);
    const [heading, ...rest] = text.lines;
    show('edittext', { text: { ...text, lines: [heading, ...rest.map(line => ({ ...line, recognised: true as const }))] } });
    expect(lines()).toHaveLength(1);
    act(() => editor.set({ tool: 'editpara' }));
    expect(inParagraphs()).toHaveLength(0);
  });

  it('cannot be pressed where all of them are on a layer that is off, because nobody sees them there', () => {
    const text = wordsOn('p1', LETTER);
    const [heading, first, second, last] = text.lines;
    /** With the letters off that `isOff` says, by their place. A space is on no layer. */
    const off = (line: Line, isOff: (at: number) => boolean): Line => ({
      ...line,
      spans: line.spans.map(span => ({ ...span, off: Array.from(span.str, (letter, at) => Boolean(letter.trim()) && isOff(at)) })),
    });
    show('edittext', { text: { ...text, lines: [off(heading, () => true), off(first, at => at > 9), off(second, () => false), last] } });
    expect(lines()).toHaveLength(3);
    act(() => editor.set({ tool: 'editpara' }));
    expect(inParagraphs()).toHaveLength(3);
  });

  it('are not there to be pressed before the page is read', () => {
    show('edittext');
    act(() => openDocument.set({ pageText: {} }));
    expect(lines()).toEqual([]);
  });
});

describe('changing a line', () => {
  it('opens it with the caret where it was pressed, in the font, the size and the colours of the page', () => {
    show('edittext');
    // Two units of edge, then nine letters of ten.
    press(lines()[0], 92);
    expect(lineField()).toHaveFocus();
    expect(lineField()).toHaveValue(HEADING);
    expect([lineField().selectionStart, lineField().selectionEnd]).toEqual([9, 9]);
    expect(lineField()).toHaveStyle({ fontSize: '20px', color: '#1e3a8a', background: '#fef3c7' });
    expect(lineField().style.fontFamily).toContain('Arimo');
    expect(lines()).toEqual([]);
  });

  it('counts the press in the size of the page and not of the screen', () => {
    show('edittext', { zoom: 2 });
    press(lines()[0], 184);
    expect(lineField().selectionStart).toBe(9);
  });

  it('selects all of it when a browser does not say where it was pressed', () => {
    show('edittext');
    const pressed = createEvent.pointerDown(lines()[0]);
    Object.defineProperty(pressed, 'offsetX', { value: undefined });
    fireEvent(lines()[0], pressed);
    expect([lineField().selectionStart, lineField().selectionEnd]).toEqual([0, HEADING.length]);
  });

  it('keeps the browser from moving the focus out of the field it opens', () => {
    show('edittext');
    expect(cancelled('mouseDown', lines()[0])).toBe(true);
    expect(cancelled('pointerDown', lines()[0])).toBe(true);
  });

  it('is kept with Enter, and covers the words that were there', async () => {
    show('edittext');
    await retypeHeading('Annual report for everyone');
    expect(isTyping()).toBe(false);
    expect(elements()).toMatchObject([{ type: 'edit', text: 'Annual report for everyone' }]);
    const words = cover('Annual report for everyone');
    expect(words).toHaveStyle({ fontSize: '20px', color: '#1e3a8a' });
    // As wide as the new words, which are longer: 26 letters of ten, and an edge.
    expect(words.parentElement).toHaveStyle({ left: '39px', top: '33px', width: '262px', height: '22px', background: '#fef3c7' });
    // It is pressed through its cover now.
    expect(lines()).toHaveLength(3);
  });

  it('still covers all that was there when the new words are shorter', async () => {
    show('edittext');
    await retypeHeading('Report');
    expect(cover('Report').parentElement).toHaveStyle({ width: '162px' });
  });

  it('covers only what comes after the letters that stay', async () => {
    const text = wordsOn('p1', [
      ['Quarterly ', 40, 250, 20],
      ['report', 140, 250, 20],
    ]);
    show('edittext', { text });
    await retypeHeading('Quarterly review');
    expect(cover('review').parentElement).toHaveStyle({ left: '138.5px', width: '62.5px' });
  });

  it('is kept when the focus goes elsewhere, and given up with Escape', async () => {
    show('edittext');
    press(lines()[0]);
    await userEvent.type(lineField(), 'Second ');
    await userEvent.keyboard('{Escape}');
    expect(isTyping()).toBe(false);
    expect(elements()).toEqual([]);
    press(lines()[0]);
    await userEvent.keyboard('Second ');
    await userEvent.click(screen.getByRole('button', { name: 'Elsewhere' }));
    expect(elements()).toMatchObject([{ text: `Second ${HEADING}` }]);
  });

  it('goes on while the field is pressed', () => {
    show('edittext');
    press(lines()[0]);
    fireEvent.pointerDown(lineField());
    expect(isTyping()).toBe(true);
  });

  it('goes on while its font, size and colour are changed beside it, and ends when those are left', async () => {
    show('edittext');
    press(lines()[0]);
    await userEvent.selectOptions(screen.getByRole('combobox', { name: 'Font' }), 'Lato');
    expect(lineField().style.fontFamily).toContain('Lato');
    await userEvent.click(screen.getByRole('button', { name: 'Bold' }));
    expect(lineField()).toHaveStyle({ fontWeight: '700' });
    await userEvent.click(screen.getByRole('textbox', { name: 'Font size' }));
    expect(isTyping()).toBe(true);
    await userEvent.clear(screen.getByRole('textbox', { name: 'Font size' }));
    await userEvent.type(screen.getByRole('textbox', { name: 'Font size' }), '30');
    expect(lineField()).toHaveStyle({ fontSize: '30px' });
    await userEvent.click(screen.getByRole('button', { name: 'Elsewhere' }));
    expect(isTyping()).toBe(false);
    expect(elements()).toMatchObject([{ text: HEADING, font: { family: 'Lato', bold: true, italic: false }, size: 30 }]);
    expect(cover(HEADING)).toHaveStyle({ fontSize: '30px', fontWeight: '700' });
    expect(cover(HEADING).style.fontFamily).toContain('Lato');
  });

  it('widens the field with what is typed, and never makes it narrower than the line', async () => {
    show('edittext');
    press(lines()[0]);
    expect(lineField()).toHaveStyle({ left: '37px', width: '180px', height: '30px' });
    await userEvent.type(lineField(), ', with an appendix');
    expect(lineField()).toHaveStyle({ width: '360px' });
    await userEvent.clear(lineField());
    expect(lineField()).toHaveStyle({ width: '166px' });
  });

  it('can be done again through what covers it', async () => {
    show('edittext');
    await retypeHeading('Annual report');
    expect(cancelled('pointerDown', cover('Annual report'))).toBe(true);
    expect(lineField()).toHaveValue('Annual report');
    // The words would be there twice.
    expect(screen.queryByText('Annual report')).not.toBeInTheDocument();
    await userEvent.type(lineField(), ' again{Enter}');
    expect(elements()).toHaveLength(1);
    expect(cover('Annual report again')).toBeInTheDocument();
  });

  it('turns the field with a line that is at an angle', () => {
    const upright = wordsOn('p1', LETTER.slice(0, 1));
    const text: PageText = { ...upright, lines: upright.lines.map(line => ({ ...line, angle: 90 })) };
    show('edittext', { text });
    expect(lines()[0]).toHaveStyle({ transform: 'rotate(90deg)' });
    press(lines()[0]);
    expect(lineField()).toHaveStyle({ transform: 'rotate(90deg)' });
  });
});

describe('what covers a line that was changed', () => {
  const [{ id: lineId }] = wordsOn('p1', LETTER).lines;
  const edit = element({ id: 7, type: 'edit', pageId: 'p1', lineId, text: 'Annual report', bg: '#ffffff', color: '#000000' });

  it('is marked when it is selected, and a second press opens nothing', async () => {
    show('select', { added: [edit] });
    const box = cover('Annual report').parentElement;
    expect(box).not.toHaveAttribute('data-selected');
    await userEvent.dblClick(cover('Annual report'));
    expect(editor.get().selectedIds).toEqual([7]);
    expect(box).toHaveAttribute('data-selected', 'true');
    expect(isTyping()).toBe(false);
  });

  it('waits for the page to be read, because until then nobody knows where the line is', () => {
    show('select', { added: [edit] });
    act(() => openDocument.set({ pageText: {} }));
    expect(screen.queryByText('Annual report')).not.toBeInTheDocument();
  });
});

describe('changing a paragraph', () => {
  it('opens all of it as one text, with the caret at its start so that one key does not empty it', () => {
    show('editpara');
    press(inParagraphs()[1]);
    expect(blockField()).toHaveFocus();
    expect(blockField()).toHaveValue(PARAGRAPH);
    expect([blockField().selectionStart, blockField().selectionEnd]).toEqual([0, 0]);
    // Three rows of fourteen and one to spare, over the first line.
    expect(blockField()).toHaveStyle({ left: '37px', width: '264px', height: '56px', fontSize: '12px', lineHeight: '14px' });
    expect(blockField()).toHaveStyle({ color: '#1e3a8a', background: '#fef3c7' });
  });

  it('is kept with Enter and the command key. Enter alone is a new line', async () => {
    show('editpara');
    press(inParagraphs()[0]);
    await userEvent.keyboard('Dear reader,{Enter}');
    expect(isTyping()).toBe(true);
    await userEvent.keyboard('{Meta>}{Enter}{/Meta}');
    expect(isTyping()).toBe(false);
    expect(elements()).toMatchObject([{ type: 'blockedit', text: `Dear reader,\n${PARAGRAPH}` }]);
    expect(inParagraphs()).toEqual([]);
  });

  it('is kept when the focus goes elsewhere, and given up with Escape', async () => {
    show('editpara');
    press(inParagraphs()[0]);
    await userEvent.keyboard('Now: {Escape}');
    expect(isTyping()).toBe(false);
    expect(elements()).toEqual([]);
    press(inParagraphs()[0]);
    fireEvent.pointerDown(blockField());
    await userEvent.keyboard('Now: ');
    await userEvent.click(screen.getByRole('button', { name: 'Elsewhere' }));
    expect(elements()).toMatchObject([{ text: `Now: ${PARAGRAPH}` }]);
  });

  it('goes on while its look is changed beside it', async () => {
    show('editpara');
    press(inParagraphs()[0]);
    await userEvent.selectOptions(screen.getByRole('combobox', { name: 'Font' }), 'Tinos');
    expect(blockField().style.fontFamily).toContain('Tinos');
  });

  it('gives the field and the cover a row for each that the words take, so the last one shows', async () => {
    show('editpara');
    press(inParagraphs()[0]);
    await userEvent.clear(blockField());
    // 43 letters of six fill the column, so four of these are four rows.
    await userEvent.type(blockField(), `${'with a second line which is as long as that '.repeat(4)}end`);
    expect(blockField()).toHaveStyle({ height: '84px' });
    await userEvent.keyboard('{Control>}{Enter}{/Control}');
    expect(screen.getByText(/that end$/).parentElement).toHaveStyle({ height: '72px' });
  });

  it('covers all that was there when the new words are fewer', async () => {
    show('editpara');
    await retypeParagraph('Short.');
    const words = cover('Short.');
    expect(words).toHaveStyle({ fontSize: '12px', lineHeight: '14px', width: '258px', textAlign: 'left', color: '#1e3a8a' });
    expect(words.parentElement).toHaveStyle({ left: '39px', width: '260px', height: '44px', background: '#fef3c7' });
  });

  it('can be done again through what covers it', async () => {
    show('editpara');
    await retypeParagraph('Short.');
    press(cover('Short.'));
    expect(blockField()).toHaveValue('Short.');
    expect(cover('Short.')).toBe(blockField());
    await userEvent.keyboard('Very. {Control>}{Enter}{/Control}');
    expect(elements()).toMatchObject([{ text: 'Very. Short.' }]);
  });
});

describe('what covers a paragraph that was changed', () => {
  const [block] = wordsOn('p1', LETTER).blocks;
  const edit = (more: object = {}) =>
    element({ id: 8, type: 'blockedit', pageId: 'p1', blockId: block.id, text: 'Anew.', bg: '#ffffff', color: '#000000', ...more });

  it('has the font, the size and the room between lines it was given', () => {
    show('select', { added: [edit({ font: { family: 'Lato', bold: false, italic: true }, size: 18, pitch: 24 })] });
    expect(cover('Anew.')).toHaveStyle({ fontSize: '18px', lineHeight: '24px', fontStyle: 'italic' });
    expect(cover('Anew.').parentElement).toHaveStyle({ height: '74px' });
  });

  it('is marked when it is selected, and a second press opens nothing', async () => {
    show('select', { added: [edit()] });
    await userEvent.dblClick(cover('Anew.'));
    expect(editor.get().selectedIds).toEqual([8]);
    expect(cover('Anew.').parentElement).toHaveAttribute('data-selected', 'true');
    expect(isTyping()).toBe(false);
  });

  it('is not drawn, and hides no line, when the page has no such paragraph', () => {
    show('edittext', { added: [edit({ blockId: 'p1:b9' })] });
    expect(screen.queryByText('Anew.')).not.toBeInTheDocument();
    expect(lines()).toHaveLength(4);
  });

  it('lies where it would, and opens, when the first line of the paragraph is not known', () => {
    show('editpara', { added: [edit()] });
    const top = () => parseFloat(cover('Anew.').style.top);
    const before = top();
    act(() => openDocument.set({ pageText: { p1: { ...wordsOn('p1', LETTER), lines: [] } } }));
    expect(top()).toBeCloseTo(before);
    press(cover('Anew.'));
    expect(blockField()).toHaveStyle({ top: `${block.top - 3}px` });
  });
});
