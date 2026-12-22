////////////////////////////////////////////////////////////////////////////////??PACKAGES
import { ROUTES } from '@pdf-editor/contracts';
////////////////////////////////////////////////////////////////////////////////////?STORE
import { apiError, baseQuery, failureOf, request, UNREACHABLE } from './baseQuery';
////////////////////////////////////////////////////////////////////////////////////////??

const asked = vi.fn();
const answering = (response: () => Response | Promise<Response>) =>
  vi.stubGlobal('fetch', async (url: string, init: RequestInit) => {
    asked(url, init);
    return response();
  });
const send = (body?: unknown) =>
  baseQuery(request(body === undefined ? ROUTES.getAccount : ROUTES.signIn, body), { signal: new AbortController().signal } as never, {});

beforeEach(() => asked.mockClear());

describe('asking the API', () => {
  it('sends JSON with the cookie of this site, and nothing when there is nothing to send', async () => {
    answering(() => new Response('{"user":null}'));
    expect(await send()).toEqual({ data: { user: null } });
    expect(asked).toHaveBeenLastCalledWith('/api/auth/me', expect.objectContaining({ method: 'GET', credentials: 'same-origin', body: undefined }));
    await send({ email: 'a@example.com' });
    expect(asked.mock.lastCall?.[1]).toMatchObject({ method: 'POST', body: '{"email":"a@example.com"}', headers: { 'content-type': 'application/json' } });
  });

  it('takes an empty answer for an answer', async () => {
    answering(() => new Response(null, { status: 204 }));
    expect(await send()).toEqual({ data: {} });
  });

  it('gives the reason and the words of a refusal', async () => {
    answering(() => new Response('{"error":"bad_credentials","message":"They do not match."}', { status: 401 }));
    expect(await send({})).toEqual({ error: { status: 401, reason: 'bad_credentials', message: 'They do not match.' } });
  });

  it('says that the server cannot be reached', async () => {
    answering(() => Promise.reject(new TypeError('offline')));
    expect(await send()).toEqual({ error: UNREACHABLE });
  });
});

describe('a failure', () => {
  it('is put in plain words when the answer is not from the API', () => {
    expect(failureOf(502, '<html>Bad gateway</html>')).toMatchObject({ reason: null, message: expect.stringContaining('Try again') });
    expect(failureOf(429, '')).toMatchObject({ message: expect.stringContaining('Too many attempts') });
    expect(failureOf(400, '{"error":"unheard of"}').reason).toBeNull();
  });

  it('is told from an error that never was one of the API', () => {
    expect(apiError(UNREACHABLE)).toBe(UNREACHABLE);
    for (const other of [null, 'words', new Error('no'), { status: 'FETCH_ERROR', message: '' }]) expect(apiError(other)).toBeNull();
  });
});
