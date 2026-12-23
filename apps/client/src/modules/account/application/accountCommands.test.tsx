////////////////////////////////////////////////////////////////////////////////??PACKAGES
import { act, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
////////////////////////////////////////////////////////////////////////////////////??TEST
import { freshEditor } from '../../../test/editor';
import { createFakeApi, refusal } from '../../../test/fakeApi';
import { renderApp } from '../../../test/harness';
////////////////////////////////////////////////////////////////////////////////??CONTEXTS
import { editor, runCommand } from '../../workspace';
////////////////////////////////////////////////////////////////////////////////?USE-CASES
import { ACCOUNT_COMMANDS } from './accountCommands';
import { useAccountDialog } from './accountDialog';
//////////////////////////////////////////////////////////////////////////////??COMPONENTS
import AccountGate from '../presentation/AccountGate';
import AccountMenu from '../presentation/AccountMenu';
////////////////////////////////////////////////////////////////////////////////////////??

const user = { email: 'a@example.com', verified: true, createdAt: '2026-01-01T00:00:00.000Z', marketingOptIn: false };
const NOBODY = refusal(401, 'unauthenticated', 'Sign in first.');
let api: ReturnType<typeof createFakeApi>;

const offered = () => ACCOUNT_COMMANDS.filter(({ enabled }) => enabled?.()).map(({ id }) => id);
const show = () =>
  renderApp(
    <>
      <AccountGate />
      <AccountMenu folded={false} />
    </>,
  );

beforeEach(() => {
  api = createFakeApi()
    .install()
    .on('listDownloads', { body: { downloads: [] } });
  freshEditor();
});

describe('what the palette has for an account', () => {
  it('is nothing before the server has said who this is, nor while it is away, nor once the editor is gone', async () => {
    api.on('getAccount', { status: 503 });
    const { unmount } = show();
    expect(offered()).toEqual([]);
    await waitFor(() => expect(api.requests('getAccount')).toHaveLength(1));
    await act(() => new Promise<void>(done => setTimeout(done, 20)));
    expect(offered()).toEqual([]);
    unmount();
    api.on('getAccount', { body: { user } });
    const again = show();
    await waitFor(() => expect(offered()).toEqual(['account', 'sign-out']));
    again.unmount();
    expect(offered()).toEqual([]);
  });

  it('is a way in for somebody who is not signed in, with nothing waiting behind it', async () => {
    api.on('getAccount', NOBODY);
    show();
    await waitFor(() => expect(offered()).toEqual(['sign-in']));
    useAccountDialog.setState({ waiting: vi.fn(async () => undefined) });
    act(() => runCommand('sign-in'));
    expect(useAccountDialog.getState()).toMatchObject({ view: 'signin', waiting: null });
  });

  it('is the email for somebody who has not confirmed their address', async () => {
    api.on('getAccount', { body: { user: { ...user, verified: false } } });
    show();
    await waitFor(() => expect(offered()).toEqual(['confirm-email', 'account', 'sign-out']));
    act(() => runCommand('confirm-email'));
    expect(useAccountDialog.getState().view).toBe('sent');
  });

  it('opens the menu of the account, from the sheet of the tools on a phone, and closes it for a dialog', async () => {
    api.on('getAccount', { body: { user } });
    vi.stubGlobal('matchMedia', (media: string) => ({
      matches: media.startsWith('not all'),
      media,
      addEventListener: () => undefined,
      removeEventListener: () => undefined,
    }));
    const seen = vi.spyOn(Element.prototype, 'scrollIntoView');
    show();
    await waitFor(() => expect(offered()).toContain('account'));
    act(() => runCommand('account'));
    expect(editor.get().panel).toBe('tools');
    expect(seen.mock.contexts).toContain(screen.getByRole('button', { name: 'a@example.com' }));
    await userEvent.click(await screen.findByRole('button', { name: 'Delete account' }));
    expect(useAccountDialog.getState()).toMatchObject({ view: 'delete', menuOpen: false });
    act(() => useAccountDialog.setState({ menuOpen: true }));
    act(() => useAccountDialog.getState().open('signin'));
    expect(useAccountDialog.getState().menuOpen).toBe(false);
  });

  it('signs somebody out, and then offers the way in again', async () => {
    api.on('getAccount', { body: { user } }).on('signOut', { body: { ok: true } });
    show();
    await waitFor(() => expect(offered()).toContain('sign-out'));
    api.on('getAccount', NOBODY);
    act(() => runCommand('sign-out'));
    await waitFor(() => expect(offered()).toEqual(['sign-in']));
    expect(api.requests('signOut')).toHaveLength(1);
  });
});
