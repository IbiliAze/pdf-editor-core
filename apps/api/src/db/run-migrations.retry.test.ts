////////////////////////////////////////////////////////////////////////////////??PACKAGES
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { migrate } from 'drizzle-orm/node-postgres/migrator';
import { Pool } from 'pg';
//////////////////////////////////////////////////////////////////////////////////////??DB
import { MIGRATION_LOCK_KEY, runMigrations } from './run-migrations';
////////////////////////////////////////////////////////////////////////////////////////??

/**
 * The driver stands in here, so a run can meet the failures a real database gives only now and then: every address of
 * a host refusing at once, a connection dropped mid-run, an error with a code that is not a string.
 */
vi.mock('pg', () => ({ Pool: vi.fn() }));
vi.mock('drizzle-orm/node-postgres', () => ({ drizzle: vi.fn(() => ({})) }));
vi.mock('drizzle-orm/node-postgres/migrator', () => ({ migrate: vi.fn() }));

const LOCK = 'select pg_advisory_lock($1)';
const UNLOCK = 'select pg_advisory_unlock($1)';

const refused = (): Error => Object.assign(new Error('connect ECONNREFUSED 127.0.0.1:5432'), { code: 'ECONNREFUSED' });

/** A pool whose `connect` gives each outcome in turn: an error to throw, or a client that works. */
const poolGiving = (...outcomes: Array<unknown>) => {
  const queries: Array<[string, unknown[]]> = [];
  const ended = vi.fn(async () => undefined);
  const released = vi.fn();
  vi.mocked(Pool).mockImplementation(
    () =>
      ({
        on: vi.fn(),
        end: ended,
        connect: vi.fn(async () => {
          const next = outcomes.shift();
          if (next !== 'ok') throw next;
          return {
            on: vi.fn(),
            release: released,
            query: vi.fn(async (text: string, values: unknown[]) => {
              queries.push([text, values]);
              return { rows: [] };
            }),
          };
        }),
      }) as unknown as Pool,
  );
  return { queries, ended, released };
};

describe('runMigrations, against a database that fails now and then', () => {
  let folder: string;
  const fast = { forMs: 5_000, firstDelayMs: 1, maxDelayMs: 2 };

  beforeEach(() => {
    folder = mkdtempSync(join(tmpdir(), 'pdf-editor-migrations-'));
    writeFileSync(join(folder, '0000_init.sql'), 'select 1;');
    vi.mocked(migrate).mockResolvedValue(undefined);
  });

  afterEach(() => {
    rmSync(folder, { recursive: true, force: true });
  });

  it('tries again when every address of the host refused, then migrates under the lock and lets it go', async () => {
    const everyAddress = Object.assign(new AggregateError([refused(), refused()], ''), { code: undefined });
    const { queries, ended, released } = poolGiving(everyAddress, 'ok');
    const log = vi.fn();

    await runMigrations('postgres://db/test', folder, { ...fast, log });

    expect(log).toHaveBeenCalledTimes(1);
    expect(log.mock.calls[0]?.[0]).toBe('Migrations: try 1 failed: connect ECONNREFUSED 127.0.0.1:5432 (ECONNREFUSED); connect ECONNREFUSED 127.0.0.1:5432 (ECONNREFUSED). Trying again in 1 ms.');
    expect(migrate).toHaveBeenCalledWith(expect.anything(), { migrationsFolder: folder });
    expect(queries.map(([text]) => text)).toEqual([LOCK, UNLOCK]);
    expect(queries[0]?.[1]).toEqual([MIGRATION_LOCK_KEY.toString()]);
    expect(released).toHaveBeenCalledTimes(1);
    expect(ended).toHaveBeenCalledTimes(2);
  });

  it('does not try again when only some of the addresses failed in a way that passes', async () => {
    const mixed = new AggregateError([refused(), new Error('password authentication failed')], 'all failed');
    poolGiving(mixed);
    const log = vi.fn();

    await expect(runMigrations('postgres://db/test', folder, { ...fast, log })).rejects.toBe(mixed);
    expect(log).not.toHaveBeenCalled();
  });

  it('does not try again on an empty AggregateError', async () => {
    const empty = new AggregateError([], 'nothing');
    poolGiving(empty);

    await expect(runMigrations('postgres://db/test', folder, { ...fast, log: vi.fn() })).rejects.toBe(empty);
  });

  it('tries again on a dropped connection known only by its words, and logs them with no code', async () => {
    const dropped = Object.assign(new Error('Connection terminated unexpectedly'), { code: 57 });
    poolGiving(dropped, 'ok');
    const log = vi.fn();

    await runMigrations('postgres://db/test', folder, { ...fast, log });

    expect(log.mock.calls[0]?.[0]).toBe('Migrations: try 1 failed: Connection terminated unexpectedly. Trying again in 1 ms.');
  });

  it("logs the driver's own words and code from under drizzle's wrapper, and unlocks after a failed migration", async () => {
    const standby = Object.assign(new Error('cannot execute CREATE TABLE in a read-only transaction'), { code: '25006' });
    vi.mocked(migrate).mockRejectedValueOnce(new Error('Failed query: create table', { cause: standby }));
    const { queries } = poolGiving('ok', 'ok');
    const log = vi.fn();

    await runMigrations('postgres://db/test', folder, { ...fast, log });

    expect(log.mock.calls[0]?.[0]).toBe('Migrations: try 1 failed: cannot execute CREATE TABLE in a read-only transaction (25006). Trying again in 1 ms.');
    expect(queries.map(([text]) => text)).toEqual([LOCK, UNLOCK, LOCK, UNLOCK]);
  });

  it('fails at once on something thrown that is not an error', async () => {
    poolGiving('not an error');
    const log = vi.fn();

    await expect(runMigrations('postgres://db/test', folder, { ...fast, log })).rejects.toBe('not an error');
    expect(log).not.toHaveBeenCalled();
  });
});
