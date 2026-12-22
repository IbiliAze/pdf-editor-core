////////////////////////////////////////////////////////////////////////////////??PACKAGES
import { Global, Inject, Injectable, Logger, Module, type OnApplicationShutdown } from '@nestjs/common';
import { drizzle } from 'drizzle-orm/node-postgres';
import { Pool, type PoolClient } from 'pg';
//////////////////////////////////////////////////////////////////////////////////////??DB
import * as schema from './schema';
import { DrizzleUnitOfWork } from './unit-of-work';
//////////////////////////////////////////////////////////////////////////////////??TOKENS
import { APP_CONFIG, DB, PG_POOL, UNIT_OF_WORK, WORK_STILL_GOING } from '../shared/tokens';
////////////////////////////////////////////////////////////////////////////////////?TYPES
import type { AppConfig } from '../config/app-config';
import type { Database } from './types';
////////////////////////////////////////////////////////////////////////////////////?PORTS
import type { WorkStillGoing } from '../shared/ports';
////////////////////////////////////////////////////////////////////////////////////////??

/**
 * Every connection's limits, in milliseconds. A stuck transaction fails in a few seconds instead of holding
 * a connection and its locks while requests queue up behind it.
 */
export const POOL_LIMITS = {
  statement_timeout: 8_000,
  lock_timeout: 4_000,
  idle_in_transaction_session_timeout: 15_000,
  connectionTimeoutMillis: 5_000,
} as const;

/**
 * The pool behind `PG_POOL` and `DB`. Postgres ends connections on a restart or a dropped link, and node-postgres
 * reports each as an `error` event: the pool's for an idle client, the client's own for one checked out. Either one,
 * unheard, ends the process. Heard, the pool drops the client and the next query opens a new connection. A lost
 * connection is logged once, though a checked-out client raises it twice.
 */
export const createPool = (connectionString: string, logger: Pick<Logger, 'warn'> = new Logger('Database')): Pool => {
  const pool = new Pool({ connectionString, max: 10, application_name: 'pdf-editor-api', ...POOL_LIMITS });
  const told = new WeakSet<PoolClient>();
  const tell = (error: Error, client?: PoolClient): void => {
    if (client && told.has(client)) return;
    if (client) told.add(client);
    logger.warn(`Postgres connection lost, carrying on: ${error.message}`);
  };

  pool.on('connect', client => client.on('error', error => tell(error, client)));
  pool.on('error', tell);
  return pool;
};

/**
 * Closes the pool on shutdown, so tests and SIGTERM both exit cleanly, and only once the work still going has settled.
 * The wait is this hook's own, so it holds whatever order Nest stops the modules in.
 */
@Injectable()
export class PoolCloser implements OnApplicationShutdown {
  constructor(
    @Inject(PG_POOL) private readonly pool: Pool,
    @Inject(WORK_STILL_GOING) private readonly going: WorkStillGoing,
  ) {}

  async onApplicationShutdown(): Promise<void> {
    await this.going.settled();
    await this.pool.end().catch(() => undefined);
  }
}

@Global()
@Module({
  providers: [
    { provide: PG_POOL, useFactory: (config: AppConfig) => createPool(config.database.url), inject: [APP_CONFIG] },
    { provide: DB, useFactory: (pool: Pool): Database => drizzle(pool, { schema }), inject: [PG_POOL] },
    { provide: UNIT_OF_WORK, useFactory: (db: Database) => new DrizzleUnitOfWork(db), inject: [DB] },
    PoolCloser,
  ],
  exports: [PG_POOL, DB, UNIT_OF_WORK],
})
export class DatabaseModule {}
