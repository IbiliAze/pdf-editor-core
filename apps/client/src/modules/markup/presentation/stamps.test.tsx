////////////////////////////////////////////////////////////////////////////////??PACKAGES
import { act, fireEvent, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useRef } from 'react';
////////////////////////////////////////////////////////////////////////////////////??TEST
import { at, blankPages, editorWith, elements } from '../../../test/editor';
import { installEngine } from '../../../test/engine';
import { renderApp } from '../../../test/harness';
import { element } from '../../../test/pdfs';
////////////////////////////////////////////////////////////////////////////////??CONTEXTS
import { openDocument, useDocument } from '../../document';
import { rotatePages } from '../../pages/application/pageActions';
import { boundsOf, editor, runCommand } from '../../workspace';
import { beginResize, dragTo, endDrag } from '../../workspace/application/drag';
import { pagePointerDown } from '../../workspace/application/pointer';
import { applyStyle, shownStyle } from '../../workspace/application/style';
import ElementLayer from '../../workspace/presentation/ElementLayer';
import { useElementEvents } from '../../workspace/presentation/useElementEvents';
////////////////////////////////////////////////////////////////////////////////?USE-CASES
import { useSigning } from '../application/images';
import { askForStamp, useStamping } from '../application/stamps';
//////////////////////////////////////////////////////////////////////////////////??DOMAIN
import type { StampElement } from '../domain/elements';
import { STAMP_FONT, STAMP_SIZE } from '../domain/stamp';
//////////////////////////////////////////////////////////////////////////////??COMPONENTS
import StampDialog from './StampDialog';
////////////////////////////////////////////////////////////////////////////////////////??

const DAY = '22 December 2026';
const paid = (value: object = {}) =>
  element({ id: 1, type: 'stamp', pageId: 'p1', x: 200, y: 150, text: 'PAID', size: 28, color: '#15803d', font: STAMP_FONT, ...value });
const only = () => elements()[0] as StampElement;
const press = (name: string) => userEvent.click(screen.getByRole('button', { name }));
const choice = (name: string) => screen.getByRole('radio', { name });
const dated = () => screen.getByRole('checkbox', { name: /^With the date/ });

beforeEach(() => {
  installEngine();
  vi.useFakeTimers({ now: new Date('2026-12-22T12:00:00Z'), toFake: ['Date'] });
  editorWith([], blankPages(2));
});

