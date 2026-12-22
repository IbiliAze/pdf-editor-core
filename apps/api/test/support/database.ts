////////////////////////////////////////////////////////////////////////////////??PACKAGES
import { Pool } from 'pg';
//////////////////////////////////////////////////////////////////////////////////////??DB
import { runMigrations } from '../../src/db/run-migrations';
////////////////////////////////////////////////////////////////////////////////////////??

export const TEST_DATABASE_URL = process.env.TEST_DATABASE_URL;

/** Integration and e2e suites skip themselves without a database. A skipped suite is not a pass. */
export const hasTestDatabase = Boolean(TEST_DATABASE_URL);

/** The database of the run, which this process takes one of its own beside. */
const baseUrl = (): URL => {
  if (!TEST_DATABASE_URL) throw new Error('TEST_DATABASE_URL is not set');
  // The suites empty every table of whatever this names.
  const url = new URL(TEST_DATABASE_URL);
  const name = url.pathname.slice(1);
  if (!/_test(_\w+)?$/.test(name)) throw new Error(`TEST_DATABASE_URL names "${name}". The tests empty the database they are given, so they take only one whose name ends in _test, or in _test_ and a word.`);
  return url;
};

/** One database for each process vitest runs at once, so that no file empties the tables of another. */
export const requireTestDatabaseUrl = (): string => {
  const url = baseUrl();
  url.pathname += `_${process.env.VITEST_POOL_ID ?? 1}`;
  return url.toString();
};

const migrateOwn = async (): Promise<void> => {
  const own = requireTestDatabaseUrl();
  const admin = new Pool({ connectionString: baseUrl().toString(), max: 1 });
  try {
    // The name is TEST_DATABASE_URL's own and a number, and the run before may have left it.
    const name = new URL(own).pathname.slice(1);
    if (!(await admin.query('select 1 from pg_database where datname = $1', [name])).rowCount) await admin.query(`create database "${name}"`);
  } finally {
    await admin.end();
  }
  await runMigrations(own);
};

let migrated: Promise<void> | undefined;

/** Makes this process's database if it is not there, and brings it up to date. */
export const ensureMigrated = (): Promise<void> => {
  migrated ??= migrateOwn();
  return migrated;
};

let pool: Pool | undefined;

export const testPool = (): Pool => {
  pool ??= new Pool({ connectionString: requireTestDatabaseUrl(), max: 4 });
  return pool;
};

export const closeTestPool = async (): Promise<void> => {
  await pool?.end();
  pool = undefined;
};

/** Empties every table between tests, in one statement. */
export const truncateAll = async (): Promise<void> => {
  const { rows } = await testPool().query<{ tablename: string }>(`select tablename from pg_tables where schemaname = 'public'`);
  if (!rows.length) return;
  await testPool().query(`truncate table ${rows.map(row => `"public"."${row.tablename}"`).join(', ')} restart identity cascade`);
};
