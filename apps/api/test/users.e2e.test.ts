//////////////////////////////////////////////////////////////////////////////////?SUPPORT
import { PASSWORD, askForAccount, call, signUp } from './support/accounts';
import { createTestApp, type TestApp } from './support/app';
import { closeTestPool, ensureMigrated, hasTestDatabase, testPool, truncateAll } from './support/database';
////////////////////////////////////////////////////////////////////////////////////////??

const tables = async (): Promise<string[]> => (await testPool().query<{ name: string }>(`select tablename as name from pg_tables where schemaname = 'public' order by 1`)).rows.map(row => row.name);
const countAll = async (): Promise<Record<string, number>> =>
  Object.fromEntries(await Promise.all((await tables()).map(async name => [name, (await testPool().query<{ n: number }>(`select count(*)::int as n from ${name}`)).rows[0]!.n] as const)));

/** No account sees, changes or takes along anything of another. `modules/users.test.ts` asserts the same over the source. */
describe.skipIf(!hasTestDatabase)('one account and another', () => {
  let t: TestApp;
  beforeAll(async () => {
    await ensureMigrated();
    t = await createTestApp();
  });
  beforeEach(async () => {
    await truncateAll();
    t.mailer.clear();
    t.clock.set('2026-12-01T09:00:00Z');
  });
  afterAll(async () => {
    await t?.close();
    await closeTestPool();
  });

  it('see their own downloads, account and news, and change no other', async () => {
    const [ada, bob] = [await signUp(t, 'ada@example.test'), await signUp(t, 'bob@example.test', { marketingOptIn: true })];
    await ada.as('recordDownload', { body: { filename: 'hers.pdf' } });
    expect((await bob.as('listDownloads')).body).toEqual({ downloads: [] });
    await ada.as('putPreferences', { body: { marketingOptIn: false } });
    expect((await bob.as('getAccount')).body).toMatchObject({ user: { email: 'bob@example.test', marketingOptIn: true } });
    expect(await bob.as('listDownloads', { query: { userId: 'ada' } })).toMatchObject({ status: 400 });
  });

  it('go alone: deleting one takes everything kept of it, and nothing of the other', async () => {
    const [ada, bob] = [await signUp(t, 'ada@example.test'), await signUp(t, 'bob@example.test')];
    for (const person of [ada, bob]) await person.as('recordDownload', { body: { filename: 'a.pdf' } });
    // Every table that keeps something of an account has something of this one, or the check below would prove nothing.
    await askForAccount(t, 'ada@example.test');
    const { attempt_counters: _counts, ...before } = await countAll();
    expect(before).toEqual({ downloads: 2, email_tokens: 1, lead_profiles: 2, sessions: 2, users: 2 });

    expect(await ada.as('deleteAccount', { body: { password: PASSWORD } })).toMatchObject({ status: 200, body: { ok: true }, cookie: '' });
    await t.settled();
    const { attempt_counters: _after, ...after } = await countAll();
    expect(after).toEqual({ downloads: 1, email_tokens: 0, lead_profiles: 1, sessions: 1, users: 1 });
    expect(t.mailer.to('ada@example.test').at(-1)?.subject).toBe('Your Eight Mile PDF account has been deleted');
    expect((await ada.as('getAccount')).status).toBe(401);
    expect((await call(t, 'signIn', { body: { email: 'ada@example.test', password: PASSWORD } })).status).toBe(401);
    expect(await bob.as('getAccount')).toMatchObject({ status: 200 });
    // The address is free again.
    await signUp(t, 'ada@example.test');
  });

  it('are deleted with their password and no other, and a session cannot be used to guess it', async () => {
    const ada = await signUp(t, 'ada@example.test');
    for (let n = 1; n <= 10; n += 1) expect(await ada.as('deleteAccount', { body: { password: `guess ${n}` } })).toMatchObject({ status: 401, body: { error: 'bad_credentials' }, cookie: undefined });
    expect(await ada.as('deleteAccount', { body: { password: PASSWORD } })).toMatchObject({ status: 429, body: { error: 'rate_limited' } });
    // Whoever holds that session has not kept its owner from signing in.
    expect((await call(t, 'signIn', { body: { email: 'ada@example.test', password: PASSWORD } })).status).toBe(200);
    t.clock.advance(15 * 60_000);
    expect((await ada.as('deleteAccount', { body: { password: PASSWORD } })).status).toBe(200);
  });

  it('are deleted once by two tabs that ask at once', async () => {
    const ada = await signUp(t, 'ada@example.test');
    const answers = await Promise.all([1, 2].map(() => ada.as('deleteAccount', { body: { password: PASSWORD } })));
    expect(answers.map(({ status }) => status).sort()).toEqual([200, 401]);
  });
});
