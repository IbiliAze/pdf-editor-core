////////////////////////////////////////////////////////////////////////////////??PACKAGES
import { act, fireEvent, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
////////////////////////////////////////////////////////////////////////////////////??TEST
import { editorWith, elements } from '../../../test/editor';
import { renderApp } from '../../../test/harness';
import { element } from '../../../test/pdfs';
////////////////////////////////////////////////////////////////////////////////?USE-CASES
import { editor } from '../application/editorStore';
//////////////////////////////////////////////////////////////////////////////??COMPONENTS
import StylePanel from './StylePanel';
////////////////////////////////////////////////////////////////////////////////////////??

const font = { family: 'Arimo', bold: false, italic: false };
const words = element({ id: 901, type: 'text', pageId: 'p1', x: 10, y: 10, w: 100, text: 'Hello', size: 12, color: '#1d4ed8', font });
const box = element({ id: 902, type: 'whiteout', pageId: 'p1', x: 10, y: 80, w: 40, h: 40 });

const button = (name: string) => screen.getByRole('button', { name });

it('sets the type and the colour of what is added next', async () => {
  editorWith();
  renderApp(<StylePanel />);
  await userEvent.selectOptions(screen.getByLabelText('Font'), 'Tinos');
  await userEvent.click(button('Bold'));
  await userEvent.click(button('Italic'));
  await userEvent.click(button('Red'));
  expect(editor.get().textStyle).toMatchObject({ family: 'Tinos', bold: true, italic: true, color: '#dc2626' });
  expect(button('Bold')).toHaveAttribute('aria-pressed', 'true');
  expect(button('Red')).toHaveAttribute('aria-pressed', 'true');
  fireEvent.change(screen.getByLabelText('Another colour'), { target: { value: '#123456' } });
  expect(editor.get().textStyle.color).toBe('#123456');
  expect(screen.getByLabelText('Another colour')).toHaveAttribute('data-chosen', 'true');
  expect(button('Red')).toHaveAttribute('aria-pressed', 'false');
});

it('shows how the selected text is set, and changes it', async () => {
  editorWith([words]);
  editor.set({ selectedIds: [901] });
  renderApp(<StylePanel />);
  expect(button('Blue')).toHaveAttribute('aria-pressed', 'true');
  const size = screen.getByLabelText('Font size');
  expect(size).toHaveValue('12');
  await userEvent.clear(size);
  await userEvent.type(size, '24');
  expect(elements()).toMatchObject([{ size: 24, color: '#1d4ed8' }]);
});

it('takes a size with a half in it', async () => {
  editorWith([words]);
  editor.set({ selectedIds: [901] });
  renderApp(<StylePanel />);
  const size = screen.getByLabelText('Font size');
  await userEvent.clear(size);
  await userEvent.type(size, '10.5');
  expect(size).toHaveValue('10.5');
  expect(elements()).toMatchObject([{ size: 10.5 }]);
});

it('forgets a size that was half typed when something else is selected, and gives it to nothing', async () => {
  const more = element({ ...words, id: 903, size: 16 });
  editorWith([words, more]);
  editor.set({ selectedIds: [901] });
  renderApp(<StylePanel />);
  await userEvent.clear(screen.getByLabelText('Font size'));
  await userEvent.type(screen.getByLabelText('Font size'), '2');
  // A press on the page selects before the focus leaves the field.
  act(() => editor.set({ selectedIds: [903] }));
  fireEvent.blur(screen.getByLabelText('Font size'));
  expect(screen.getByLabelText('Font size')).toHaveValue('16');
  expect(elements()).toMatchObject([{ size: 12 }, { size: 16 }]);
  expect(editor.get().textStyle.size).toBe(16);
});

it('leaves the focus in the text for a letter or a colour, so that typing goes on', () => {
  editorWith();
  renderApp(<StylePanel />);
  for (const name of ['Bold', 'Green']) {
    expect(fireEvent.pointerDown(button(name))).toBe(false);
    expect(fireEvent.mouseDown(button(name))).toBe(false);
  }
});

it('copies and removes what is selected', async () => {
  editorWith([words, box]);
  renderApp(<StylePanel />);
  expect(screen.queryByRole('button', { name: 'Remove' })).not.toBeInTheDocument();
  act(() => editor.set({ selectedIds: [902] }));
  expect(screen.getByText('What you selected')).toBeInTheDocument();
  await userEvent.click(button('Duplicate'));
  expect(elements().map(({ type }) => type)).toEqual(['text', 'whiteout', 'whiteout']);
  act(() => editor.set({ selectedIds: [901, 902] }));
  expect(screen.getByText('2 things selected')).toBeInTheDocument();
  await userEvent.click(button('Remove'));
  expect(elements()).toHaveLength(1);
});

it('ends the typing when the focus goes on from the panel to something else, and not before', () => {
  editorWith([words]);
  renderApp(
    <>
      <StylePanel />
      <button type="button">Elsewhere</button>
    </>,
  );
  const typing = { kind: 'element', id: 901, text: 'Hello there' } as never;
  act(() => editor.set({ session: typing }));
  const size = screen.getByLabelText('Font size');
  fireEvent.blur(size, { relatedTarget: button('Bold') });
  expect(editor.get().session).not.toBeNull();
  fireEvent.blur(size, { relatedTarget: button('Elsewhere') });
  expect(editor.get().session).toBeNull();
});
