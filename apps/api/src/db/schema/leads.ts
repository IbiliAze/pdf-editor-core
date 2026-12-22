////////////////////////////////////////////////////////////////////////////////??PACKAGES
import { pgTable, text, uuid } from 'drizzle-orm/pg-core';
//////////////////////////////////////////////////////////////////////////////////////??DB
import { at } from './_shared';
import { users } from './identity';
////////////////////////////////////////////////////////////////////////////////////////??

/** What an account said about news from Eight Mile, and where it came from. One row for each account, made as it signs up. */
export const leadProfiles = pgTable('lead_profiles', {
  userId: uuid('user_id')
    .primaryKey()
    .references(() => users.id),
  /** When they said yes. Null when they did not, or took it back. */
  optedInAt: at('opted_in_at'),
  /** The campaign in the address they arrived on. Never anything about a document. */
  signupSource: text('signup_source'),
});
