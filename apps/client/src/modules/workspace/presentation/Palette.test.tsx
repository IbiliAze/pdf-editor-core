////////////////////////////////////////////////////////////////////////////////??PACKAGES
import { act, fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { REPORT_URL } from '@pdf-editor/contracts';
////////////////////////////////////////////////////////////////////////////////////??TEST
import { blankPages, editorWith, elements, freshEditor } from '../../../test/editor';
import { createFakeApi, refusal } from '../../../test/fakeApi';
import { renderApp } from '../../../test/harness';
import { element } from '../../../test/pdfs';
////////////////////////////////////////////////////////////////////////////////?USE-CASES
import { editor, TOOLS_PANEL, useEditor } from '../application/editorStore';
import { registry } from '../application/registry';
////////////////////////////////////////////////////////////////////////////////////?THEME
import { SCHEME_KEY } from '../../../theme/appearance';
//////////////////////////////////////////////////////////////////////////////??COMPONENTS
import Editor from './Editor';
////////////////////////////////////////////////////////////////////////////////////////??

const box = element({ id: 1, type: 'whiteout', pageId: 'p1', x: 10, y: 10, w: 90, h: 40 });
const text = element({
  id: 2,
  type: 'text',
  pageId: 'p1',
  x: 10,
  y: 80,
  w: 90,
  text: 'Dear',
  size: 12,
  color: '#000000',
  font: { family: 'Arimo', bold: false, italic: false },
});

const field = () => screen.getByRole('combobox', { name: 'What do you want to do?' });
/** The option that a screen reader is told of. */
const pointedAt = () => document.getElementById(field().getAttribute('aria-activedescendant') ?? '');
const isOpen = () => screen.queryByRole('dialog', { name: 'Commands' }) !== null;
/** Cmd or Ctrl with K, wherever the focus is. */
const callIt = () => userEvent.keyboard('{Control>}k{/Control}');
const choose = async (words: string) => {
  await callIt();
  await userEvent.keyboard(`${words}{Enter}`);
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

beforeEach(() => {
  createFakeApi()
    .install()
    .on('getAccount', refusal(401, 'unauthenticated', 'Sign in first.'));
  editorWith([box, text], blankPages(2));
  editor.set({ tool: 'select' });
});

describe('the palette', () => {
  it('is a field with a list, and says which of the list Enter would do', async () => {
    renderApp(<Editor />);
    await callIt();
    expect(screen.getByRole('dialog', { name: 'Commands' })).toHaveAttribute('aria-modal', 'true');
    expect(field()).toHaveFocus();
    expect(field()).toHaveAttribute('aria-expanded', 'true');
    expect(field()).toHaveAttribute('aria-autocomplete', 'list');
    const list = screen.getByRole('listbox', { name: 'Commands' });
    expect(field()).toHaveAttribute('aria-controls', list.id);
    expect(
      within(list)
        .getAllByRole('group')
        .map(group => group.getAttribute('aria-labelledby') && document.getElementById(group.getAttribute('aria-labelledby')!)?.textContent),
    ).toEqual(['Actions', 'Tools', 'Panels']);
    expect(pointedAt()).toHaveTextContent('Open a PDF');
    expect(screen.getAllByRole('option', { selected: true })).toEqual([pointedAt()]);
  });

  it('goes through the list with the arrows and round its ends, with the focus in the field', async () => {
    renderApp(<Editor />);
    await callIt();
    const all = screen.getAllByRole('option');
    await userEvent.keyboard('{ArrowDown}');
    expect(pointedAt()).toBe(all[1]);
    await userEvent.keyboard('{ArrowUp}{ArrowUp}');
    expect(pointedAt()).toBe(all.at(-1));
    await userEvent.keyboard('{ArrowDown}');
    expect(pointedAt()).toBe(all[0]);
    expect(field()).toHaveFocus();
  });

  it('finds by typing, begins again at the best, and says how many there are, or that there is none', async () => {
    renderApp(<Editor />);
    await callIt();
    await userEvent.keyboard('{ArrowDown}{ArrowDown}rotate');
    expect(screen.getAllByRole('option').map(({ textContent }) => textContent)).toEqual(['Rotate this page right', 'Rotate this page left']);
    expect(pointedAt()).toHaveTextContent('Rotate this page right');
    expect(within(screen.getByRole('dialog')).getByRole('status')).toHaveTextContent('2 commands');
    await userEvent.keyboard('{ArrowDown}');
    expect(pointedAt()).toHaveTextContent('Rotate this page left');
    await userEvent.keyboard(' this');
    expect(pointedAt()).toHaveTextContent('Rotate this page right');
    await userEvent.keyboard(' page left');
    expect(within(screen.getByRole('dialog')).getByRole('status')).toHaveTextContent('1 command');
    await userEvent.keyboard(' zebra');
    expect(within(screen.getByRole('dialog')).getByRole('status')).toHaveTextContent('Nothing that can be done now has that name. Try another word.');
    expect(screen.queryByRole('listbox')).not.toBeInTheDocument();
    expect(field()).toHaveAttribute('aria-expanded', 'false');
    expect(field()).not.toHaveAttribute('aria-activedescendant');
    expect(field()).not.toHaveAttribute('aria-controls');
    await userEvent.keyboard('{Enter}{ArrowDown}');
    expect(isOpen()).toBe(true);
  });

  it('does what is chosen, with Enter or with a press, and is gone by then', async () => {
    renderApp(<Editor />);
    await choose('highlight');
    expect(isOpen()).toBe(false);
    expect(editor.get().tool).toBe('highlight');
    await callIt();
    await userEvent.type(field(), 'pages');
    await userEvent.click(screen.getByRole('option', { name: /^Pages/ }));
    expect(isOpen()).toBe(false);
    expect(editor.get().panel).toBe('pages');
  });

  it('points at what is under the pointer once that moves', async () => {
    renderApp(<Editor />);
    await callIt();
    const third = screen.getAllByRole('option')[2];
    fireEvent.mouseEnter(third);
    expect(pointedAt()).not.toBe(third);
    fireEvent.mouseMove(third);
    expect(pointedAt()).toBe(third);
    // A press on the list leaves the focus in the field.
    expect(fireEvent.mouseDown(third)).toBe(false);
  });

  it('shows the keys that do the same, and tells them to a screen reader in its own way', async () => {
    renderApp(<Editor />);
    await callIt();
    await userEvent.type(field(), 'download');
    const [download] = screen.getAllByRole('option');
    expect(download).toHaveAttribute('aria-keyshortcuts', 'Control+S');
    expect(download).toHaveAccessibleName('Download');
    expect(download).toHaveTextContent('DownloadCtrlS');
  });
});

describe('leaving the palette', () => {
  /** Something beside the document that is gone once that is shown larger. */
  const Beside = () => (useEditor(s => s.zoom < 2) ? <button type="button">Rotate</button> : null);
  const button = () => screen.getByRole('button', { name: 'Rotate' });
  const withButton = () =>
    renderApp(
      <>
        <Beside />
        <Editor />
      </>,
    );

  it.each([
    ['Escape', () => userEvent.keyboard('{Escape}')],
    ['the keys that opened it', callIt],
    ['its cross', () => userEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Close' }))],
    ['a press beside it', () => userEvent.click(document.querySelector('.mantine-Modal-overlay')!)],
  ])('gives the focus back to where it was: %s', async (_how, leave) => {
    withButton();
    act(() => button().focus());
    await callIt();
    expect(field()).toHaveFocus();
    await leave();
    expect(isOpen()).toBe(false);
    expect(button()).toHaveFocus();
  });

  it('gives it back after a command as well, or to the document when what had it is gone', async () => {
    withButton();
    act(() => button().focus());
    await choose('zoom in');
    expect(button()).toHaveFocus();
    await callIt();
    act(() => editor.set({ zoom: 2 }));
    await userEvent.keyboard('{Escape}');
    expect(screen.getByRole('main')).toHaveFocus();
  });

  it('starts with an empty field the next time', async () => {
    renderApp(<Editor />);
    await callIt();
    await userEvent.keyboard('zebra{Escape}');
    await callIt();
    expect(field()).toHaveValue('');
  });
});

describe('the page behind the palette', () => {
  it('hears nothing of the keys that are pressed in it', async () => {
    renderApp(<Editor />);
    act(() => editor.set({ selectedIds: [1] }));
    await callIt();
    await userEvent.keyboard(
      'ab{Backspace}{Backspace}{Backspace}{Delete}{ArrowLeft}{ArrowDown}{Control>}z{/Control}{Control>}d{/Control}{Control>}s{/Control}',
    );
    expect(elements()).toEqual([box, text]);
    expect(editor.get().selectedIds).toEqual([1]);
    expect(screen.getAllByRole('dialog')).toHaveLength(1);
    await userEvent.keyboard('{Escape}');
    // Escape would have cleared the selection too.
    expect(editor.get().selectedIds).toEqual([1]);
  });

  it('hears nothing of a key that is still held down after it has closed the palette', async () => {
    renderApp(<Editor />);
    act(() => screen.getByRole('button', { name: 'Select' }).focus());
    await callIt();
    fireEvent.keyDown(field(), { key: 'Enter' });
    expect(isOpen()).toBe(false);
    const heard = vi.fn();
    window.addEventListener('keydown', heard);
    expect(fireEvent.keyDown(document.activeElement!, { key: 'Enter', repeat: true })).toBe(false);
    expect(heard).not.toHaveBeenCalled();
    fireEvent.keyUp(document.activeElement!, { key: 'Enter' });
    fireEvent.keyDown(document.activeElement!, { key: 'Enter' });
    fireEvent.keyDown(document.activeElement!, { key: 'Enter', repeat: true });
    expect(heard).toHaveBeenCalledTimes(2);
    window.removeEventListener('keydown', heard);
  });

  it('does nothing twice when the key that opened it is held, nor takes Enter from a word that is being put together', async () => {
    renderApp(<Editor />);
    await callIt();
    fireEvent.keyDown(field(), { key: 'Enter', repeat: true });
    fireEvent.keyDown(field(), { key: 'k', ctrlKey: true, repeat: true });
    fireEvent.keyDown(field(), { key: 'Enter', isComposing: true });
    expect(isOpen()).toBe(true);
  });
});

describe('the palette while something is typed on a page', () => {
  const typed = () => screen.getByRole('textbox', { name: 'Text' });
  const typing = async () => {
    renderApp(<Editor />);
    act(() => editor.set({ session: { kind: 'element', id: 2 } as never, selectedIds: [2] }));
    await userEvent.type(typed(), ' Sir');
    await callIt();
  };

  it('leaves the typing as it is when nothing is chosen', async () => {
    await typing();
    expect(field()).toHaveFocus();
    expect(editor.get().session).not.toBeNull();
    await userEvent.keyboard('{Escape}');
    expect(typed()).toHaveFocus();
    await userEvent.keyboard(' or');
    expect(typed()).toHaveValue('Dear Sir or');
  });

  it('goes on with it after what can be done while typing, and ends and keeps it before what cannot', async () => {
    await typing();
    await userEvent.keyboard('zoom in{Enter}');
    expect(typed()).toHaveFocus();
    await callIt();
    await userEvent.keyboard('pen{Enter}');
    expect(editor.get()).toMatchObject({ session: null, tool: 'pen' });
    expect(elements()[1]).toMatchObject({ text: 'Dear Sir' });
  });
});

describe('what the palette offers', () => {
  const offered = async () => {
    await callIt();
    const names = screen.getAllByRole('option').map(option => option.querySelector('[class*=label]')?.textContent ?? '');
    await userEvent.keyboard('{Escape}');
    return names;
  };

  it('is only what can be done without a document, when there is none', async () => {
    act(freshEditor);
    renderApp(<Editor />);
    await screen.findByRole('button', { name: 'Sign in' });
    const names = await offered();
    expect(names).toEqual(
      expect.arrayContaining([
        'Open a PDF',
        'Dark theme',
        'System theme',
        'Shortcuts and tools',
        'Report a problem or ask for a feature',
        'Sign in or create an account',
      ]),
    );
    for (const none of [
      'Download',
      'Find text',
      'Add a blank page after this one',
      'Sign this page',
      'Zoom in',
      'Undo',
      'Light theme',
      'Pages',
      'Pen',
      'Sign out',
    ]) {
      expect(names).not.toContain(none);
    }
  });

  it('is every tool, every panel and every command that can be carried out, and never one that is only a key', async () => {
    renderApp(<Editor />);
    const names = await offered();
    const { tools, panels, commands } = registry();
    for (const { label } of [...tools, ...panels]) expect(names).toContain(label);
    for (const wanted of ['Open a PDF', 'Download', 'Find text', 'Sign this page', 'Stamp this page', 'Split into separate files', 'Rotate this page left'])
      expect(names).toContain(wanted);
    for (const { label } of commands.filter(({ listed }) => listed === false)) expect(names).not.toContain(label);
    for (const cannot of ['Undo', 'Redo', 'Remove the selection', 'Duplicate the selection', 'Change the stamp']) expect(names).not.toContain(cannot);
  });

  it('follows what is selected and what was done', async () => {
    renderApp(<Editor />);
    act(() => editor.set({ selectedIds: [1] }));
    expect(await offered()).toContain('Remove the selection');
    await choose('remove the');
    expect(elements()).toEqual([text]);
    const names = await offered();
    expect(names).toContain('Undo');
    expect(names).not.toContain('Remove the selection');
  });
});

describe('the ways to the palette', () => {
  it('are a quiet button in the top bar, with its keys', async () => {
    renderApp(<Editor />);
    const button = screen.getByRole('button', { name: 'Commands' });
    expect(button).toHaveAttribute('aria-keyshortcuts', 'Control+K');
    expect(button).toHaveAttribute('aria-haspopup', 'dialog');
    await userEvent.click(button);
    expect(isOpen()).toBe(true);
    await userEvent.keyboard('{Escape}');
    expect(button).toHaveFocus();
  });

  it('are one entry among the tools on a phone, which make room for what was chosen', async () => {
    onPhone();
    renderApp(<Editor />);
    act(() => editor.get().openPanel(TOOLS_PANEL));
    await userEvent.click(screen.getByRole('button', { name: 'Find a command' }));
    await userEvent.keyboard('{Escape}');
    expect(editor.get().panel).toBe(TOOLS_PANEL);
    await userEvent.click(screen.getByRole('button', { name: 'Find a command' }));
    await userEvent.keyboard('stamp this{Enter}');
    expect(editor.get().panel).toBeNull();
    expect(screen.getByRole('dialog', { name: 'Add a stamp' })).toBeInTheDocument();
  });
});

describe('the commands of the shell', () => {
  it('open a file with the field that the button uses', async () => {
    renderApp(<Editor />);
    const asked = vi.spyOn(screen.getByLabelText<HTMLInputElement>('Open a PDF'), 'click');
    await choose('open a pdf');
    expect(asked).toHaveBeenCalledOnce();
  });

  it('change the theme and keep it, and offer the ones that are not chosen', async () => {
    renderApp(<Editor />);
    await choose('dark theme');
    await waitFor(() => expect(document.documentElement).toHaveAttribute('data-mantine-color-scheme', 'dark'));
    expect(localStorage.getItem(SCHEME_KEY)).toBe('dark');
    await callIt();
    await userEvent.keyboard('theme');
    expect(screen.getAllByRole('option').map(({ textContent }) => textContent)).toEqual(['Light theme', 'System theme']);
    await userEvent.keyboard('{Enter}');
    await waitFor(() => expect(document.documentElement).toHaveAttribute('data-mantine-color-scheme', 'light'));
    expect(localStorage.getItem(SCHEME_KEY)).toBeNull();
  });

  it('lead to where a problem is reported, in a tab of its own that learns nothing of this one', async () => {
    const opened = vi.spyOn(window, 'open').mockReturnValue(null);
    renderApp(<Editor />);
    await choose('report a problem');
    expect(opened).toHaveBeenCalledExactlyOnceWith(REPORT_URL, '_blank', 'noopener,noreferrer');
  });

  it('have a name of their own each, so that nobody has to guess between two', () => {
    const labels = registry().commands.map(({ label }) => label);
    expect(labels.filter((label, i) => labels.indexOf(label) !== i)).toEqual([]);
  });
});
