////////////////////////////////////////////////////////////////////////////////??PACKAGES
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';
////////////////////////////////////////////////////////////////////////////////////?TYPES
import type * as schema from './schema';
////////////////////////////////////////////////////////////////////////////////////////??

export type Schema = typeof schema;

/** The pooled handle. Use it when no transaction is in flight. */
export type Database = NodePgDatabase<Schema>;

/** The handle inside `UnitOfWork.withTransaction`; structurally a `Database`. */
export type Transaction = Parameters<Parameters<Database['transaction']>[0]>[0];

/** What repositories accept: either handle. */
export type Executor = Database | Transaction;
