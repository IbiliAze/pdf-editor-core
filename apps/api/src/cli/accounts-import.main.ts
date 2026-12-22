////////////////////////////////////////////////////////////////////////////////??PACKAGES
import { drizzle } from 'drizzle-orm/node-postgres';
//////////////////////////////////////////////////////////////////////////////////??CONFIG
import { buildAppConfig } from '../config/app-config';
//////////////////////////////////////////////////////////////////////////////////////??DB
import { createPool } from '../db/database.module';
import { importLegacyAccounts } from '../db/legacy/import-accounts';
import { withLegacyDatabase } from '../db/legacy/legacy-database';
import * as schema from '../db/schema';
////////////////////////////////////////////////////////////////////////////////////?INFRA
import { runAccountsImport } from './commands';
import { exitWith } from './run-command';
////////////////////////////////////////////////////////////////////////////////////////??

exitWith((argv, io) =>
  runAccountsImport(argv, io, async options => {
    const pool = createPool(buildAppConfig(process.env).database.url);
    try {
      return await withLegacyDatabase(process.env, legacy => importLegacyAccounts(legacy, drizzle(pool, { schema }), new Date(), options));
    } finally {
      await pool.end();
    }
  }),
);
