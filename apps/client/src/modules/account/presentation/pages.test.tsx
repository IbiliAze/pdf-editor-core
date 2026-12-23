////////////////////////////////////////////////////////////////////////////////??PACKAGES
import { configure, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { EDITOR_PATH, PASSWORD_MIN_CHARS } from '@pdf-editor/contracts';
////////////////////////////////////////////////////////////////////////////////////??TEST
import { createFakeApi, refusal } from '../../../test/fakeApi';
import { renderApp } from '../../../test/harness';
//////////////////////////////////////////////////////////////////////////////??COMPONENTS
import ResetPage from './ResetPage';
import VerifyPage from './VerifyPage';
////////////////////////////////////////////////////////////////////////////////////////??

const user = { email: 'a@example.com', verified: true, createdAt: '2026-01-01T00:00:00.000Z', marketingOptIn: false };
const TOKEN = 'a'.repeat(43);
const PASSWORD = 'correct horse battery';
/** What the server says of a link that is old, used or made up. It is one answer for all three. */
const BAD_LINK = refusal(400, 'bad_token', 'That link has expired or was used already. Ask for a new one.');
let api: ReturnType<typeof createFakeApi>;

const followLink = (search = `?token=${TOKEN}`): void => window.history.replaceState(null, '', `/app/page${search}`);
const page = () => screen.getByRole('main');
const wayBack = () => screen.queryByRole('link', { name: 'Back to the editor' });

beforeEach(() => {
  api = createFakeApi().install();
  followLink();
});
afterEach(() => window.history.replaceState(null, '', '/'));

describe('the link that confirms an address', () => {
  it('says that it is at work, and then that the account is ready', async () => {
    let answer = (_: unknown) => undefined as void;
    api.on('verifyEmail', () => new Promise(resolve => (answer = resolve as never)));
    renderApp(<VerifyPage />);
    expect(screen.getByRole('status')).toHaveTextContent('Confirming your email…');
    expect(wayBack()).toBeNull();
    answer({ body: { user } });
    expect(await screen.findByRole('heading', { name: 'Email confirmed' })).toBeInTheDocument();
    expect(wayBack()).toHaveAttribute('href', EDITOR_PATH);
    expect(api.requests('verifyEmail').map(({ body }) => body)).toEqual([{ token: TOKEN }]);
  });

  it('is used once, though React mounts a page twice in development', async () => {
    api.on('verifyEmail', { body: { user } });
    // Only around the whole tree does it do so.
    configure({ reactStrictMode: true });
    renderApp(<VerifyPage />);
    configure({ reactStrictMode: false });
    await screen.findByRole('heading', { name: 'Email confirmed' });
    expect(api.requests('verifyEmail')).toHaveLength(1);
  });

  it('says what to do when it is refused, in the words of the server and no others', async () => {
    api.on('verifyEmail', BAD_LINK);
    renderApp(<VerifyPage />);
    expect(await screen.findByRole('heading', { name: 'That link did not work' })).toBeInTheDocument();
    expect(screen.getByText('That link has expired or was used already. Ask for a new one.')).toBeInTheDocument();
    // Whoever holds an old link learns nothing of the address it was sent to.
    expect(page()).not.toHaveTextContent(/account|@/);
    expect(wayBack()).toHaveAttribute('href', EDITOR_PATH);
  });

  it('does not trouble the server when its code was cut off', () => {
    followLink('');
    renderApp(<VerifyPage />);
    expect(screen.getByText('That link is missing its confirmation code. Open it from the email again.')).toBeInTheDocument();
    expect(api.requests()).toEqual([]);
  });
});

describe('the link that leads to a new password', () => {
  const type = async (password: string, again: string): Promise<void> => {
    await userEvent.type(screen.getByLabelText(/^New password/), password);
    await userEvent.type(screen.getByLabelText(/^Confirm password/), again);
  };
  const save = () => userEvent.click(screen.getByRole('button', { name: 'Save password' }));

  it('saves the password with the code of the link, and signs in', async () => {
    api.on('resetPassword', { body: { user } });
    const { store } = renderApp(<ResetPage />);
    expect(screen.getByText(`At least ${PASSWORD_MIN_CHARS} characters.`)).toBeInTheDocument();
    await type(PASSWORD, PASSWORD);
    await save();
    expect(await screen.findByText('Your password is changed and you are signed in.')).toBeInTheDocument();
    expect(wayBack()).toHaveAttribute('href', EDITOR_PATH);
    expect(screen.queryByRole('button', { name: 'Save password' })).not.toBeInTheDocument();
    expect(api.requests('resetPassword')[0].body).toEqual({ token: TOKEN, password: PASSWORD });
    await waitFor(() => expect(JSON.stringify(store.getState())).toContain('"email":"a@example.com"'));
  });

  it('sends nothing until both passwords are the same', async () => {
    api.on('resetPassword', { body: { user } });
    renderApp(<ResetPage />);
    await type(PASSWORD, `${PASSWORD}s`);
    await save();
    expect(screen.getByRole('alert')).toHaveTextContent('Those passwords do not match. Type them again.');
    expect(api.requests()).toEqual([]);
    await userEvent.type(screen.getByLabelText(/^Confirm password/), '{Backspace}');
    await save();
    expect(await screen.findByText('Your password is changed and you are signed in.')).toBeInTheDocument();
  });

  it('says one thing at a time when it is refused, and not whose link it was', async () => {
    api.on('resetPassword', BAD_LINK);
    renderApp(<ResetPage />);
    await type(PASSWORD, PASSWORD);
    await save();
    expect(await screen.findByRole('alert')).toHaveTextContent('That link has expired or was used already. Ask for a new one.');
    expect(page()).not.toHaveTextContent(/account|@/);
    await userEvent.type(screen.getByLabelText(/^Confirm password/), 's');
    await save();
    expect(screen.getAllByRole('alert').map(({ textContent }) => textContent)).toEqual(['Those passwords do not match. Type them again.']);
  });
});

describe('a page that an email opens', () => {
  it('leads to the site by the mark at its head, whatever it is about', () => {
    renderApp(<ResetPage />);
    expect(screen.getByRole('link', { name: 'Eight Mile PDF' })).toHaveAttribute('href', '/');
  });
});
