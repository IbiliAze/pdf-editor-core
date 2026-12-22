////////////////////////////////////////////////////////////////////////////////??PACKAGES
import { randomBytes } from 'node:crypto';
import { Pool } from 'pg';
//////////////////////////////////////////////////////////////////////////////////?SUPPORT
import { requireTestDatabaseUrl } from './database';
////////////////////////////////////////////////////////////////////////////////////////??

/**
 * A pool says it has ended before its last connection has closed, and dropping the database under that connection ends it
 * with an error nobody is left to hear. So the drop waits for them, and insists only if one never goes.
 */
const dropOnceIdle = async (admin: Pool, name: string): Promise<void> => {
  for (let tries = 0; tries < 100; tries++) {
    const { rowCount } = await admin.query('select 1 from pg_stat_activity where datname = $1', [name]);
    if (!rowCount) break;
    await new Promise(resolve => setTimeout(resolve, 20));
  }
  await admin.query(`drop database ${name} with (force)`);
};

/** Runs `work` against an empty database of its own beside the test database, and drops it whatever happens. */
export const withScratchDatabase = async (work: (url: string, pool: Pool) => Promise<void>): Promise<void> => {
  const base = new URL(requireTestDatabaseUrl());
  const name = `pdf_editor_scratch_${randomBytes(6).toString('hex')}`;
  const admin = new Pool({ connectionString: base.toString(), max: 1 });
  try {
    await admin.query(`create database ${name}`);
    const url = new URL(base);
    url.pathname = `/${name}`;
    const pool = new Pool({ connectionString: url.toString(), max: 2 });
    try {
      await work(url.toString(), pool);
    } finally {
      await pool.end();
      await dropOnceIdle(admin, name);
    }
  } finally {
    await admin.end();
  }
};
