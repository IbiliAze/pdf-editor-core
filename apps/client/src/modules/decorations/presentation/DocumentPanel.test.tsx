////////////////////////////////////////////////////////////////////////////////??PACKAGES
import { act, fireEvent, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createRef } from 'react';
////////////////////////////////////////////////////////////////////////////////////??TEST
import { blankPages, editorWith } from '../../../test/editor';
import { renderApp } from '../../../test/harness';
////////////////////////////////////////////////////////////////////////////////??CONTEXTS
import { openDocument, useDocument } from '../../document';
import { editor } from '../../workspace';
//////////////////////////////////////////////////////////////////////////////??COMPONENTS
import DecorationLayer from './DecorationLayer';
import DocumentPanel from './DocumentPanel';
////////////////////////////////////////////////////////////////////////////////////////??

const decorations = () => openDocument.get().decorations;
const part = (name: string) => within(screen.getByRole('region', { name }));
const turn = (name: string) => userEvent.click(screen.getByRole('checkbox', { name }));
/** Puts this in a field, in place of what is there. */
const fill = (field: HTMLElement, value: string) => fireEvent.change(field, { target: { value } });

const show = async (...parts: string[]) => {
  renderApp(<DocumentPanel />);
  for (const name of parts) await turn(name);
};

beforeEach(() => editorWith([], blankPages(3)));

describe('what a whole document can have', () => {
  const PARTS = ['Watermark', 'Page numbers', 'Header', 'Footer'];
  /** What it asks. The panel has a section of somebody else's too. */
  const asked = () => PARTS.flatMap(name => part(name).queryAllByRole('textbox'));

  it('is off at first, and asks for nothing until it is on', async () => {
    await show();
    expect(asked()).toEqual([]);
    for (const name of PARTS) {
      await turn(name);
      expect(part(name).getAllByRole('textbox').length).toBeGreaterThan(1);
    }
    expect(decorations()).toMatchObject({
      watermark: { text: 'DRAFT', angle: 45, pages: 'all' },
      pageNumbers: { template: 'Page {n} of {N}', position: 'bc', startAt: 1 },
      header: { left: '', center: '{filename}', right: '' },
      footer: { left: '', center: '', right: '' },
    });
  });

  it('is taken off again', async () => {
    await show(...PARTS);
    for (const name of PARTS) await turn(name);
    expect(decorations()).toEqual({ watermark: undefined, pageNumbers: undefined, header: undefined, footer: undefined });
    expect(asked()).toEqual([]);
  });

  it('has a watermark with its own words, size, angle, colour, opacity and pages', async () => {
    await show('Watermark');
    const watermark = part('Watermark');
    fill(watermark.getByRole('textbox', { name: 'Words' }), 'COPY');
    fill(watermark.getByRole('textbox', { name: 'Size' }), '90');
    fill(watermark.getByRole('textbox', { name: 'Angle' }), '-30');
    fill(watermark.getByRole('textbox', { name: 'Colour' }), '#ff0000');
    fill(watermark.getByRole('textbox', { name: 'Pages' }), '1-2');
    const opacity = watermark.getByRole('slider', { name: 'Opacity' });
    expect(opacity).toHaveAttribute('aria-valuenow', '25');
    fireEvent.keyDown(opacity, { key: 'ArrowRight' });
    expect(decorations().watermark).toMatchObject({ text: 'COPY', size: 90, angle: -30, color: '#ff0000', opacity: 0.26, pages: '1-2' });
  });

  it('names the button that takes a colour from the screen, where the browser has one', async () => {
    vi.stubGlobal('EyeDropper', class {});
    await show('Watermark');
    expect(part('Watermark').getByRole('button', { name: 'Take a colour from the screen' })).toBeInTheDocument();
  });

  it('keeps its colour while another is half typed', async () => {
    await show('Watermark');
    fill(part('Watermark').getByRole('textbox', { name: 'Colour' }), '#12');
    expect(decorations().watermark?.color).toBe('#9ca3af');
  });

  it('takes a colour as it is typed, letter by letter, or in its short form', async () => {
    await show('Watermark');
    const colour = part('Watermark').getByRole('textbox', { name: 'Colour' });
    await userEvent.type(colour, '{Backspace>6/}1d4ed8');
    expect(colour).toHaveValue('#1d4ed8');
    expect(decorations().watermark?.color).toBe('#1d4ed8');
    await userEvent.type(colour, '{Backspace>6/}f0a');
    await userEvent.tab();
    expect(decorations().watermark?.color).toBe('#ff00aa');
    await userEvent.type(colour, '{Backspace>2/}');
    await userEvent.tab();
    expect(colour).toHaveValue('#ff00aa');
  });

  it('has page numbers with their own words, place, size, colour and start', async () => {
    await show('Page numbers');
    const numbers = part('Page numbers');
    fill(numbers.getByRole('textbox', { name: 'Words' }), '{n}');
    await userEvent.selectOptions(numbers.getByRole('combobox', { name: 'Where' }), 'Top right');
    fill(numbers.getByRole('textbox', { name: 'Size' }), '10.5');
    fill(numbers.getByRole('textbox', { name: 'Starts at' }), '5');
    fill(numbers.getByRole('textbox', { name: 'Colour' }), '#0000ff');
    expect(decorations().pageNumbers).toMatchObject({ template: '{n}', position: 'tr', size: 10.5, startAt: 5, color: '#0000ff' });
  });

  it('has a header and a footer, each with three places, a font and a size', async () => {
    await show('Header', 'Footer');
    const header = part('Header');
    fill(header.getByRole('textbox', { name: 'On the left' }), 'Eight Mile');
    fill(header.getByRole('textbox', { name: 'In the centre' }), '');
    await userEvent.selectOptions(header.getByRole('combobox', { name: 'Font' }), 'Tinos');
    const footer = part('Footer');
    fill(footer.getByRole('textbox', { name: 'On the right' }), '{n}');
    fill(footer.getByRole('textbox', { name: 'Size' }), '12');
    expect(decorations().header).toMatchObject({ left: 'Eight Mile', center: '', right: '', size: 9, font: { family: 'Tinos' } });
    expect(decorations().footer).toMatchObject({ left: '', right: '{n}', size: 12, font: { family: 'Arimo' } });
  });

  it('can show its form fields or leave them out of sight', async () => {
    await show();
    const fields = screen.getByRole('checkbox', { name: 'Show form fields' });
    expect(fields).toBeChecked();
    await userEvent.click(fields);
    expect(fields).not.toBeChecked();
  });
});

