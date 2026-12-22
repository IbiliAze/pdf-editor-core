////////////////////////////////////////////////////////////////////////////////??PACKAGES
import { existsSync, readdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';
import { drizzle } from 'drizzle-orm/node-postgres';
import { migrate } from 'drizzle-orm/node-postgres/migrator';
import { Pool } from 'pg';
////////////////////////////////////////////////////////////////////////////////////////??

/** Where drizzle-kit writes, resolved from this file so the working directory does not matter. */
export const MIGRATIONS_FOLDER = resolve(__dirname, 'migrations');

/**
 * The session advisory lock every migration run takes first: "pdf-edit" in ASCII, so it reads as ours in `pg_locks`.
 */
export const MIGRATION_LOCK_KEY = 0x7064662d65646974n;

/** How long a run keeps trying while the database is briefly unusable (a restart, a failover), and where it says so. */
export interface MigrationRetry {
  /** How long after the run started it may still try again. */
  forMs: number;
  /** The wait before the second try. Each wait after it doubles, up to `maxDelayMs`. */
  firstDelayMs: number;
  maxDelayMs: number;
  log: (message: string) => void;
}

export const MIGRATION_RETRY: MigrationRetry = {
  forMs: 90_000,
  firstDelayMs: 500,
  maxDelayMs: 4_000,
  log: message => console.warn(message),
};

/**
 * Failures that pass once the database is reachable and writable again: a read-only standby (25006), a server shutting
 * down or starting up (57P01 to 57P03), a host whose name the overlay network does not know yet, a refused, reset or dropped connection (SQLSTATE class 08, the socket's codes,
 * and the words node-postgres uses for a connection it lost).
 */
const PASSING_CODES = new Set(['25006', '57P01', '57P02', '57P03', 'ECONNREFUSED', 'ECONNRESET', 'EPIPE', 'ETIMEDOUT', 'EAI_AGAIN', 'ENOTFOUND', 'EHOSTUNREACH', 'ENETUNREACH']);
const PASSING_MESSAGE = /Connection terminated|not queryable|timeout exceeded when trying to connect/;

/** The error and each `cause` under it: drizzle wraps the driver's error in its own. */
const chain = (error: unknown): Error[] => {
  const errors: Error[] = [];
  let current = error;
  while (current instanceof Error && errors.length < 5) {
    errors.push(current);
    current = current.cause;
  }
  return errors;
};

const codeOf = (error: Error): string | undefined => {
  const code = (error as { code?: unknown }).code;
  return typeof code === 'string' ? code : undefined;
};

/** An `AggregateError` (every address of a host refused) passes when all of its parts do. */
const passes = (error: unknown): boolean =>
  chain(error).some(e => {
    if (e instanceof AggregateError && e.errors.length > 0 && e.errors.every(passes)) return true;
    const code = codeOf(e);
    return (code !== undefined && (PASSING_CODES.has(code) || code.startsWith('08'))) || PASSING_MESSAGE.test(e.message);
  });

/** Why a run failed, for the log: the driver's own words and code, from under drizzle's `Failed query`. Never a value. */
export const reasonOf = (error: unknown): string => {
  const root = chain(error).at(-1);
  if (!root) return String(error);
  // Every address of a host refused: the error itself is empty, and its parts say it.
  if (root instanceof AggregateError && !root.message && root.errors.length) return root.errors.map(reasonOf).join('; ');
  const code = codeOf(root);
  return code ? `${root.message} (${code})` : root.message || root.name;
};

const hasMigrations = (folder: string): boolean => existsSync(folder) && readdirSync(folder).some(file => file.endsWith('.sql'));

/**
 * One try: a connection of its own, the lock, drizzle's migrator, then the lock and the connection given back.
 */
const migrateOnce = async (databaseUrl: string, folder: string): Promise<void> => {
  const pool = new Pool({ connectionString: databaseUrl, max: 1, connectionTimeoutMillis: 5_000 });
  // A connection the server ends is an `error` event; unheard, it ends the process. Heard, the statement in flight
  // fails instead, and runMigrations decides whether to try again.
  pool.on('error', () => undefined);
  try {
    const client = await pool.connect();
    client.on('error', () => undefined);
    try {
      await client.query('select pg_advisory_lock($1)', [MIGRATION_LOCK_KEY.toString()]);
      try {
        await migrate(drizzle(client), { migrationsFolder: folder });
      } finally {
        await client.query('select pg_advisory_unlock($1)', [MIGRATION_LOCK_KEY.toString()]);
      }
    } finally {
      client.release();
    }
  } finally {
    await pool.end();
  }
};

/**
 * Applies every pending migration. Used by `pnpm db:migrate`, by CI before the tests, by the integration and e2e suites
 * (which migrate a scratch database from zero on first use), and by the container on every start.
 *
 * The run holds a session advisory lock, because drizzle's migrator reads what is applied and then applies the rest
 * without a lock of its own: two unlocked runs would both try the same migration. The lock is the session's, so a
 * container that dies mid-run releases it with its connection.
 *
 * A try that fails because the database is briefly unusable is tried again from a new connection for up to
 * `retry.forMs`, each failure logged. Any other failure, or one that outlasts `forMs`, fails the run.
 */
export const runMigrations = async (databaseUrl: string, folder = MIGRATIONS_FOLDER, retry: Partial<MigrationRetry> = {}): Promise<void> => {
  if (!hasMigrations(folder)) return;

  const { forMs, firstDelayMs, maxDelayMs, log } = { ...MIGRATION_RETRY, ...retry };
  const started = Date.now();
  for (let attempt = 1; ; attempt++) {
    try {
      await migrateOnce(databaseUrl, folder);
      return;
    } catch (error) {
      const wait = Math.min(firstDelayMs * 2 ** (attempt - 1), maxDelayMs);
      if (!passes(error) || Date.now() - started + wait > forMs) throw error;
      log(`Migrations: try ${attempt} failed: ${reasonOf(error)}. Trying again in ${wait} ms.`);
      await sleep(wait);
    }
  }
};
