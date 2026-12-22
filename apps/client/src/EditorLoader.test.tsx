////////////////////////////////////////////////////////////////////////////////??PACKAGES
import { act, render, screen, waitFor } from '@testing-library/react';
////////////////////////////////////////////////////////////////////////////////////??TEST
import { createFakeApi, refusal } from './test/fakeApi';
import { blankPages } from './test/editor';
////////////////////////////////////////////////////////////////////////////////////?STORE
import StoreProvider from './store/StoreProvider';
////////////////////////////////////////////////////////////////////////////////??CONTEXTS
import { CONTEXTS } from './modules/all';
import { openDocument } from './modules/document';
import { registry } from './modules/workspace';
//////////////////////////////////////////////////////////////////////////////??COMPONENTS
import EditorLoader from './EditorLoader';
////////////////////////////////////////////////////////////////////////////////////////??

describe('the editor', () => {
  it('opens with every context in it, and shows a document', async () => {
    createFakeApi()
      .install()
      .on('getAccount', refusal(401, 'unauthenticated', 'Sign in first.'));
    render(
      <StoreProvider>
        <EditorLoader />
      </StoreProvider>,
    );
    expect(screen.getByText('Opening the editor…')).toBeInTheDocument();
    await waitFor(() => expect(screen.queryByText('Opening the editor…')).not.toBeInTheDocument());
    expect(registry().contexts).toEqual(CONTEXTS.map(({ name }) => name));
    expect(await screen.findByRole('button', { name: 'Sign in' })).toBeInTheDocument();
    act(() => openDocument.set({ pages: blankPages(1) }));
    expect(await screen.findByRole('button', { name: 'Download PDF' })).toBeEnabled();
  });
});
