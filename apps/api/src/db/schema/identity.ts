////////////////////////////////////////////////////////////////////////////////??PACKAGES
import { sql } from 'drizzle-orm';
import { check, index, integer, pgTable, text, unique, uuid } from 'drizzle-orm/pg-core';
import { EMAIL_TOKEN_KINDS } from '@pdf-editor/contracts';
//////////////////////////////////////////////////////////////////////////////////////??DB
import { at, oneOf, userId } from './_shared';
////////////////////////////////////////////////////////////////////////////////////////??

/** Everyone with an account. */
export const users = pgTable(
  'users',
  {
    id: uuid('id').primaryKey(),
    /** Trimmed and lower-cased before it gets here, which the database holds it to. */
    email: text('email').notNull(),
    passwordHash: text('password_hash').notNull(),
    /** When a link we emailed was opened, which is what shows that the address is theirs. Null until then. */
    verifiedAt: at('verified_at'),
    createdAt: at('created_at').notNull(),
  },
  table => [unique('uq_users_email').on(table.email), check('ck_users_email', sql`${table.email} = lower(${table.email})`)],
);

/**
 * A signed-in browser. Its cookie carries a random token, and only the token's SHA-256 is kept. Nothing is kept of the
 * browser or of where it is. Signing out deletes the row.
 */
export const sessions = pgTable(
  'sessions',
  {
    id: uuid('id').primaryKey(),
    userId: userId().references(() => users.id, { onDelete: 'cascade' }),
    tokenHash: text('token_hash').notNull(),
    createdAt: at('created_at').notNull(),
    expiresAt: at('expires_at').notNull(),
  },
  table => [unique('uq_sessions_hash').on(table.tokenHash), index('ix_sessions_user').on(table.userId), index('ix_sessions_expires_at').on(table.expiresAt)],
);

/** The links in emails: to confirm an address, or to choose a new password. A link that was used, or replaced, has no row. */
export const emailTokens = pgTable(
  'email_tokens',
  {
    id: uuid('id').primaryKey(),
    userId: userId().references(() => users.id, { onDelete: 'cascade' }),
    kind: text('kind', { enum: EMAIL_TOKEN_KINDS }).notNull(),
    tokenHash: text('token_hash').notNull(),
    createdAt: at('created_at').notNull(),
    expiresAt: at('expires_at').notNull(),
  },
  table => [
    check('ck_email_tokens_kind', oneOf(table.kind, EMAIL_TOKEN_KINDS)),
    unique('uq_email_tokens_hash').on(table.tokenHash),
    // One link of each kind works at a time: the newest.
    unique('uq_email_tokens_user_kind').on(table.userId, table.kind),
    index('ix_email_tokens_expires_at').on(table.expiresAt),
  ],
);

/**
 * What is counted to be limited, under one key for each thing counted: a route by a visitor's address
 * (`route:<name>:<address>`), wrong passwords for an email by its SHA-256 (`login:<digest>`), a signed-in account's
 * wrong passwords (`password:<id>`), and an email sent to an account (`email:<which>:<id>`). No key holds an email
 * address, a password or a token.
 */
export const attemptCounters = pgTable('attempt_counters', {
  key: text('key').primaryKey(),
  count: integer('count').notNull(),
  windowStartedAt: at('window_started_at').notNull(),
});
