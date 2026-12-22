////////////////////////////////////////////////////////////////////////////////??PACKAGES
import { bigint, index, integer, pgTable, text, uuid } from 'drizzle-orm/pg-core';
//////////////////////////////////////////////////////////////////////////////////////??DB
import { at, userId } from './_shared';
import { users } from './identity';
////////////////////////////////////////////////////////////////////////////////////////??

/**
 * That a document was downloaded: its file's name, its pages and its size. That is all the server is ever told of one,
 * and a column added here is a promise broken on the home page. Deleting an account deletes its rows first
 * (`AccountEraser`), so the reference has no cascade: a deletion that forgot them would be refused.
 */
export const downloads = pgTable(
  'downloads',
  {
    id: uuid('id').primaryKey(),
    userId: userId().references(() => users.id),
    filename: text('filename').notNull(),
    pageCount: integer('page_count').notNull(),
    byteSize: bigint('byte_size', { mode: 'number' }).notNull(),
    createdAt: at('created_at').notNull(),
  },
  table => [index('ix_downloads_user_created_at').on(table.userId, table.createdAt)],
);
