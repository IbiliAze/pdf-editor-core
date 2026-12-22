////////////////////////////////////////////////////////////////////////////////??PACKAGES
import { ROUTES, SESSION_COOKIE, type ApiRoute, type RouteName } from '@pdf-editor/contracts';
import { randomBytes } from 'node:crypto';
//////////////////////////////////////////////////////////////////////////////////?SUPPORT
import { call } from './support/accounts';
import { createTestApp, type TestApp } from './support/app';
import { ensureMigrated, hasTestDatabase, truncateAll } from './support/database';
////////////////////////////////////////////////////////////////////////////////////////??

describe.skipIf(!hasTestDatabase)('the route table', () => {
  let t: TestApp;
  const mounted: string[] = [];

  beforeAll(async () => {
    await ensureMigrated();
    await truncateAll();
    t = await createTestApp({
      onRoute: route => {
        for (const method of [route.method].flat()) mounted.push(`${method.toLowerCase()} ${route.url}`);
      },
    });
  });
  afterAll(() => t?.close());

  const names = Object.keys(ROUTES) as RouteName[];
  const named = (auth: ApiRoute['auth']): RouteName[] => names.filter(name => ROUTES[name].auth === auth);

  it('mounts every route in ROUTES, with its method and path', () => {
    expect(names.filter(name => !mounted.includes(`${ROUTES[name].method} ${ROUTES[name].path}`))).toEqual([]);
  });

  it('mounts nothing that ROUTES does not list', () => {
    const listed = new Set(Object.values(ROUTES).map(route => `${route.method} ${route.path}`));
    // Fastify answers HEAD for every GET by itself.
    expect(mounted.filter(route => !route.startsWith('head ')).filter(route => !listed.has(route))).toEqual([]);
  });

  it('answers 401 on every route that needs a session: without one, and with one it does not know', async () => {
    const guarded = [...named('session'), ...named('confirmed')];
    expect(guarded.sort()).toEqual(['deleteAccount', 'getAccount', 'listDownloads', 'putPreferences', 'recordDownload']);
    // Made up as the test runs, so that no fixture looks like a real credential.
    const someSession = `${SESSION_COOKIE}=${randomBytes(32).toString('base64url')}`;
    for (const name of guarded) {
      for (const headers of [{}, { cookie: someSession }, { cookie: `${SESSION_COOKIE}=${'x'.repeat(5_000)}` }, { cookie: `${SESSION_COOKIE}=` }] as Record<string, string>[]) {
        expect({ name, ...(await call(t, name, { headers })) }).toMatchObject({ name, status: 401, body: { error: 'unauthenticated' }, cookie: undefined });
      }
    }
  });

  it('has a public route only where one was meant', () => {
    expect(named('public').sort()).toEqual(['forgotPassword', 'health', 'resendVerification', 'resetPassword', 'signIn', 'signOut', 'signUp', 'verifyEmail']);
  });
});
