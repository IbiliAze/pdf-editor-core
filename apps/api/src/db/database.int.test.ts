////////////////////////////////////////////////////////////////////////////////??PACKAGES
import { sql } from 'drizzle-orm';
import { drizzle } from 'drizzle-orm/node-postgres';
import type { Pool } from 'pg';
//////////////////////////////////////////////////////////////////////////////////////??DB
import { PoolCloser, createPool } from './database.module';
import { DrizzleUnitOfWork, asExecutor } from './unit-of-work';
import * as schema from './schema';
//////////////////////////////////////////////////////////////////////////////////?SUPPORT
import { ensureMigrated, hasTestDatabase, requireTestDatabaseUrl } from '../../test/support/database';
////////////////////////////////////////////////////////////////////////////////////?PORTS
import { InProcessWorkStillGoing } from '../shared/ports';
////////////////////////////////////////////////////////////////////////////////////////??

describe.skipIf(!hasTestDatabase)('the pool', () => {
  const warnings: string[] = [];
  let pool: Pool;

  beforeAll(async () => {
    await ensureMigrated();
    pool = createPool(requireTestDatabaseUrl(), { warn: line => warnings.push(String(line)) });
  });
  afterAll(() => pool.end());

  it('gives every connection its limits', async () => {
    const { rows } = await pool.query("select current_setting('statement_timeout') as statement, current_setting('lock_timeout') as lock");
    expect(rows[0]).toEqual({ statement: '8s', lock: '4s' });
  });

  it('logs a lost connection once, and carries on', async () => {
    const client = await pool.connect();
    client.emit('error', new Error('terminating connection due to administrator command'));
    client.emit('error', new Error('again'));
    client.release(true);
    pool.emit('error', new Error('no client'));
    expect(warnings).toEqual([
      'Postgres connection lost, carrying on: terminating connection due to administrator command',
      'Postgres connection lost, carrying on: no client',
    ]);
    expect((await pool.query('select 1 as v')).rows[0].v).toBe(1);
  });

  it('undoes a transaction whose work throws', async () => {
    const db = drizzle(pool, { schema });
    await pool.query('create table if not exists scratch_uow (v integer)');
    try {
      const uow = new DrizzleUnitOfWork(db);
      await expect(
        uow.withTransaction(async tx => {
          await asExecutor(db, tx).execute(sql`insert into scratch_uow values (1)`);
          throw new Error('stop');
        }),
      ).rejects.toThrow('stop');
      expect((await asExecutor(db).execute(sql`select * from scratch_uow`)).rowCount).toBe(0);
    } finally {
      await pool.query('drop table scratch_uow');
    }
  });

  it('runs a serializable transaction again when it loses to another, and gives up on any other failure', async () => {
    const db = drizzle(pool, { schema });
    const uow = new DrizzleUnitOfWork(db);
    await pool.query('create table if not exists scratch_seats (v integer)');
    try {
      // Four at once for two seats. Counted and taken in one transaction, no more than two can have one.
      const take = (v: number): Promise<boolean> =>
        uow.withSerializable(async tx => {
          const { rows } = await asExecutor(db, tx).execute<{ n: number }>(sql`select count(*)::int as n from scratch_seats`);
          if ((rows[0]?.n ?? 0) >= 2) return false;
          await asExecutor(db, tx).execute(sql`insert into scratch_seats values (${v})`);
          return true;
        });
      expect((await Promise.all([1, 2, 3, 4].map(take))).filter(Boolean)).toHaveLength(2);
      const fails = vi.fn(async () => Promise.reject(new Error('stop')));
      await expect(uow.withSerializable(fails)).rejects.toThrow('stop');
      expect(fails).toHaveBeenCalledTimes(1);
    } finally {
      await pool.query('drop table scratch_seats');
    }
  });

  it('deletes a row that another transaction pointed at after this one had begun', async () => {
    const db = drizzle(pool, { schema });
    const unit = new DrizzleUnitOfWork(db);
    await pool.query('drop table if exists uow_child, uow_parent');
    await pool.query('create table uow_parent (id int primary key)');
    await pool.query('create table uow_child (parent int references uow_parent (id))');
    await pool.query('insert into uow_parent values (1)');
    try {
      let tries = 0;
      await unit.withSerializable(async tx => {
        tries += 1;
        const executor = asExecutor(db, tx);
        // Takes the snapshot, which the child below is then too late for.
        await executor.execute(sql`select 1 from uow_parent`);
        if (tries === 1) await pool.query('insert into uow_child values (1)');
        await executor.execute(sql`delete from uow_child`);
        await executor.execute(sql`delete from uow_parent`);
      });
      expect(tries).toBe(2);
      expect((await pool.query('select 1 from uow_parent')).rowCount).toBe(0);
    } finally {
      await pool.query('drop table uow_child, uow_parent');
    }
  });

  it('closes on shutdown only once the work still going has settled', async () => {
    const own = createPool(requireTestDatabaseUrl());
    const going = new InProcessWorkStillGoing();
    let answered = false;
    going.track(
      (async () => {
        await new Promise(resolve => setTimeout(resolve, 20));
        await own.query('select 1');
        answered = true;
      })(),
    );
    await new PoolCloser(own, going).onApplicationShutdown();
    expect(answered).toBe(true);
    expect(own.ended).toBe(true);
    // A second close finds the pool ended, and says nothing.
    await expect(new PoolCloser(own, going).onApplicationShutdown()).resolves.toBeUndefined();
  });
});
