////////////////////////////////////////////////////////////////////////////////??PACKAGES
import { act, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
////////////////////////////////////////////////////////////////////////////////////??TEST
import { dragOver, editorWith, elements } from '../../../test/editor';
import { renderApp } from '../../../test/harness';
import { wordsOn } from '../../../test/words';
////////////////////////////////////////////////////////////////////////////////??CONTEXTS
import { openDocument, type Page } from '../../document';
import { editor, runCommand, STYLE_PANEL } from '../../workspace';
////////////////////////////////////////////////////////////////////////////////?USE-CASES
import { addField, FIELD_TOOL, useFieldTool } from '../application/fieldTool';
//////////////////////////////////////////////////////////////////////////////////??DOMAIN
import type { FieldElement } from '../domain/fieldElement';
//////////////////////////////////////////////////////////////////////////////??COMPONENTS
import KindBar from './KindBar';
////////////////////////////////////////////////////////////////////////////////////////??

const fields = (): FieldElement[] => elements() as FieldElement[];
const page = (): Page => openDocument.get().pages[0];
const bar = () => screen.queryByRole('group', { name: 'Form field' });
const button = (name: string) => within(bar()!).getByRole('button', { name });
const press = (name: string) => userEvent.click(button(name));

beforeEach(() => editorWith());

describe('the kinds of field', () => {
  it('are under the pages for as long as the tool is in hand and a document is open', () => {
    renderApp(<KindBar />);
    expect(bar()).toBeNull();
    act(() => editor.get().setTool(FIELD_TOOL));
    expect(within(bar()!).getAllByRole('button').map(one => one.textContent)).toEqual([
      'Text',
      'Tick box',
      'Radio',
      'Dropdown',
      'Date',
      'Signature',
      'Add to this page',
    ]); // prettier-ignore
    act(() => openDocument.set({ pages: [] }));
    expect(bar()).toBeNull();
  });

  it('are chosen one at a time, and the next press puts one there', async () => {
    editor.set({ tool: FIELD_TOOL });
    renderApp(<KindBar />);
    expect(button('Text field')).toHaveAttribute('aria-pressed', 'true');
    await press('Signature box');
    expect(button('Text field')).toHaveAttribute('aria-pressed', 'false');
    expect(button('Signature box')).toHaveAttribute('aria-pressed', 'true');
    act(() => dragOver(page(), [{ x: 30, y: 60 }]));
    expect(fields()).toMatchObject([{ kind: 'signature' }]);
  });

  it('say which group the next radio button joins, and begin another one', async () => {
    editor.set({ tool: FIELD_TOOL });
    renderApp(<KindBar />);
    await press('Radio button');
    expect(bar()).toHaveTextContent('Click where it goes');
    act(() => dragOver(page(), [{ x: 30, y: 60 }]));
    expect(bar()).toHaveTextContent('The next one joins the group “Choice 1”.');
    await press('New group');
    expect(bar()).toHaveTextContent('Click where it goes');
    act(() => dragOver(page(), [{ x: 30, y: 90 }]));
    expect(fields().map(({ name }) => name)).toEqual(['Choice 1', 'Choice 2']);
  });

  it('lead to what can be set for the field that is selected, unless that is open already', async () => {
    editor.set({ tool: FIELD_TOOL });
    renderApp(<KindBar />);
    expect(within(bar()!).queryByRole('button', { name: 'Options' })).toBeNull();
    await press('Add to this page');
    await press('Options');
    expect(editor.get().panel).toBe(STYLE_PANEL);
    expect(within(bar()!).queryByRole('button', { name: 'Options' })).toBeNull();
  });
});

describe('a field for whoever cannot press the page', () => {
  it('comes to the middle of what is seen, clear of the one before, and has no name of the words it happens to lie on', () => {
    openDocument.set({ pageText: { p1: wordsOn('p1', [['Send me news', 60, 150]]) } });
    runCommand('field-text');
    runCommand('field-text');
    expect(fields()).toMatchObject([
      { name: 'Text 1', x: 110, y: 139 },
      { name: 'Text 2', x: 110, y: 167 },
    ]);
    expect(editor.get()).toMatchObject({ tool: FIELD_TOOL, selectedIds: [fields()[1].id] });
    runCommand('nudge-right');
    expect(fields()[1].x).toBe(111);
    runCommand('field-signature');
    expect(useFieldTool.getState().kind).toBe('signature');
  });

  it('lies on the last one where there is no more room under it', () => {
    for (let i = 0; i < 8; i += 1) addField('text', { page: page(), middle: { x: 200, y: 150 } });
    expect(Math.max(...fields().map(({ y, h }) => y + h))).toBeLessThanOrEqual(300);
  });

  it('is not offered before a document is open', () => {
    editorWith([], []);
    runCommand('field-text');
    expect(fields()).toEqual([]);
  });
});
