////////////////////////////////////////////////////////////////////////////////??PACKAGES
import { sql, type SQL } from 'drizzle-orm';
import { timestamp, uuid, type AnyPgColumn } from 'drizzle-orm/pg-core';
////////////////////////////////////////////////////////////////////////////////////////??

/** A time the app writes from its clock: never a database default, because the app compares it with its own clock. */
export const at = (name: string) => timestamp(name, { withTimezone: true, mode: 'date' });

/** `column in ('a', 'b')` for a CHECK constraint. The values are the vocabulary's constants, never input. */
export const oneOf = (column: AnyPgColumn, values: readonly string[]): SQL => sql`${column} in (${sql.raw(values.map(value => `'${value}'`).join(', '))})`;

/** The account a row belongs to. It has no default: the app writes it on every insert. */
export const userId = () => uuid('user_id').notNull();
