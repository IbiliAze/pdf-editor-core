////////////////////////////////////////////////////////////////////////////////////??TEST
import { createFakeApi, refusal } from '../../../test/fakeApi';
////////////////////////////////////////////////////////////////////////////////////?STORE
import { makeStore } from '../../../store/configureStore';
////////////////////////////////////////////////////////////////////////////////?USE-CASES
import { startWaiting, useAccountDialog } from './accountDialog';
import { accountGate } from './downloadGate';
////////////////////////////////////////////////////////////////////////////////////////??

const user = { email: 'a@example.com', verified: true, createdAt: '2026-01-01T00:00:00.000Z', marketingOptIn: false };
const FILE = { fileName: 'letter.pdf', pageCount: 2, byteSize: 900 };
const run = vi.fn(async () => [FILE]);
const dialog = useAccountDialog.getState;
let api: ReturnType<typeof createFakeApi>;
const ask = () => accountGate(makeStore().dispatch)(run);

beforeEach(() => {
  api = createFakeApi()
    .install()
    .on('recordDownload', { body: { ok: true } });
  useAccountDialog.setState({ view: null, email: '', waiting: null });
  run.mockClear();
});

describe('a download', () => {
  it('starts at once with a confirmed account, and is written down by its name, pages and size alone', async () => {
    api.on('getAccount', { body: { user } });
    await ask();
    expect(run).toHaveBeenCalledOnce();
    await vi.waitFor(() => expect(api.requests('recordDownload')).toHaveLength(1));
    expect(api.requests('recordDownload')[0].body).toEqual({ filename: 'letter.pdf', pageCount: 2, byteSize: 900 });
  });

  it('starts as well when the server is away or broken, because the file is made here', async () => {
    api.on('getAccount', { status: 502 });
    await ask();
    vi.stubGlobal('fetch', () => Promise.reject(new TypeError('offline')));
    await ask();
    expect(run).toHaveBeenCalledTimes(2);
    expect(dialog().view).toBeNull();
  });

  it('waits for an account, and then starts by itself, once', async () => {
    api.on('getAccount', refusal(401, 'unauthenticated', 'Sign in.'));
    await ask();
    expect(run).not.toHaveBeenCalled();
    expect(dialog().view).toBe('signup');
    dialog().open('signin', { email: 'a@example.com' });
    await startWaiting();
    expect(run).toHaveBeenCalledOnce();
    expect(dialog()).toMatchObject({ view: null, waiting: null, email: 'a@example.com' });
    await startWaiting();
    expect(run).toHaveBeenCalledOnce();
  });

  it('waits for the email when there is an account that is not confirmed', async () => {
    api.on('getAccount', { body: { user: { ...user, verified: false } } });
    await ask();
    expect(dialog().view).toBe('sent');
  });

  it('is forgotten when the dialog is closed', async () => {
    api.on('getAccount', refusal(401, 'unauthenticated', 'Sign in.'));
    await ask();
    dialog().close();
    await startWaiting();
    expect(run).not.toHaveBeenCalled();
  });
});
