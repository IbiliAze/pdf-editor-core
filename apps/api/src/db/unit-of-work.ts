////////////////////////////////////////////////////////////////////////////////??PACKAGES
import { Inject, Injectable } from '@nestjs/common';
//////////////////////////////////////////////////////////////////////////////////??ERRORS
import { unwrapPgError } from '../shared/errors';
//////////////////////////////////////////////////////////////////////////////////??TOKENS
import { DB } from '../shared/tokens';
////////////////////////////////////////////////////////////////////////////////////?TYPES
import type { Database, Executor, Transaction } from './types';
////////////////////////////////////////////////////////////////////////////////////?PORTS
import type { Tx, UnitOfWork } from '../shared/ports';
////////////////////////////////////////////////////////////////////////////////////////??

/** The one place the opaque `Tx` is tied back to a Drizzle transaction. Every repository method opens with it. */
export const asExecutor = (db: Database, tx?: Tx): Executor => (tx ? (tx as unknown as Transaction) : db);

/** Each loser of a race runs again, and a burst settles in a few rounds. */
const SERIALIZABLE_TRIES = 8;

/**
 * What another transaction can cause and a second run can put right: a serialization failure, a deadlock, and a foreign
 * key that failed on a row committed after this transaction's snapshot. The last is how deleting an account meets a
 * download recorded a moment before: the delete cannot see the new row, and Postgres still can.
 */
const RETRIED: ReadonlySet<string> = new Set(['40001', '40P01', '23503']);

@Injectable()
export class DrizzleUnitOfWork implements UnitOfWork {
  constructor(@Inject(DB) private readonly db: Database) {}

  withTransaction<T>(fn: (tx: Tx) => Promise<T>): Promise<T> {
    return this.db.transaction(tx => fn(tx as unknown as Tx));
  }

  async withSerializable<T>(fn: (tx: Tx) => Promise<T>): Promise<T> {
    for (let attempt = 1; ; attempt++) {
      try {
        return await this.db.transaction(tx => fn(tx as unknown as Tx), { isolationLevel: 'serializable' });
      } catch (error) {
        if (attempt >= SERIALIZABLE_TRIES || !RETRIED.has(unwrapPgError(error)?.code ?? '')) throw error;
      }
    }
  }
}
