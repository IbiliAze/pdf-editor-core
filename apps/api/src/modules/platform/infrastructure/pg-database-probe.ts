////////////////////////////////////////////////////////////////////////////////??PACKAGES
import { Inject, Injectable } from '@nestjs/common';
import type { Pool } from 'pg';
//////////////////////////////////////////////////////////////////////////////////??TOKENS
import { PG_POOL } from '../../../shared/tokens';
////////////////////////////////////////////////////////////////////////////////////?PORTS
import type { DatabaseProbe } from '../application/ports/database-probe.port';
////////////////////////////////////////////////////////////////////////////////////////??

/** Long enough for a busy database, short enough to answer inside a health check's own timeout. */
export const PROBE_TIMEOUT_MS = 2_000;

@Injectable()
export class PgDatabaseProbe implements DatabaseProbe {
  constructor(@Inject(PG_POOL) private readonly pool: Pool) {}

  async isReachable(): Promise<boolean> {
    let timer: NodeJS.Timeout | undefined;
    const timeout = new Promise<false>(resolve => {
      timer = setTimeout(() => resolve(false), PROBE_TIMEOUT_MS);
    });
    const query = this.pool.query('select 1').then(
      () => true,
      () => false,
    );
    try {
      return await Promise.race([query, timeout]);
    } finally {
      clearTimeout(timer);
    }
  }
}
