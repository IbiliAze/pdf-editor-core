////////////////////////////////////////////////////////////////////////////////??PACKAGES
import { act, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
////////////////////////////////////////////////////////////////////////////////////??TEST
import { editorWith } from '../../../test/editor';
import { renderApp } from '../../../test/harness';
import { element } from '../../../test/pdfs';
////////////////////////////////////////////////////////////////////////////////??CONTEXTS
import { openDocument } from '../../document';
////////////////////////////////////////////////////////////////////////////////?USE-CASES
import { addElement } from '../application/elements';
import { installContexts } from '../application/registry';
import { beforeReplacing } from '../application/replacing';
import { markSaved } from '../application/unsaved';
//////////////////////////////////////////////////////////////////////////////??COMPONENTS
import ReplaceDialog from './ReplaceDialog';
////////////////////////////////////////////////////////////////////////////////////////??

const go = vi.fn();
const ask = async () => {
  renderApp(<ReplaceDialog />);
  addElement(element({ id: 1, type: 'whiteout', pageId: 'p1', x: 0, y: 0, w: 9, h: 9 }));
  await act(() => beforeReplacing(go));
};
const answer = (name: string) => userEvent.click(screen.getByRole('button', { name }));

beforeEach(() => {
  go.mockClear();
  editorWith();
  openDocument.set({ fileName: 'lease' });
  markSaved();
});

describe('the question before another document takes the place of this one', () => {
  it('names what would be lost, and staying loses nothing', async () => {
    await ask();
    expect(screen.getByRole('dialog', { name: 'Open another document?' })).toHaveTextContent(
      /lease has changes that are neither in a file nor kept in this browser/,
    );
    await answer('Stay here');
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(go).not.toHaveBeenCalled();
  });

  it('names what is not finished as well, or alone', async () => {
    const typing = { called: 'a reply', now: () => 'Half', onChange: () => () => undefined, takeBack: async () => undefined, commit: vi.fn() };
    installContexts([{ name: 'beside', typing }]);
    renderApp(<ReplaceDialog />);
    await act(() => beforeReplacing(go));
    expect(screen.getByRole('dialog')).toHaveTextContent(
      'lease has a reply. None of that is in a file or kept in this browser, and it is lost when another document is opened. To keep it, stay here, finish or copy what you were writing, and download the document.',
    );
    await answer('Stay here');
    expect(typing.commit).not.toHaveBeenCalled();
    act(() => addElement(element({ id: 1, type: 'whiteout', pageId: 'p1', x: 0, y: 0, w: 9, h: 9 })));
    await act(() => beforeReplacing(go));
    expect(screen.getByRole('dialog')).toHaveTextContent('lease has changes and a reply. None of that');
    await answer('Open and lose it');
    expect(go).toHaveBeenCalledOnce();
  });

  it('goes on once it is told to', async () => {
    await ask();
    await answer('Open and lose the changes');
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(go).toHaveBeenCalledOnce();
  });
});