describe('how it looks on the pages', () => {
  const Pages = () =>
    useDocument(s => s.pages).map((page, index) => (
      <section key={page.id} aria-label={page.id}>
        <DecorationLayer page={page} index={index} elements={[]} canvasRef={createRef<HTMLCanvasElement>()} />
      </section>
    ));
  const saidOn = (pageId: string) => [...screen.getByRole('region', { name: pageId }).querySelectorAll('[style]')].map(node => node.textContent);
  const node = (words: string) => screen.getByText(words);

  it('is nothing when nothing is on', () => {
    render(<Pages />);
    expect(screen.getByRole('region', { name: 'p1' })).toBeEmptyDOMElement();
  });

  it('is a watermark across the pages it is for, as large and as faint as it was set', async () => {
    await show('Watermark');
    fill(part('Watermark').getByRole('textbox', { name: 'Pages' }), '2-3');
    render(<Pages />);
    expect([saidOn('p1'), saidOn('p2'), saidOn('p3')]).toEqual([[], ['DRAFT'], ['DRAFT']]);
    act(() => editor.set({ zoom: 2 }));
    expect(screen.getAllByText('DRAFT')[0]).toHaveStyle({ fontSize: '144px', opacity: '0.25', transform: 'translate(-50%, -50%) rotate(45deg)' });
  });

  it('is a number on each page, counted from where it starts', async () => {
    await show('Page numbers');
    render(<Pages />);
    expect(['p1', 'p2', 'p3'].map(saidOn)).toEqual([['Page 1 of 3'], ['Page 2 of 3'], ['Page 3 of 3']]);
    expect(node('Page 1 of 3')).toHaveStyle({ textAlign: 'center', fontSize: '9px' });
    act(() => fill(part('Page numbers').getByRole('textbox', { name: 'Starts at' }), '7'));
    expect(saidOn('p1')[0]).toContain('Page 7');
  });

  it('is a header at the top and a footer at the bottom, with nothing where nothing was written', async () => {
    openDocument.set({ fileName: 'letter' });
    await show('Header', 'Footer');
    fill(part('Footer').getByRole('textbox', { name: 'On the right' }), '{n}');
    fill(part('Footer').getByRole('textbox', { name: 'On the left' }), '  ');
    render(<Pages />);
    expect(saidOn('p2')).toEqual(['letter', '2']);
    const [header] = screen.getAllByText('letter');
    expect(header).toHaveStyle({ top: '28px', left: '28px', width: '344px', textAlign: 'center' });
    expect(node('2')).toHaveStyle({ textAlign: 'right' });
    expect(Number.parseFloat(node('2').style.top)).toBeCloseTo(300 - 28 - 9 * 1.2);
  });

  it('keeps each to its own pages', () => {
    render(<Pages />);
    const band = {
      left: '',
      center: 'Top',
      right: '',
      font: { family: 'Arimo', bold: false, italic: false },
      size: 9,
      color: '#6b7280',
      margin: 28,
      pages: '1',
    } as const;
    const pageNumbers = { template: '{n}', position: 'bc', font: band.font, size: 9, color: '#6b7280', margin: 28, startAt: 1, pages: '3' } as const;
    act(() => openDocument.get().setDecorations({ header: band, pageNumbers }));
    expect(['p1', 'p2', 'p3'].map(saidOn)).toEqual([['Top'], [], ['3']]);
  });

  it('stands by the edges of what is shown of a page that was cropped, and across the middle of it', () => {
    const font = { family: 'Arimo', bold: false, italic: false } as const;
    const looks = { font, size: 10, color: '#000000', margin: 20, pages: 'all' };
    const crop = { x: 100, y: 50, w: 200, h: 150 };
    editorWith(
      [],
      blankPages(1).map(page => ({ ...page, crop })),
    );
    openDocument.set({
      decorations: {
        watermark: { text: 'DRAFT', font, size: 40, color: '#ff0000', opacity: 0.3, angle: 0, pages: 'all' },
        pageNumbers: { ...looks, template: 'n {n}', position: 'tl', startAt: 1 },
        bates: { ...looks, prefix: 'EX', digits: 4, first: 1, suffix: '', position: 'br' },
        header: { ...looks, left: '', center: 'top', right: '' },
        footer: { ...looks, left: 'foot', center: '', right: '' },
      },
    });
    editor.set({ zoom: 2 });
    render(<Pages />);
    expect(node('DRAFT')).toHaveStyle({ left: '400px', top: '250px' });
    expect(node('n 1')).toHaveStyle({ left: '240px', top: '140px', width: '320px' });
    expect(node('EX0001')).toHaveStyle({ left: '240px', top: '336px', width: '320px' });
    expect(node('top')).toHaveStyle({ left: '240px', top: '140px' });
    expect(node('foot')).toHaveStyle({ left: '240px', top: '336px' });
  });
});
