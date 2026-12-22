////////////////////////////////////////////////////////////////////////////////////?TYPES
import type { UserScope } from '../users';
////////////////////////////////////////////////////////////////////////////////////?PORTS
import type { Tx } from './unit-of-work';
////////////////////////////////////////////////////////////////////////////////////////??

/**
 * How a deleted account's rows go, one context at a time. Each context that owns an account's tables provides one, and it
 * deletes that account's rows from its own tables and no other's. They run in the deletion's transaction, before the
 * account's row goes, and after that row is locked: a download recorded meanwhile cannot add a row between an eraser and
 * the end. It waits, and is refused once the account has gone.
 */
export interface AccountEraser {
  /** Deletes every row of the account from this context's tables. */
  erase(scope: UserScope, tx: Tx): Promise<void>;
}
