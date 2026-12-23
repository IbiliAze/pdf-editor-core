////////////////////////////////////////////////////////////////////////////////??PACKAGES
import { act, fireEvent, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createRef } from 'react';
////////////////////////////////////////////////////////////////////////////////////??TEST
import { blankPages, editorWith } from '../../../test/editor';
import { renderApp } from '../../../test/harness';
////////////////////////////////////////////////////////////////////////////////??CONTEXTS
import { openDocument, useDocument } from '../../document';
import { undo } from '../../workspace/application/elements';
//////////////////////////////////////////////////////////////////////////////??COMPONENTS
import DecorationLayer from './DecorationLayer';
import DocumentPanel from './DocumentPanel';
////////////////////////////////////////////////////////////////////////////////////////??

const bates = () => openDocument.get().decorations.bates;
const part = (name: string) => within(screen.getByRole('region', { name }));
const turn = (name: string) => userEvent.click(screen.getByRole('checkbox', { name }));
/** Puts this in a field, in place of what is there. */
const fill = (name: string, value: string) => fireEvent.change(part('Bates numbers').getByRole('textbox', { name }), { target: { value } });
const says = () => part('Bates numbers').getByRole('status').textContent;

const show = async () => {
  renderApp(<DocumentPanel />);
  await turn('Bates numbers');
};

beforeEach(() => editorWith([], blankPages(12)));

describe('Bates numbers', () => {
  it('begin at one on every page, and say from which to which they go', async () => {
    await show();
    expect(bates()).toMatchObject({ prefix: '', digits: 6, first: 1, suffix: '', position: 'br', pages: 'all' });
    expect(says()).toBe('12 pages: 000001 to 000012.');
    await turn('Bates numbers');
    expect(bates()).toBeUndefined();
  });

  it('have words before and after them, a start, a length, a place, a size, a colour and pages', async () => {
    await show();
    fill('Before it', 'EX');
    fill('After it', '-B');
    fill('First number', '120');
    fill('Digits', '8');
    fill('Size', '10.5');
    fill('Colour', '#dc2626');
    fill('Pages', '3-');
    await userEvent.selectOptions(part('Bates numbers').getByRole('combobox', { name: 'Where' }), 'Top left');
    expect(bates()).toMatchObject({ prefix: 'EX', suffix: '-B', first: 120, digits: 8, size: 10.5, color: '#dc2626', pages: '3-', position: 'tl' });
    expect(says()).toBe('10 pages: EX00000120-B to EX00000129-B.');
  });

  it('say when a single page gets one, when none does, and when they grow longer than they were meant to be', async () => {
    await show();
    fill('Pages', '4');
    expect(says()).toBe('One page: 000001.');
    fill('Pages', '40');
    expect(says()).toBe('No page gets a number. Look at the pages above.');
    fill('Pages', 'all');
    fill('Digits', '4');
    fill('First number', '9995');
    expect(says()).toBe('12 pages: 9995 to 10006. The last ones have more digits than you chose.');
  });

  it('say what stands in the same place, until one of the two is somewhere else', async () => {
    await show();
    await turn('Page numbers');
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    const where = part('Bates numbers').getByRole('combobox', { name: 'Where' });
    await userEvent.selectOptions(where, 'Bottom centre');
    expect(screen.getByRole('alert')).toHaveTextContent('In the same place: page numbers. Choose another for one of them.');
    await turn('Footer');
    fireEvent.change(part('Footer').getByRole('textbox', { name: 'In the centre' }), { target: { value: 'Private' } });
    expect(screen.getByRole('alert')).toHaveTextContent('In the same place: page numbers and footer.');
    await userEvent.selectOptions(where, 'Bottom left');
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('are seen on the pages they are for as they are set, and go with one step back', async () => {
    const Pages = () =>
      useDocument(s => s.pages).map((page, index) => (
        <section key={page.id} aria-label={page.id}>
          <DecorationLayer page={page} index={index} elements={[]} canvasRef={createRef<HTMLCanvasElement>()} />
        </section>
      ));
    await show();
    fill('Before it', 'EX');
    fill('Pages', '2-3');
    render(<Pages />);
    const on = (pageId: string) => screen.getByRole('region', { name: pageId }).textContent;
    expect(['p1', 'p2', 'p3', 'p4'].map(on)).toEqual(['', 'EX000001', 'EX000002', '']);
    expect(screen.getByText('EX000001')).toHaveStyle({ textAlign: 'right', fontSize: '9px', left: '28px' });
    act(undo);
    expect(on('p1')).toBe('EX000001');
  });
});
