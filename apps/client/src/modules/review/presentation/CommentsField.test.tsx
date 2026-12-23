////////////////////////////////////////////////////////////////////////////////??PACKAGES
import { cleanup, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
////////////////////////////////////////////////////////////////////////////////////??TEST
import { blankPages, editorWith } from '../../../test/editor';
import { renderApp } from '../../../test/harness';
import { element } from '../../../test/pdfs';
////////////////////////////////////////////////////////////////////////////////??CONTEXTS
import { openDocument, type DocumentParts, type EditorElement } from '../../document';
import type { ExportOptions } from '../../workspace';
////////////////////////////////////////////////////////////////////////////////?USE-CASES
import { useReview } from '../application/comments';
//////////////////////////////////////////////////////////////////////////////??COMPONENTS
import CommentsField from './CommentsField';
////////////////////////////////////////////////////////////////////////////////////////??

const note = element({ id: 1, type: 'note', pageId: 'p1', x: 1, y: 1, text: 'Mine', color: '#fde047' });
const redact = (pageId: string) => element({ id: 9, type: 'redact', pageId, x: 1, y: 1, w: 9, h: 9 });

const change = vi.fn();
/** The question beside two pages, the first of which came with a comment when `isFromFile`. */
const ask = (elements: EditorElement[], isFromFile: boolean, options: ExportOptions = {}, pageIds = ['p1', 'p2'], parts: DocumentParts = {}) => {
  cleanup();
  change.mockClear();
  editorWith(
    elements,
    blankPages(2).map((page, i) => ({ ...page, source: { kind: 'pdf', docId: 'd', pageIndex: i } })),
  );
  openDocument.set({ parts });
  const comments = isFromFile ? [{ name: 'a', subtype: 'Text', author: '', text: 'Theirs', rect: [1, 1, 2, 2] as const }] : [];
  useReview.setState({ read: { 'd/0': { comments, view: [0, 0, 400, 300], unit: 1 }, 'd/1': { comments: [], view: [0, 0, 400, 300], unit: 1 } } });
  return renderApp(<CommentsField options={options} change={change} pageIds={pageIds} />);
};
const field = () => screen.queryByRole('combobox', { name: 'Comments' });
const choices = () => screen.queryAllByRole('option').map(({ textContent }) => textContent);

describe('the question which comments go into the file', () => {
  it('is asked only when there are some on the pages that are downloaded', () => {
    expect(ask([], false).container.querySelector('select')).toBeNull();
    ask([note], false, {}, ['p2']);
    expect(field()).toBeNull();
  });

  it('is whether to keep them, and all are kept unless somebody says so', async () => {
    ask([note], true);
    expect(choices()).toEqual(['Keep all of them', 'Leave all of them out']);
    expect(field()).toHaveValue('all');
    await userEvent.selectOptions(field()!, 'none');
    expect(change).toHaveBeenLastCalledWith({ comments: 'none' });
  });

  it('says what is left out and what stays', async () => {
    ask([note], true, { comments: 'none' });
    expect(
      screen.getByText('Notes and attached files are left out, and what was said about a highlight or another mark. The marks themselves stay.'),
    ).toBeInTheDocument();
    await userEvent.selectOptions(field()!, 'all');
    expect(change).toHaveBeenLastCalledWith({ comments: undefined });
  });

  it('leaves out what came with the document when something is redacted, unless somebody asks for it', async () => {
    ask([redact('p2')], true);
    expect(choices()).toEqual(['Keep only what was said here', 'Keep all of them', 'Leave all of them out']);
    expect(field()).toHaveValue('own');
    expect(
      screen.getByText('The comments and attached files that came with the document are left out, because they may say what you redacted.'),
    ).toBeInTheDocument();
    await userEvent.selectOptions(field()!, 'all');
    expect(change).toHaveBeenLastCalledWith({ comments: 'all' });
  });

  it('warns of them when they are asked for, and says that those of the redacted page are out in any case', () => {
    ask([redact('p2')], true, { comments: 'all' });
    expect(screen.getByText('The comments that came with the document may say what you redacted. Read them before you share the file.')).toBeInTheDocument();
    ask([redact('p1')], true, { comments: 'all' });
    expect(screen.getByText(/Those that came with a redacted page are left out in any case\.$/)).toBeInTheDocument();
  });

  it('is asked in the same way when only pages without a redaction are downloaded', () => {
    ask([redact('p2')], true, {}, ['p1']);
    expect(choices()).toEqual(['Keep only what was said here', 'Keep all of them', 'Leave all of them out']);
    expect(field()).toHaveValue('own');
    // The redacted page is not in the file, so nothing of it is left out.
    ask([redact('p1'), { ...note, id: 2, pageId: 'p2' }], true, { comments: 'all' }, ['p2']);
    expect(screen.queryByText(/redacted page/)).toBeNull();
  });

  it('says when something that was said here cannot be in the file', () => {
    const lost = /What you said to the comments of a redacted page is left out with them\.$/;
    ask([redact('p1')], true);
    expect(screen.queryByText(lost)).toBeNull();
    const said = { review: { 'd/0': { threads: { a: { replies: [{ name: 'r', text: 'Mine', at: 1 }] } } } } };
    for (const comments of ['own', 'all'] as const) {
      ask([redact('p1')], true, { comments }, undefined, said);
      expect(screen.getByText(lost)).toBeInTheDocument();
    }
    ask([redact('p1')], true, { comments: 'none' }, undefined, said);
    expect(screen.queryByText(lost)).toBeNull();
    ask([redact('p2')], true, {}, undefined, said);
    expect(screen.queryByText(lost)).toBeNull();
    // One’s own under a redaction, with no comment of the document there.
    const beneath = /What you wrote in a comment that lies under a redaction is left out\.$/;
    ask([note, redact('p1')], false);
    expect(screen.getByText(beneath)).toBeInTheDocument();
    ask([redact('p1'), note], false);
    expect(screen.queryByText(beneath)).toBeNull();
  });

  it('does not speak of the document’s comments when there are only one’s own', () => {
    ask([note, redact('p1')], false, { comments: 'own' });
    expect(field()).toHaveValue('all');
    expect(choices()).toHaveLength(2);
  });
});
