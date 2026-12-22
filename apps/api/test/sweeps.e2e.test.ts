////////////////////////////////////////////////////////////////////////////////??PACKAGES
import { SESSION_DAYS } from '@pdf-editor/contracts';
////////////////////////////////////////////////////////////////////////////////////?INFRA
import { CredentialsCron } from '../src/modules/identity/infrastructure/credentials.cron';
//////////////////////////////////////////////////////////////////////////////////?SUPPORT
import { PASSWORD, askForAccount, call, signUp } from './support/accounts';
import { createTestApp, type TestApp } from './support/app';
import { closeTestPool, ensureMigrated, hasTestDatabase, testPool, truncateAll } from './support/database';
////////////////////////////////////////////////////////////////////////////////?USE-CASES
import { LONGEST_WINDOW_MS } from '../src/modules/identity/application/use-cases/sweep-credentials.use-case';
////////////////////////////////////////////////////////////////////////////////////////??

const DAY = 24 * 60 * 60_000;

/** The cron over the real database. `main.ts` alone starts it, so nothing here runs but what a test ticks. */
describe.skipIf(!hasTestDatabase)('the sweep', () => {
  let t: TestApp;
  beforeAll(async () => {
    await ensureMigrated();
    await truncateAll();
    t = await createTestApp();
  });
  afterAll(async () => {
    await t?.close();
    await closeTestPool();
  });

  const rows = async (table: string): Promise<number> => (await testPool().query(`select 1 from ${table}`)).rowCount ?? 0;

  it('deletes sessions, links and counts that have ended, and leaves the rest', async () => {
    const older = await signUp(t, 'older@example.test');
    await askForAccount(t, 'never@example.test');
    t.clock.advance(DAY);
    const newer = await signUp(t, 'newer@example.test');
    await askForAccount(t, 'today@example.test');
    // Two links, of which one ended a day after it was sent; the counts of the first day decide nothing.
    await t.app.get(CredentialsCron).tick();
    expect([await rows('sessions'), await rows('email_tokens')]).toEqual([2, 1]);
    const { rows: counts } = await testPool().query<{ window_started_at: Date }>('select window_started_at from attempt_counters');
    expect(counts.length).toBeGreaterThan(0);
    expect(counts.every(({ window_started_at }) => window_started_at.getTime() === t.clock.nowMs())).toBe(true);

    t.clock.advance((SESSION_DAYS - 1) * DAY);
    await t.app.get(CredentialsCron).tick();
    expect([await rows('sessions'), await rows('email_tokens'), await rows('attempt_counters')]).toEqual([1, 0, 0]);
    expect((await older.as('getAccount')).status).toBe(401);
    expect((await newer.as('getAccount')).status).toBe(200);
    // Everybody is still there, and may sign in again.
    expect(await rows('users')).toBe(4);
    expect((await call(t, 'signIn', { body: { email: 'older@example.test', password: PASSWORD } })).status).toBe(200);
  });

  it('keeps a count for as long as the longest limit reads one', () => {
    expect(LONGEST_WINDOW_MS).toBe(60 * 60_000);
  });
});
