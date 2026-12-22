////////////////////////////////////////////////////////////////////////////////////?INFRA
import { PROBE_TIMEOUT_MS } from '../src/modules/platform/infrastructure/pg-database-probe';
import { APP_VERSION } from '../src/version';
//////////////////////////////////////////////////////////////////////////////////?SUPPORT
import { call } from './support/accounts';
import { createTestApp } from './support/app';
import { ensureMigrated, hasTestDatabase } from './support/database';
//////////////////////////////////////////////////////////////////////////////////??TOKENS
import { PG_POOL } from '../src/shared/tokens';
////////////////////////////////////////////////////////////////////////////////////////??

describe.skipIf(!hasTestDatabase)('GET /api/health', () => {
  beforeAll(ensureMigrated);

  it('answers what the container and a release need to know', async () => {
    const t = await createTestApp();
    try {
      expect(await call(t, 'health')).toMatchObject({ status: 200, body: { ok: true, database: 'ok', version: APP_VERSION, uptimeSeconds: expect.any(Number) } });
    } finally {
      await t.close();
    }
  });

  it.each([
    ['refuses', () => Promise.reject(new Error('ECONNREFUSED')), 0],
    ['never answers', () => new Promise(() => undefined), PROBE_TIMEOUT_MS],
  ])('answers 503 in time when the database %s', async (_label, query, waits) => {
    const t = await createTestApp();
    const pool = t.app.get<{ query: unknown }>(PG_POOL);
    const real = pool.query;
    try {
      pool.query = query;
      const started = performance.now();
      expect(await call(t, 'health')).toMatchObject({ status: 503, body: { ok: false, database: 'down' } });
      expect(performance.now() - started).toBeLessThan(waits + 1_000);
    } finally {
      pool.query = real;
      await t.close();
    }
  });
});
