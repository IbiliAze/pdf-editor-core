////////////////////////////////////////////////////////////////////////////////??PACKAGES
import { oneLine, type EmailTokenKind } from '@pdf-editor/contracts';
import { sql } from 'drizzle-orm';
import type { PgTable } from 'drizzle-orm/pg-core';
import { v7 as uuidv7 } from 'uuid';
//////////////////////////////////////////////////////////////////////////////////////??DB
import { downloads, emailTokens, leadProfiles, sessions, users } from '../schema';
import type { LegacyDatabase } from './legacy-database';
////////////////////////////////////////////////////////////////////////////////////?TYPES
import type { Database, Transaction } from '../types';
////////////////////////////////////////////////////////////////////////////////////////??

interface LegacyUser {
  id: number;
  email: string;
  password_hash: string;
  verified_at: string | null;
  created_at: string;
  marketing_opt_in: number;
  marketing_opt_in_at: string | null;
  signup_source: string | null;
}

interface LegacySession {
  id_hash: string;
  user_id: number;
  created_at: string;
  expires_at: string;
}

interface LegacyEmailToken {
  token_hash: string;
  user_id: number;
  kind: EmailTokenKind;
  created_at: string;
  expires_at: string;
}

interface LegacyDownload {
  user_id: number;
  filename: string;
  page_count: number;
  byte_size: number;
  created_at: string;
}

export interface ImportReport {
  readonly accounts: number;
  readonly confirmed: number;
  readonly wantingNews: number;
  readonly sessions: number;
  readonly links: number;
  readonly downloads: number;
}

/** Refused before anything was written. */
export class ImportRefused extends Error {}

/** Thrown to undo a rehearsal's transaction once it has shown that everything fits. */
class Rehearsed extends Error {}

/** 0.x wrote `YYYY-MM-DD HH:MM:SS`, always in UTC. */
const utc = (text: string): Date => new Date(`${text.replace(' ', 'T')}Z`);
const mysqlTime = (at: Date): string => at.toISOString().slice(0, 19).replace('T', ' ');

/** Few enough rows that a statement stays under the number of values Postgres takes in one. */
const BATCH = 1_000;

const insertAll = async <T extends PgTable>(tx: Transaction, table: T, rows: T['$inferInsert'][]): Promise<number> => {
  for (let at = 0; at < rows.length; at += BATCH) await tx.insert(table).values(rows.slice(at, at + BATCH));
  const { rows: counted } = await tx.execute<{ n: number }>(sql`select count(*)::int as n from ${table}`);
  const { n } = counted[0]!;
  if (n !== rows.length) throw new Error(`Read ${rows.length} rows and find ${n} written. Nothing was kept.`);
  return n;
};

/**
 * Copies 0.x's accounts from its MySQL: everybody, their password's hash, what they said about news, the sessions and
 * links that still work, and their downloads (docs/adrs/0010). Sessions and links are kept as the same SHA-256 in both,
 * so whoever is signed in stays signed in, and an email already in an inbox still works.
 *
 * It runs once, into a database with no account in it, in one transaction: all of it is there or none. A second run is
 * refused, because it would bring back whoever deleted their account since. What 0.x kept of a session's browser and
 * address is left behind. A source and a file's name are what somebody sent, which 0.x kept as it came: they are tidied
 * as the API tidies them, because Postgres refuses a NUL, and with one row it would refuse the whole move.
 */
export const importLegacyAccounts = async (legacy: LegacyDatabase, db: Database, now: Date, { isRehearsal = false } = {}): Promise<ImportReport> => {
  const at = mysqlTime(now);
  // One after another, on the one connection whose transaction makes them agree with each other.
  const oldUsers = await legacy.rows<LegacyUser>('select id, email, password_hash, verified_at, created_at, marketing_opt_in, marketing_opt_in_at, signup_source from users order by id');
  const oldSessions = await legacy.rows<LegacySession>(`select id_hash, user_id, created_at, expires_at from sessions where expires_at > '${at}' order by created_at`);
  const oldTokens = await legacy.rows<LegacyEmailToken>(
    `select token_hash, user_id, kind, created_at, expires_at from email_tokens where used_at is null and expires_at > '${at}' order by created_at, token_hash`,
  );
  const oldDownloads = await legacy.rows<LegacyDownload>('select user_id, filename, page_count, byte_size, created_at from downloads order by id');

  const idOf = new Map(oldUsers.map(user => [user.id, uuidv7()]));
  // 0.x's foreign keys promise that every row's account is there.
  const owner = (row: { user_id: number }): string => idOf.get(row.user_id)!;
  // Of two links of one kind the newer is the one that works, here as there.
  const newestTokens = [...new Map(oldTokens.map(token => [`${token.user_id} ${token.kind}`, token])).values()];

  let report: ImportReport | undefined;
  try {
    await db.transaction(async tx => {
      await tx.execute(sql`lock table ${users} in exclusive mode`);
      const { rows } = await tx.execute<{ n: number }>(sql`select count(*)::int as n from ${users}`);
      const already = rows[0]!.n;
      if (already > 0) throw new ImportRefused(`The database already has ${already} ${already === 1 ? 'account' : 'accounts'}. The import runs once, into a database with none. Nothing was changed.`);

      const accounts = await insertAll(
        tx,
        users,
        oldUsers.map(user => ({
          id: idOf.get(user.id)!,
          email: user.email.trim().toLowerCase(),
          passwordHash: user.password_hash,
          verifiedAt: user.verified_at === null ? null : utc(user.verified_at),
          createdAt: utc(user.created_at),
        })),
      );
      await insertAll(
        tx,
        leadProfiles,
        oldUsers.map(user => ({
          userId: idOf.get(user.id)!,
          optedInAt: user.marketing_opt_in ? utc(user.marketing_opt_in_at ?? user.created_at) : null,
          signupSource: oneLine(user.signup_source ?? '') || null,
        })),
      );
      report = {
        accounts,
        confirmed: oldUsers.filter(user => user.verified_at !== null).length,
        wantingNews: oldUsers.filter(user => user.marketing_opt_in).length,
        sessions: await insertAll(
          tx,
          sessions,
          oldSessions.map(session => ({ id: uuidv7(), userId: owner(session), tokenHash: session.id_hash, createdAt: utc(session.created_at), expiresAt: utc(session.expires_at) })),
        ),
        links: await insertAll(
          tx,
          emailTokens,
          newestTokens.map(token => ({ id: uuidv7(), userId: owner(token), kind: token.kind, tokenHash: token.token_hash, createdAt: utc(token.created_at), expiresAt: utc(token.expires_at) })),
        ),
        downloads: await insertAll(
          tx,
          downloads,
          oldDownloads.map(row => ({ id: uuidv7(), userId: owner(row), filename: oneLine(row.filename), pageCount: row.page_count, byteSize: row.byte_size, createdAt: utc(row.created_at) })),
        ),
      };
      if (isRehearsal) throw new Rehearsed();
    });
  } catch (error) {
    if (!(error instanceof Rehearsed)) throw error;
  }
  return report!;
};
