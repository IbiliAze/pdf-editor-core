////////////////////////////////////////////////////////////////////////////////??PACKAGES
import { MAX_REQUEST_BODY_BYTES, ROUTES, type ApiRoute, type RouteName } from '@pdf-editor/contracts';
//////////////////////////////////////////////////////////////////////////////////?SUPPORT
import { PASSWORD, call, signUp } from './support/accounts';
import { createTestApp, type TestApp } from './support/app';
import { closeTestPool, ensureMigrated, hasTestDatabase, testPool, truncateAll } from './support/database';
////////////////////////////////////////////////////////////////////////////////////////??

const MINUTE = 60_000;

describe.skipIf(!hasTestDatabase)('the request pipeline', () => {
  let t: TestApp;
  beforeAll(async () => {
    await ensureMigrated();
    t = await createTestApp();
  });
  beforeEach(async () => {
    await truncateAll();
    t.mailer.clear();
  });
  afterAll(async () => {
    await t?.close();
    await closeTestPool();
  });

  const login = (headers: Record<string, string>, payload?: string) => t.app.inject({ method: 'POST', url: ROUTES.signIn.path, headers, payload });

  it('answers what it does not know with a body like every other refusal', async () => {
    const answer = await t.app.inject({ method: 'GET', url: '/api/nothing-here' });
    expect([answer.statusCode, answer.json()]).toEqual([404, { message: expect.any(String) }]);
    expect(answer.headers).toMatchObject({ 'x-content-type-options': 'nosniff', 'cache-control': 'no-store' });
  });

  // Fastify gives up on these before any hook or filter of ours.
  it.each(['/api/auth/%c0%ae', '/api/downloads/%ff', '/%'])('answers %s, which cannot be read, as it answers any other mistake', async url => {
    const answer = await t.app.inject({ method: 'GET', url });
    expect([answer.statusCode, answer.json()]).toEqual([400, { message: 'Bad Request', error: 'invalid' }]);
    expect(answer.headers).toMatchObject({ 'x-content-type-options': 'nosniff', 'cache-control': 'no-store' });
  });

  it.each(['application/x-www-form-urlencoded', 'text/plain', 'multipart/form-data; boundary=x'])('refuses a form another site could post, unread: %s', async type => {
    const answer = await login({ 'content-type': type }, 'a=b');
    expect([answer.statusCode, answer.json()]).toEqual([415, { message: 'Unsupported Media Type' }]);
  });

  it('refuses what is not JSON, and what is too large, without reading further', async () => {
    const json = { 'content-type': 'application/json' };
    const broken = await login(json, '{"email":');
    expect([broken.statusCode, broken.json()]).toEqual([400, { message: "Body is not valid JSON but content-type is set to 'application/json'", error: 'invalid' }]);
    const large = await login(json, JSON.stringify({ email: 'a@example.test', password: 'x'.repeat(MAX_REQUEST_BODY_BYTES) }));
    expect([large.statusCode, large.json()]).toEqual([413, { message: 'Request body is too large' }]);
  });

  it('names what is missing when there is no body at all', async () => {
    const answer = await login({});
    expect([answer.statusCode, answer.json()]).toEqual([400, { error: 'invalid', message: 'email: Enter your email address, password: Enter your password' }]);
  });

  it('refuses a field it does not know, by its name', async () => {
    expect(await call(t, 'signIn', { body: { email: 'a@example.test', password: 'x', admin: true } })).toMatchObject({ status: 400, body: { error: 'invalid', field: 'admin' } });
  });

  it('allows no other origin, preflight included', async () => {
    const answer = await t.app.inject({ method: 'OPTIONS', url: '/api/auth/me', headers: { origin: 'https://elsewhere.example', 'access-control-request-method': 'POST' } });
    expect(Object.keys(answer.headers).filter(name => name.startsWith('access-control-'))).toEqual([]);
  });

  it('refuses every write a page of another site makes, before anything is counted or looked up', async () => {
    const person = await signUp(t, 'ada@example.test');
    await truncateCounts();
    const writes = (Object.keys(ROUTES) as RouteName[]).filter(name => ROUTES[name].method === 'post');
    for (const name of writes) {
      expect({ name, ...(await person.as(name, { body: { password: PASSWORD }, headers: { origin: 'https://evil.example' } })) }).toMatchObject({ name, status: 403, body: { error: 'forbidden_origin' }, cookie: undefined });
    }
    expect((await testPool().query('select 1 from attempt_counters')).rowCount).toBe(0);
    expect((await person.as('getAccount')).status).toBe(200);
    expect((await person.as('signOut', { headers: { origin: 'https://pdf.test' } })).status).toBe(200);
  });

  const truncateCounts = () => testPool().query('truncate attempt_counters');

  describe('the limits of the route table', () => {
    const limited = (Object.keys(ROUTES) as RouteName[]).filter(name => (ROUTES[name] as ApiRoute).limit);

    it('are on every route that looks at a password, sends an email or writes', () => {
      const writes = (Object.keys(ROUTES) as RouteName[]).filter(name => ROUTES[name].method === 'post');
      // Signing out writes, and refusing it would keep somebody signed in.
      expect(writes.filter(name => !limited.includes(name))).toEqual(['signOut']);
    });

    it.each(limited.map(name => [name, (ROUTES[name] as ApiRoute).limit!] as const))('%s: one address may ask so often, whatever it asks, and another as often again', async (name, { max, minutes }) => {
      const from = (address: string) => call(t, name, { body: {}, headers: { 'x-forwarded-for': address } });
      const answers = await Promise.all(Array.from({ length: max + 1 }, () => from('203.0.113.7')));
      const refused = answers.filter(answer => answer.status === 429);
      expect(refused).toHaveLength(1);
      expect(refused[0]).toMatchObject({ body: { error: 'rate_limited', retryAfterSeconds: minutes * 60 }, headers: { 'retry-after': String(minutes * 60) } });
      expect((await from('203.0.113.8')).status).not.toBe(429);
      t.clock.advance(minutes * MINUTE - 1_000);
      expect((await from('203.0.113.7')).headers['retry-after']).toBe('1');
      t.clock.advance(1_000);
      expect((await from('203.0.113.7')).status).not.toBe(429);
    });

    it('count the address the proxy saw, and not the one a caller writes in front of it', async () => {
      const { max } = ROUTES.forgotPassword.limit;
      for (let n = 1; n <= max; n += 1) await call(t, 'forgotPassword', { body: {}, headers: { 'x-forwarded-for': `10.9.9.${n}, 203.0.113.7` } });
      expect((await call(t, 'forgotPassword', { body: {}, headers: { 'x-forwarded-for': '10.9.9.99, 203.0.113.7' } })).status).toBe(429);
    });
  });
});
