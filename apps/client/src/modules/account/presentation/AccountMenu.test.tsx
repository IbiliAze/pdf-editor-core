////////////////////////////////////////////////////////////////////////////////??PACKAGES
import { act, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { eightmileUrl } from '@pdf-editor/contracts';
////////////////////////////////////////////////////////////////////////////////////??TEST
import { createFakeApi, refusal } from '../../../test/fakeApi';
import { renderApp } from '../../../test/harness';
////////////////////////////////////////////////////////////////////////////////?USE-CASES
import { useAccountDialog } from '../application/accountDialog';
//////////////////////////////////////////////////////////////////////////////??COMPONENTS
import AccountMenu from './AccountMenu';
////////////////////////////////////////////////////////////////////////////////////////??

const user = { email: 'a@example.com', verified: true, createdAt: '2026-01-01T00:00:00.000Z', marketingOptIn: false };
const record = (id: number) => ({ id, filename: `file-${id}.pdf`, pageCount: id, byteSize: 2048, createdAt: '2026-01-02T10:00:00.000Z' });
const dialog = useAccountDialog.getState;
let api: ReturnType<typeof createFakeApi>;

beforeEach(() => {
  api = createFakeApi()
    .install()
    .on('getAccount', { body: { user } })
    .on('listDownloads', { body: { downloads: [] } });
  useAccountDialog.setState(useAccountDialog.getInitialState(), true);
});

const theAccount = () => screen.findByRole('button', { name: 'a@example.com' });
const openMenu = async () => userEvent.click(await theAccount());

describe('the foot of the tools, with nobody signed in', () => {
  it('keeps its way to sign in when the sidebar is folded, and forgets what an earlier download waited for', async () => {
    api.on('getAccount', refusal(401, 'unauthenticated', 'Sign in first.'));
    useAccountDialog.setState({ waiting: vi.fn(async () => undefined) });
    renderApp(<AccountMenu folded />);
    const signIn = await screen.findByRole('button', { name: 'Sign in' });
    expect(signIn).toHaveAttribute('title', 'Sign in');
    await userEvent.click(signIn);
    expect(dialog()).toMatchObject({ view: 'signin', waiting: null });
  });

  it('says nothing while the server is away, because nobody can sign in then', async () => {
    api.on('getAccount', { status: 503 });
    renderApp(<AccountMenu folded={false} />);
    await waitFor(() => expect(api.requests('getAccount')).toHaveLength(1));
    // Long enough for the answer to be read and shown.
    await act(() => new Promise<void>(done => setTimeout(done, 20)));
    expect(screen.queryByRole('button')).not.toBeInTheDocument();
  });
});

describe('the account that is signed in', () => {
  it('is one letter in a folded sidebar, and still says whose it is', async () => {
    renderApp(<AccountMenu folded />);
    const account = await theAccount();
    expect(account).toHaveAttribute('title', 'a@example.com');
    expect(within(account).getByText('A')).toBeInTheDocument();
    await openMenu();
    expect(screen.getByText('Email confirmed')).toBeInTheDocument();
  });

  it('is marked until its address is confirmed, and leads to the email', async () => {
    api.on('getAccount', { body: { user: { ...user, verified: false } } });
    renderApp(<AccountMenu folded={false} />);
    expect(within(await theAccount()).getByText('A')).toHaveAttribute('data-unconfirmed');
    await openMenu();
    expect(screen.queryByText('Email confirmed')).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Email not confirmed. Confirm now' }));
    expect(dialog().view).toBe('sent');
    expect(screen.queryByRole('button', { name: 'Sign out' })).not.toBeInTheDocument();
  });

  it('closes with Escape, and with a second press', async () => {
    renderApp(<AccountMenu folded={false} />);
    await openMenu();
    expect(screen.getByRole('button', { name: 'Sign out' })).toBeInTheDocument();
    await userEvent.keyboard('{Escape}');
    expect(screen.queryByRole('button', { name: 'Sign out' })).not.toBeInTheDocument();
    await openMenu();
    await openMenu();
    expect(screen.queryByRole('button', { name: 'Sign out' })).not.toBeInTheDocument();
  });

  it('leads to what else we build, in a tab of its own', async () => {
    renderApp(<AccountMenu folded={false} />);
    await openMenu();
    const link = screen.getByRole('link', { name: 'What we build' });
    expect(link).toHaveAttribute('href', eightmileUrl('account'));
    expect(link).toHaveAttribute('target', '_blank');
  });
});

describe('the downloads in the menu', () => {
  it('are the last twelve, each with its pages and its size, and the keyboard can scroll them', async () => {
    let answer = (_: unknown) => undefined as void;
    api.on('listDownloads', () => new Promise(resolve => (answer = resolve as never)));
    renderApp(<AccountMenu folded={false} />);
    await openMenu();
    expect(screen.getByText('Loading…')).toBeInTheDocument();
    answer({ body: { downloads: Array.from({ length: 14 }, (_, i) => record(i + 1)) } });
    const list = await screen.findByRole('list', { name: 'Recent downloads' });
    expect(within(list).getAllByRole('listitem')).toHaveLength(12);
    expect(within(list).getAllByRole('listitem')[0]).toHaveTextContent(/^file-1\.pdf1 page · 2 KB · /);
    expect(list).toHaveAttribute('tabindex', '0');
    expect(screen.queryByText('Loading…')).not.toBeInTheDocument();
  });

  it('are asked for on every opening, so that one made on another device is there', async () => {
    api.on('listDownloads', { body: { downloads: [record(1)] } });
    renderApp(<AccountMenu folded={false} />);
    await openMenu();
    expect(await screen.findByText('file-1.pdf')).toBeInTheDocument();
    await userEvent.keyboard('{Escape}');
    api.on('listDownloads', { body: { downloads: [record(2), record(1)] } });
    await openMenu();
    expect(await screen.findByText('file-2.pdf')).toBeInTheDocument();
  });

  it('say how to try again when they do not come', async () => {
    api.on('listDownloads', { status: 500 });
    renderApp(<AccountMenu folded={false} />);
    await openMenu();
    expect(await screen.findByText('Your downloads could not be loaded. Open this menu again to retry.')).toBeInTheDocument();
    api.on('listDownloads', { body: { downloads: [record(1)] } });
    await openMenu();
    await openMenu();
    expect(await screen.findByText('file-1.pdf')).toBeInTheDocument();
    expect(screen.queryByText(/could not be loaded/)).not.toBeInTheDocument();
  });
});
