////////////////////////////////////////////////////////////////////////////////??PACKAGES
import { act, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
////////////////////////////////////////////////////////////////////////////////////??TEST
import { blankPages, editorWith, elements } from '../../../test/editor';
import { renderApp } from '../../../test/harness';
import { element } from '../../../test/pdfs';
////////////////////////////////////////////////////////////////////////////////??CONTEXTS
import { openDocument } from '../../document';
////////////////////////////////////////////////////////////////////////////////?USE-CASES
import { askWhereTo } from '../application/tools';
//////////////////////////////////////////////////////////////////////////////////??DOMAIN
import type { LinkElement } from '../domain/elements';
//////////////////////////////////////////////////////////////////////////////??COMPONENTS
import LinkDialog from './LinkDialog';
////////////////////////////////////////////////////////////////////////////////////////??

const link = (over: Partial<LinkElement> = {}): LinkElement =>
  element({ id: 1, type: 'link', pageId: 'p1', x: 10, y: 10, w: 90, h: 20, target: { kind: 'url', url: '' }, ...over }) as LinkElement;

/** The dialog as it is once this link was drawn, or pressed twice. */
const ask = (el = link()) => {
  editorWith([el], blankPages(3));
  renderApp(<LinkDialog />);
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  act(() => askWhereTo(el));
};
const button = (name: string) => screen.getByRole('button', { name });
const press = (name: string) => userEvent.click(button(name));
const choose = (name: string) => userEvent.click(screen.getByRole('tab', { name }));

describe('where a link leads', () => {
  it('is an address, which has to be there before it is saved', async () => {
    ask();
    expect(button('Save')).toBeDisabled();
    await userEvent.type(screen.getByRole('textbox', { name: /^Address/ }), '  ');
    expect(button('Save')).toBeDisabled();
    await userEvent.type(screen.getByRole('textbox', { name: /^Address/ }), 'example.com');
    await userEvent.click(screen.getByRole('checkbox', { name: 'Show a border around the link' }));
    await press('Save');
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(elements()).toMatchObject([{ target: { kind: 'url', url: '  example.com' }, border: true }]);
  });

  it('is a page of the same file, by its place now and its name for good', async () => {
    ask();
    await choose('Page in this file');
    expect(button('Save')).toBeEnabled();
    const pages = screen.getByRole<HTMLSelectElement>('combobox', { name: 'Go to' });
    expect([...pages.options].map(({ text }) => text)).toEqual(['Page 1', 'Page 2', 'Page 3']);
    await userEvent.selectOptions(pages, 'Page 3');
    await press('Save');
    expect(elements()).toMatchObject([{ target: { kind: 'page', pageId: 'p3' }, border: false }]);
  });

  it('is the first page when somebody only says that it is a page', async () => {
    ask();
    await choose('Page in this file');
    await press('Save');
    expect(elements()).toMatchObject([{ target: { kind: 'page', pageId: 'p1' } }]);
  });

  it('is the first page again when the page it led to was deleted', async () => {
    ask(link({ target: { kind: 'page', pageId: 'deleted' } }));
    expect(screen.getByRole('combobox', { name: 'Go to' })).toHaveValue('p1');
    await press('Save');
    expect(elements()).toMatchObject([{ target: { kind: 'page', pageId: 'p1' } }]);
  });

  it('is shown as it was when it is asked about again, and changing it is one step to undo', async () => {
    ask(link({ target: { kind: 'page', pageId: 'p2' }, border: true }));
    expect(screen.getByRole('tab', { name: 'Page in this file' })).toHaveAttribute('aria-selected', 'true');
    expect(screen.getByRole('combobox', { name: 'Go to' })).toHaveValue('p2');
    expect(screen.getByRole('checkbox', { name: 'Show a border around the link' })).toBeChecked();
    await choose('Web address');
    await userEvent.type(screen.getByRole('textbox', { name: /^Address/ }), 'example.com');
    await press('Save');
    expect(elements()).toMatchObject([{ target: { kind: 'url', url: 'example.com' } }]);
    act(() => void openDocument.get().undo());
    expect(elements()).toMatchObject([{ target: { kind: 'page', pageId: 'p2' } }]);
  });

  it('is nowhere once it is removed', async () => {
    ask(link({ target: { kind: 'url', url: 'example.com' } }));
    expect(screen.getByRole('textbox', { name: /^Address/ })).toHaveValue('example.com');
    await press('Remove');
    expect(elements()).toEqual([]);
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('stays as it was when the dialog is only closed', async () => {
    ask(link({ target: { kind: 'url', url: 'example.com' } }));
    await userEvent.type(screen.getByRole('textbox', { name: /^Address/ }), '/handbook');
    await userEvent.keyboard('{Escape}');
    expect(elements()).toMatchObject([{ target: { kind: 'url', url: 'example.com' } }]);
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });
});
