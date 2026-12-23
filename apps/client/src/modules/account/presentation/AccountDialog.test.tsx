////////////////////////////////////////////////////////////////////////////////??PACKAGES
import { act, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { EMAIL_AGAIN_MINUTES } from '@pdf-editor/contracts';
////////////////////////////////////////////////////////////////////////////////////??TEST
import { createFakeApi, refusal } from '../../../test/fakeApi';
import { renderApp } from '../../../test/harness';
////////////////////////////////////////////////////////////////////////////////??CONTEXTS
import { download, setDownloadGate } from '../../export';
////////////////////////////////////////////////////////////////////////////////?USE-CASES
import { useAccountDialog, type AccountView } from '../application/accountDialog';
//////////////////////////////////////////////////////////////////////////////??COMPONENTS
import AccountDialog from './AccountDialog';
import AccountGate from './AccountGate';
import AccountMenu from './AccountMenu';
////////////////////////////////////////////////////////////////////////////////////////??

const user = { email: 'a@example.com', verified: true, createdAt: '2026-01-01T00:00:00.000Z', marketingOptIn: false };
const record = (id: number, filename: string) => ({ id, filename, pageCount: 2, byteSize: 2048, createdAt: '2026-01-02T10:00:00.000Z' });
const dialog = useAccountDialog.getState;
const NOBODY = refusal(401, 'unauthenticated', 'Sign in first.');
let api: ReturnType<typeof createFakeApi>;

beforeEach(() => {
  api = createFakeApi().install().on('getAccount', NOBODY);
  useAccountDialog.setState(useAccountDialog.getInitialState(), true);
});

const show = (view: AccountView, more?: Parameters<ReturnType<typeof dialog>['open']>[1]) => {
  dialog().open(view, more);
  return renderApp(<AccountDialog />);
};
const type = (label: RegExp, value: string) => userEvent.type(screen.getByLabelText(label), value);
const press = (name: string) => userEvent.click(screen.getByRole('button', { name }));

describe('signing up', () => {
  const fillIn = async (): Promise<void> => {
    await type(/^email/i, ' a@example.com');
    await type(/^password/i, 'correct horse battery');
  };

  it('does not opt anybody in unless they tick the box', async () => {
    api.on('signUp', { body: { ok: true } });
    show('signup');
    expect(screen.getByRole('checkbox', { name: /news from Eight Mile/i })).not.toBeChecked();
    await fillIn();
    await press('Create account');
    await screen.findByText('Check your email');
    expect(api.requests('signUp')[0].body).toMatchObject({ marketingOptIn: false });
    expect(dialog()).toMatchObject({ view: 'sent', email: 'a@example.com' });
  });

  it('sends the consent, and where the visitor came from', async () => {
    api.on('signUp', { body: { ok: true } });
    sessionStorage.setItem('em-pdf-source', 'campaign:sept');
    show('signup');
    await userEvent.click(screen.getByRole('checkbox', { name: /news from Eight Mile/i }));
    await fillIn();
    await press('Create account');
    await waitFor(() => expect(api.requests('signUp')[0]?.body).toMatchObject({ marketingOptIn: true, source: 'campaign:sept' }));
  });

  it('links the legal pages in a new tab, so that an open document is kept', () => {
    show('signup');
    for (const [name, href] of [
      ['Privacy', '/privacy'],
      ['Terms', '/terms'],
      ['Cookies', '/cookies'],
    ]) {
      expect(screen.getByRole('link', { name })).toHaveAttribute('href', href);
      expect(screen.getByRole('link', { name })).toHaveAttribute('target', '_blank');
    }
  });

  it('says why when the server refuses', async () => {
    api.on('signUp', refusal(429, 'rate_limited', 'Too many attempts. Try again in ten minutes.'));
    show('signup');
    await fillIn();
    await press('Create account');
    expect(await screen.findByText('Too many attempts. Try again in ten minutes.')).toBeInTheDocument();
  });
});

describe('signing in', () => {
  const signIn = async (): Promise<void> => {
    await type(/^email/i, 'a@example.com');
    await type(/^password/i, 'correct horse battery');
    await press('Sign in');
  };

  it('starts the download that was waiting', async () => {
    api.on('signIn', { body: { user } });
    const waiting = vi.fn(async () => undefined);
    show('signin', { waiting });
    await signIn();
    await waitFor(() => expect(waiting).toHaveBeenCalledOnce());
    expect(dialog().view).toBeNull();
  });

  it('asks for the email first when the address is not confirmed', async () => {
    api.on('signIn', { body: { user: { ...user, verified: false } } });
    show('signin');
    await signIn();
    expect(await screen.findByText('Check your email')).toBeInTheDocument();
  });

  it('stays where it is when the password is wrong', async () => {
    api.on('signIn', refusal(401, 'bad_credentials', 'That email and password do not match.'));
    show('signin');
    await signIn();
    expect(await screen.findByText('That email and password do not match.')).toBeInTheDocument();
    expect(dialog().view).toBe('signin');
  });

  it('leads to a new password, and says the same whether there is an account or not', async () => {
    api.on('forgotPassword', { body: { ok: true } });
    show('signin');
    await press('Forgot password?');
    await type(/^email/i, 'nobody@example.com');
    await press('Send reset link');
    expect(await screen.findByText(/If an account exists for/)).toHaveTextContent('nobody@example.com');
  });
});

describe('waiting for the email', () => {
  it('starts the download when the link has been followed in this browser', async () => {
    const waiting = vi.fn(async () => undefined);
    show('sent', { email: 'a@example.com', waiting });
    expect(await screen.findByText(/your download starts by itself/)).toBeInTheDocument();
    api.on('getAccount', { body: { user } });
    act(() => void window.dispatchEvent(new Event('focus')));
    await waitFor(() => expect(waiting).toHaveBeenCalledOnce());
  });

  it('sends the email again, to the address that was typed', async () => {
    api.on('resendVerification', { body: { ok: true } });
    show('sent', { email: 'a@example.com' });
    await press('Send the email again');
    expect(await screen.findByText(new RegExp(`every ${EMAIL_AGAIN_MINUTES} minutes`))).toBeInTheDocument();
    expect(api.requests('resendVerification')[0].body).toEqual({ email: 'a@example.com' });
  });
});

describe('an email that is sent again', () => {
  const askAndLeave = async (leave: () => void) => {
    let answer = (): void => undefined;
    api.on('resendVerification', async () => {
      await new Promise<void>(resolve => (answer = resolve));
      return { body: { ok: true } };
    });
    show('sent', { email: 'a@example.com' });
    await press('Send the email again');
    act(leave);
    answer();
    await waitFor(() => expect(dialog().sentAt).not.toBeNull());
  };

  it('leaves whoever has gone on to sign in where they are', async () => {
    await askAndLeave(() => dialog().open('signin'));
    expect(dialog().view).toBe('signin');
  });

  it('does not open the dialog again once it was closed', async () => {
    await askAndLeave(() => dialog().close());
    expect(dialog().view).toBeNull();
  });
});

describe('deleting an account', () => {
  beforeEach(() => api.on('getAccount', { body: { user } }));

  it('names the account, asks for the password and says what goes', async () => {
    show('delete');
    expect(await screen.findByText('a@example.com')).toBeInTheDocument();
    expect(screen.getByText(/cannot be undone/i)).toBeInTheDocument();
    expect(screen.getByLabelText(/password/i)).toBeRequired();
    expect(api.requests('deleteAccount')).toEqual([]);
  });

  it('deletes it with the password, and says so', async () => {
    api.on('deleteAccount', { body: { ok: true } });
    show('delete');
    await type(/password/i, 'correct horse battery');
    api.on('getAccount', NOBODY);
    await press('Delete my account');
    expect(await screen.findByText(/have been deleted/i)).toBeInTheDocument();
    expect(api.requests('deleteAccount')[0].body).toEqual({ password: 'correct horse battery' });
    expect(dialog().waiting).toBeNull();
  });

  it('keeps it when the password is wrong', async () => {
    api.on('deleteAccount', refusal(401, 'bad_credentials', 'That password is not right.'));
    show('delete');
    await type(/password/i, 'not the password');
    await press('Delete my account');
    expect(await screen.findByText('That password is not right.')).toBeInTheDocument();
    expect(dialog().view).toBe('delete');
  });

  it('can be backed out of', async () => {
    show('delete');
    await press('Keep my account');
    expect(dialog().view).toBeNull();
    expect(api.requests('deleteAccount')).toEqual([]);
  });
});

describe('the account menu', () => {
  const openMenu = async () => userEvent.click(await screen.findByRole('button', { name: /@example.com/ }));

  it('offers to sign in when nobody is, and to delete the account when somebody is', async () => {
    const { unmount } = renderApp(<AccountMenu folded={false} />);
    await userEvent.click(await screen.findByRole('button', { name: 'Sign in' }));
    expect(dialog().view).toBe('signin');
    unmount();
    api.on('getAccount', { body: { user } }).on('listDownloads', { body: { downloads: [] } });
    renderApp(<AccountMenu folded={false} />);
    await openMenu();
    expect(await screen.findByText('No downloads yet.')).toBeInTheDocument();
    await press('Delete account');
    expect(dialog().view).toBe('delete');
  });

  it('never shows the downloads of one account to the next', async () => {
    api
      .on('getAccount', { body: { user } })
      .on('listDownloads', { body: { downloads: [record(1, 'first-account.pdf')] } })
      .on('signOut', { body: { ok: true } });
    renderApp(
      <>
        <AccountMenu folded={false} />
        <AccountDialog />
      </>,
    );
    await openMenu();
    expect(await screen.findByText('first-account.pdf')).toBeInTheDocument();
    api.on('getAccount', NOBODY);
    await press('Sign out');
    const next = { ...user, email: 'b@example.com' };
    api.on('signIn', { body: { user: next } }).on('getAccount', { body: { user: next } });
    let answer = (_: unknown) => undefined as void;
    api.on('listDownloads', () => new Promise(resolve => (answer = resolve as never)));
    await userEvent.click(await screen.findByRole('button', { name: 'Sign in' }));
    await type(/^email/i, 'b@example.com');
    await type(/^password/i, 'correct horse battery');
    await userEvent.click(screen.getAllByRole('button', { name: 'Sign in' }).at(-1)!);
    await openMenu();
    expect(screen.queryByText('first-account.pdf')).not.toBeInTheDocument();
    act(() => answer({ body: { downloads: [record(2, 'second-account.pdf')] } }));
    expect(await screen.findByText('second-account.pdf')).toBeInTheDocument();
  });

  it('lets somebody take back their consent to news', async () => {
    api
      .on('getAccount', { body: { user: { ...user, marketingOptIn: true } } })
      .on('listDownloads', { body: { downloads: [] } })
      .on('putPreferences', { body: { user } });
    renderApp(<AccountMenu folded={false} />);
    await openMenu();
    const news = await screen.findByRole('checkbox', { name: 'News from Eight Mile' });
    expect(news).toBeChecked();
    await userEvent.click(news);
    await waitFor(() => expect(news).not.toBeChecked());
    expect(api.requests('putPreferences')[0].body).toEqual({ marketingOptIn: false });
  });
});

describe('the gate before downloads', () => {
  it('is there for as long as the editor is', async () => {
    const { unmount } = renderApp(<AccountGate />);
    await download([{}]);
    expect(dialog().view).toBe('signup');
    unmount();
    dialog().close();
    const run = vi.fn(async () => undefined);
    setDownloadGate(run)();
    expect(dialog().view).toBeNull();
  });
});