describe('putting a stamp down', () => {
  const ask = (x = 200, y = 150) => {
    renderApp(<StampDialog />);
    act(() => askForStamp(openDocument.get().pages[0], { x, y }));
  };

  it('asks what it says where the page is pressed, and puts it there with its middle', async () => {
    renderApp(<StampDialog />);
    editor.set({ tool: 'stamp' });
    act(() => pagePointerDown(at({ x: 210, y: 140 }) as never, openDocument.get().pages[0], null));
    expect(screen.getByRole('dialog', { name: 'Add a stamp' })).toBeInTheDocument();
    await userEvent.click(choice('Paid'));
    await press('Place stamp');
    expect(only()).toMatchObject({ type: 'stamp', pageId: 'p1', text: 'PAID', color: '#15803d', x: 210, y: 140, size: STAMP_SIZE, font: STAMP_FONT });
    expect(only().date).toBeUndefined();
    expect(editor.get().selectedIds).toEqual([only().id]);
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('can be done with the keys alone: arrows for the words, Enter to place it', async () => {
    renderApp(<StampDialog />, { asInBrowser: true });
    act(() => askForStamp(openDocument.get().pages[0], { x: 200, y: 150 }));
    await vi.waitFor(() => expect(choice('Approved')).toHaveFocus());
    await userEvent.keyboard('{ArrowDown}');
    expect(choice('Draft')).toHaveFocus();
    expect(screen.getByRole('button', { name: 'Place stamp' })).toHaveAttribute('type', 'submit');
    // What a browser makes of Enter on a radio button. The simulated keyboard does not know it.
    fireEvent.submit(choice('Draft').closest('form')!);
    expect(only().text).toBe('DRAFT');
  });

  it('keeps all of it on the page', async () => {
    ask(399, 1);
    await press('Place stamp');
    const { x, y, w, h } = boundsOf(only())!;
    expect([x + w, y]).toEqual([expect.closeTo(400), expect.closeTo(0)]);
    expect([x > 0, y + h < 300]).toEqual([true, true]);
  });

  it('keeps it in what is shown of a page that was cropped, and makes it no larger than that', async () => {
    const crop = { x: 100, y: 60, w: 80, h: 50 };
    openDocument.set({ pages: openDocument.get().pages.map(page => ({ ...page, crop })) });
    ask(101, 61);
    await press('Place stamp');
    const { x, y, w, h } = boundsOf(only())!;
    expect(x).toBeGreaterThanOrEqual(crop.x - 0.01);
    expect(y).toBeGreaterThanOrEqual(crop.y - 0.01);
    expect(x + w).toBeLessThanOrEqual(crop.x + crop.w);
    expect(y + h).toBeLessThanOrEqual(crop.y + crop.h);
  });

  it('makes one smaller that would not fit', async () => {
    ask();
    await userEvent.click(choice('Your own words'));
    await userEvent.type(screen.getByRole('textbox', { name: 'Your words' }), 'Received and checked by the office');
    await press('Place stamp');
    expect(only().size).toBeLessThan(STAMP_SIZE);
    expect(boundsOf(only())!.w).toBeCloseTo(360);
  });

  it('writes the date of today under it when that is wanted', async () => {
    ask();
    expect(dated()).toHaveAccessibleName(`With the date, ${DAY}`);
    await userEvent.click(dated());
    expect(screen.getByRole('img', { name: `Stamp, APPROVED, ${DAY}` })).toBeInTheDocument();
    await press('Place stamp');
    expect(only().date).toBe(DAY);
  });

  it('takes one’s own words, tidied, and says what it cannot hold and what to do about it', async () => {
    ask();
    await userEvent.click(choice('Your own words'));
    expect(screen.getByRole('button', { name: 'Place stamp' })).toBeDisabled();
    const words = screen.getByRole('textbox', { name: 'Your words' });
    await userEvent.type(words, ' Seen ✓');
    expect(words).toHaveAccessibleDescription('A stamp cannot hold ✓. Take it out, or add it as an image.');
    expect(screen.getByRole('button', { name: 'Place stamp' })).toBeDisabled();
    await userEvent.type(words, '{Enter}');
    expect(elements()).toEqual([]);
    await userEvent.type(words, '{Backspace}by  Zoë{Enter}');
    expect(only()).toMatchObject({ text: 'Seen by Zoë', color: '#dc2626' });
  });

  it('has a colour of its own, and offers none that nobody could see', async () => {
    ask();
    const colours = within(screen.getByRole('group', { name: 'Colour' }));
    expect(colours.queryByRole('button', { name: 'White' })).not.toBeInTheDocument();
    expect(colours.getByRole('button', { name: 'Green' })).toHaveAttribute('aria-pressed', 'true');
    await userEvent.click(choice('Confidential'));
    expect(colours.getByRole('button', { name: 'Red' })).toHaveAttribute('aria-pressed', 'true');
    await userEvent.click(colours.getByRole('button', { name: 'Black' }));
    await press('Place stamp');
    expect(only()).toMatchObject({ text: 'CONFIDENTIAL', color: '#111827' });
  });

  it('begins the next one as the last one was, and keeps that nowhere but in this tab', async () => {
    ask();
    await userEvent.click(choice('Received'));
    await userEvent.click(dated());
    await press('Place stamp');
    act(() => askForStamp(openDocument.get().pages[1], { x: 100, y: 100 }));
    expect(choice('Received')).toBeChecked();
    expect(dated()).toBeChecked();
    await press('Place stamp');
    expect(elements()[1]).toMatchObject({ pageId: 'p2', text: 'RECEIVED', date: DAY });
    expect([localStorage.length, sessionStorage.length]).toEqual([0, 0]);
  });

  it('adds nothing when it is given up', async () => {
    ask();
    await press('Cancel');
    ask();
    await userEvent.keyboard('{Escape}');
    expect(elements()).toEqual([]);
    expect(useStamping.getState().asked).toBeNull();
  });
});

describe('a stamp that is there', () => {
  const change = () => {
    editor.set({ selectedIds: [1] });
    renderApp(<StampDialog />);
    act(() => runCommand('change-stamp'));
  };

  it('is asked about again with what it says, and changed where it is', async () => {
    editorWith([paid({ date: '1 May 2025', size: 40, turn: 90 })]);
    change();
    expect(screen.getByRole('dialog', { name: 'Change the stamp' })).toBeInTheDocument();
    expect(choice('Paid')).toBeChecked();
    expect(dated()).toHaveAccessibleName('With the date, 1 May 2025');
    await userEvent.click(choice('Copy'));
    await press('Save');
    expect(elements()).toHaveLength(1);
    expect(only()).toMatchObject({ id: 1, text: 'COPY', color: '#111827', date: '1 May 2025', x: 200, y: 150, size: 40, turn: 90 });
  });

  it('takes the date of today when its own is taken off and asked for again', async () => {
    editorWith([paid({ date: '1 May 2025' })]);
    change();
    await userEvent.click(dated());
    await userEvent.click(dated());
    await press('Save');
    expect(only().date).toBe(DAY);
  });

  it('loses its date when that is taken off, and keeps words and a colour of its own', async () => {
    editorWith([paid({ text: 'Seen', date: DAY, color: '#7c3aed' })]);
    change();
    expect(choice('Your own words')).toBeChecked();
    expect(screen.getByRole('textbox', { name: 'Your words' })).toHaveValue('Seen');
    await userEvent.click(dated());
    await press('Save');
    expect(only()).toMatchObject({ text: 'Seen', color: '#7c3aed' });
    expect(only().date).toBeUndefined();
  });

  it('can be changed by a command only while it alone is selected', () => {
    editorWith([paid(), element({ id: 2, type: 'whiteout', pageId: 'p1', x: 0, y: 0, w: 9, h: 9 })]);
    for (const selectedIds of [[], [2], [1, 2]]) {
      editor.set({ selectedIds });
      runCommand('change-stamp');
      expect(useStamping.getState().asked).toBeNull();
    }
  });
});

describe('a stamp on the page', () => {
  const OnPage = () => {
    const page = useDocument(s => s.pages[0]);
    const all = useDocument(s => s.elements);
    const events = useElementEvents(page, useRef<HTMLCanvasElement>(null));
    return <ElementLayer page={page} elements={all} events={events} />;
  };
  const show = (value?: object) => {
    editorWith([paid(value)], blankPages(1));
    editor.set({ zoom: 2, tool: 'select' });
    render(<OnPage />);
    return screen.getByRole('img', { name: /^Stamp/ });
  };

  it('is drawn round its middle at the size the page is shown in, and says what it says', () => {
    const drawn = show({ date: DAY });
    expect(drawn).toHaveAccessibleName(`Stamp, PAID, ${DAY}`);
    const { x, y, w, h } = boundsOf(only())!;
    expect([x + w / 2, y + h / 2]).toEqual([expect.closeTo(200), expect.closeTo(150)]);
    expect(Number(drawn.getAttribute('width'))).toBeCloseTo(w * 2);
    expect(parseFloat(drawn.style.left)).toBeCloseTo(x * 2);
    expect([...drawn.querySelectorAll('text')].map(({ textContent }) => textContent)).toEqual(['PAID', DAY]);
  });

  it('lies on its side after a quarter turn of its page, and comes back after four', () => {
    const drawn = show();
    const before = { ...only() };
    const { w, h } = boundsOf(before)!;
    act(() => rotatePages(['p1'], 90));
    expect(boundsOf(only())).toMatchObject({ w: expect.closeTo(h), h: expect.closeTo(w) });
    expect(drawn.querySelector('g')).toHaveAttribute('transform', expect.stringContaining('rotate(90)'));
    for (let i = 0; i < 3; i += 1) act(() => rotatePages(['p1'], 90));
    expect(only()).toEqual({ ...before, turn: 0 });
  });

  it('is opened again by a double click', () => {
    const drawn = show();
    fireEvent.pointerDown(drawn);
    expect(editor.get().selectedIds).toEqual([1]);
    fireEvent.doubleClick(drawn);
    expect(useStamping.getState().asked).toEqual({ stamp: only() });
  });

  it('is resized by its corners alone, in proportion, with the corner across from it where it was', () => {
    show();
    act(() => editor.set({ selectedIds: [1] }));
    expect(document.querySelectorAll('[data-handle]')).toHaveLength(4);
    const before = boundsOf(only())!;
    beginResize({ clientX: 0, clientY: 0 }, only(), 'se');
    act(() => dragTo({ clientX: before.w * 2, clientY: 7, shiftKey: false }));
    endDrag();
    const after = boundsOf(only())!;
    expect(after).toEqual({ x: expect.closeTo(before.x), y: expect.closeTo(before.y), w: expect.closeTo(before.w * 2), h: expect.closeTo(before.h * 2) });
    expect(only().size).toBeCloseTo(56);
  });

  it('takes its font, its size and its colour from the style controls', () => {
    show({ size: 23.456 });
    act(() => editor.set({ selectedIds: [1] }));
    expect(shownStyle(editor.get(), openDocument.get())).toMatchObject({ family: 'Arimo', bold: true, size: 23.5, color: '#15803d' });
    act(() => applyStyle({ color: '#dc2626' }));
    expect(only()).toMatchObject({ color: '#dc2626', size: 23.456 });
    act(() => applyStyle({ family: 'Lato', italic: true, size: 30 }));
    expect(only()).toMatchObject({ font: { family: 'Lato', bold: true, italic: true }, size: 30, x: 200, y: 150 });
  });
});

describe('the commands for the page that is in view', () => {
  it('put the tool down and ask, with the middle of the page for the place', async () => {
    editor.set({ tool: 'pen' });
    runCommand('stamp-page');
    expect(editor.get().tool).toBe('select');
    expect(useStamping.getState().asked).toMatchObject({ page: { id: 'p1' }, at: { x: 200, y: 150 } });
    runCommand('sign-page');
    expect(useSigning.getState().spot).toMatchObject({ page: { id: 'p1' }, at: { x: 120, y: 120 } });
  });

  it('do nothing without a document', () => {
    editorWith([], []);
    for (const id of ['stamp-page', 'sign-page']) runCommand(id);
    expect([useStamping.getState().asked, useSigning.getState().spot]).toEqual([null, null]);
  });
});
