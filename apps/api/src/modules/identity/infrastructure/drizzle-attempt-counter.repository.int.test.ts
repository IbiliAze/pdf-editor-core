////////////////////////////////////////////////////////////////////////////////??PACKAGES
import { drizzle } from 'drizzle-orm/node-postgres';
//////////////////////////////////////////////////////////////////////////////////////??DB
import * as schema from '../../../db/schema';
////////////////////////////////////////////////////////////////////////////////////?INFRA
import { DrizzleAttemptCounterRepository } from './drizzle-attempt-counter.repository';
//////////////////////////////////////////////////////////////////////////////////?SUPPORT
import { closeTestPool, ensureMigrated, hasTestDatabase, testPool, truncateAll } from '../../../../test/support/database';
////////////////////////////////////////////////////////////////////////////////////////??

const NOW = new Date('2026-12-13T12:00:00.000Z');
const MINUTE = 60_000;
const later = (ms: number): Date => new Date(NOW.getTime() + ms);

describe.skipIf(!hasTestDatabase)('DrizzleAttemptCounterRepository', () => {
  const repository = new DrizzleAttemptCounterRepository(drizzle(testPool(), { schema }));
  const keys = async (): Promise<string[]> => (await testPool().query<{ key: string }>('select key from attempt_counters order by key')).rows.map(row => row.key);

  beforeAll(ensureMigrated);
  beforeEach(truncateAll);
  afterAll(closeTestPool);

  it('counts every one of many that come at once', async () => {
    const counted = await Promise.all(Array.from({ length: 20 }, () => repository.bump('login:a', NOW, 15 * MINUTE)));
    expect(counted.map(({ count }) => count).sort((a, b) => a - b)).toEqual(Array.from({ length: 20 }, (_, n) => n + 1));
  });

  it('keeps one window from its first count to its end, and then starts another at one', async () => {
    expect(await repository.bump('login:a', NOW, 15 * MINUTE)).toEqual({ count: 1, endsAt: later(15 * MINUTE) });
    expect(await repository.bump('login:a', later(15 * MINUTE - 1), 15 * MINUTE)).toEqual({ count: 2, endsAt: later(15 * MINUTE) });
    expect(await repository.bump('login:a', later(15 * MINUTE), 15 * MINUTE)).toEqual({ count: 1, endsAt: later(30 * MINUTE) });
  });

  it('takes one back, and never below nothing', async () => {
    await repository.takeBack('login:a');
    for (let n = 1; n <= 2; n += 1) await repository.bump('login:a', NOW, MINUTE);
    for (let n = 1; n <= 3; n += 1) await repository.takeBack('login:a');
    expect((await repository.bump('login:a', NOW, MINUTE)).count).toBe(1);
  });

  it('forgets one key and no other', async () => {
    for (const key of ['login:a', 'login:b']) await repository.bump(key, NOW, MINUTE);
    await repository.clear('login:a');
    expect(await keys()).toEqual(['login:b']);
  });

  it('deletes what began before a time, says how many, and leaves the rest', async () => {
    await repository.bump('route:signIn:198.51.100.1', NOW, MINUTE);
    await repository.bump('route:signIn:198.51.100.2', later(MINUTE), MINUTE);
    expect(await repository.deleteStartedBefore(later(MINUTE))).toBe(1);
    expect(await repository.deleteStartedBefore(later(MINUTE))).toBe(0);
    expect(await keys()).toEqual(['route:signIn:198.51.100.2']);
  });
});
