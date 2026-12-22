////////////////////////////////////////////////////////////////////////////////??PACKAGES
import { drizzle } from 'drizzle-orm/node-postgres';
//////////////////////////////////////////////////////////////////////////////////////??DB
import * as schema from '../schema';
import { ImportRefused, importLegacyAccounts } from './import-accounts';
import type { LegacyDatabase } from './legacy-database';
//////////////////////////////////////////////////////////////////////////////////?SUPPORT
import { closeTestPool, ensureMigrated, hasTestDatabase, testPool, truncateAll } from '../../../test/support/database';
////////////////////////////////////////////////////////////////////////////////////////??

const NOW = new Date('2026-12-27T10:00:00.400Z');
const hash = (digit: string): string => digit.repeat(64);

const OLD = {
  users: [
    { id: 7, email: 'Ada@Example.test', password_hash: '$2b$12$ada', verified_at: '2026-01-02 03:04:05', created_at: '2026-01-01 00:00:00', marketing_opt_in: 1, marketing_opt_in_at: '2026-01-05 00:00:00', signup_source: 'utm_source=x' },
    { id: 9, email: 'bob@example.test', password_hash: '$2a$12$bob', verified_at: null, created_at: '2026-06-01 12:00:00', marketing_opt_in: 1, marketing_opt_in_at: null, signup_source: null },
    // Said yes once, and no since: the old time stays in MySQL and must not come over as a yes.
    { id: 12, email: 'cat@example.test', password_hash: '$2b$12$cat', verified_at: '2026-06-01 12:00:00', created_at: '2026-06-01 12:00:00', marketing_opt_in: 0, marketing_opt_in_at: '2026-06-02 00:00:00', signup_source: null },
  ],
  sessions: [
    { id_hash: hash('a'), user_id: 7, created_at: '2026-12-01 00:00:00', expires_at: '2026-12-31 00:00:00' },
    { id_hash: hash('b'), user_id: 9, created_at: '2026-12-02 00:00:00', expires_at: '2027-01-01 00:00:00' },
  ],
  email_tokens: [
    { token_hash: hash('c'), user_id: 9, kind: 'verify', created_at: '2026-12-26 11:00:00', expires_at: '2026-12-28 11:00:00' },
    { token_hash: hash('d'), user_id: 9, kind: 'verify', created_at: '2026-12-26 12:00:00', expires_at: '2026-12-28 12:00:00' },
    { token_hash: hash('e'), user_id: 9, kind: 'reset', created_at: '2026-12-27 09:59:00', expires_at: '2026-12-27 10:59:00' },
  ],
  downloads: [
    { user_id: 7, filename: 'второй – 2.pdf', page_count: 3, byte_size: 5_000_000_000, created_at: '2026-02-01 00:00:00' },
    { user_id: 9, filename: 'b.pdf', page_count: 0, byte_size: 0, created_at: '2026-02-02 00:00:00' },
  ],
};

/** Answers by the table a question is about. What the questions leave out, a rehearsal on a real MySQL shows. */
const legacyOf = (tables: Record<string, unknown[]>): LegacyDatabase & { asked: string[] } => {
  const asked: string[] = [];
  return {
    asked,
    rows: async <T>(query: string) => {
      asked.push(query);
      return tables[/ from (\w+)/.exec(query)![1]!] as T[];
    },
  };
};

describe.skipIf(!hasTestDatabase)('importLegacyAccounts', () => {
  const db = drizzle(testPool(), { schema });
  const counts = async (): Promise<number[]> =>
    Promise.all(['users', 'lead_profiles', 'sessions', 'email_tokens', 'downloads'].map(async table => (await testPool().query(`select 1 from ${table}`)).rowCount ?? 0));

  beforeAll(ensureMigrated);
  beforeEach(truncateAll);
  afterAll(closeTestPool);

  it('copies everybody with what is theirs, at the times it happened', async () => {
    const legacy = legacyOf(OLD);
    expect(await importLegacyAccounts(legacy, db, NOW)).toEqual({ accounts: 3, confirmed: 2, wantingNews: 2, sessions: 2, links: 2, downloads: 2 });

    const { rows } = await testPool().query(
      `select u.email, u.password_hash, u.verified_at, u.created_at, l.opted_in_at, l.signup_source from users u join lead_profiles l on l.user_id = u.id order by u.created_at, u.email`,
    );
    const at = (text: string): Date => new Date(text);
    expect(rows).toEqual([
      { email: 'ada@example.test', password_hash: '$2b$12$ada', verified_at: at('2026-01-02T03:04:05Z'), created_at: at('2026-01-01T00:00:00Z'), opted_in_at: at('2026-01-05T00:00:00Z'), signup_source: 'utm_source=x' },
      { email: 'bob@example.test', password_hash: '$2a$12$bob', verified_at: null, created_at: at('2026-06-01T12:00:00Z'), opted_in_at: at('2026-06-01T12:00:00Z'), signup_source: null },
      { email: 'cat@example.test', password_hash: '$2b$12$cat', verified_at: at('2026-06-01T12:00:00Z'), created_at: at('2026-06-01T12:00:00Z'), opted_in_at: null, signup_source: null },
    ]);

    const owned = async (table: string, columns: string) => (await testPool().query(`select u.email, ${columns} from ${table} t join users u on u.id = t.user_id order by t.created_at`)).rows;
    expect(await owned('sessions', 't.token_hash, t.expires_at')).toEqual([
      { email: 'ada@example.test', token_hash: hash('a'), expires_at: at('2026-12-31T00:00:00Z') },
      { email: 'bob@example.test', token_hash: hash('b'), expires_at: at('2027-01-01T00:00:00Z') },
    ]);
    // Of two links to confirm with, the newer is the one that works.
    expect(await owned('email_tokens', 't.kind, t.token_hash')).toEqual([
      { email: 'bob@example.test', kind: 'verify', token_hash: hash('d') },
      { email: 'bob@example.test', kind: 'reset', token_hash: hash('e') },
    ]);
    expect(await owned('downloads', 't.filename, t.page_count, t.byte_size::text')).toEqual([
      { email: 'ada@example.test', filename: 'второй – 2.pdf', page_count: 3, byte_size: '5000000000' },
      { email: 'bob@example.test', filename: 'b.pdf', page_count: 0, byte_size: '0' },
    ]);
    // What has ended is not asked for, and nothing is asked for that the new database does not keep.
    expect(legacy.asked.filter(query => query.includes("expires_at > '2026-12-27 10:00:00'"))).toHaveLength(2);
    expect(legacy.asked.join()).not.toMatch(/\b(ip|user_agent|last_seen_at)\b/);
  });

  it('rehearses all of it and keeps none', async () => {
    expect(await importLegacyAccounts(legacyOf(OLD), db, NOW, { isRehearsal: true })).toMatchObject({ accounts: 3, sessions: 2 });
    expect(await counts()).toEqual([0, 0, 0, 0, 0]);
  });

  it('refuses a database that has an account, and changes nothing in it', async () => {
    await importLegacyAccounts(legacyOf({ ...OLD, users: OLD.users.slice(0, 1), sessions: [], email_tokens: [], downloads: [] }), db, NOW);
    await expect(importLegacyAccounts(legacyOf(OLD), db, NOW)).rejects.toThrow(new ImportRefused('The database already has 1 account. The import runs once, into a database with none. Nothing was changed.'));
    await expect(importLegacyAccounts(legacyOf(OLD), db, NOW, { isRehearsal: true })).rejects.toThrow(ImportRefused);
    expect(await counts()).toEqual([1, 1, 0, 0, 0]);
  });

  it('is not stopped by what somebody sent 0.x, which kept a source and a name as they came', async () => {
    const odd = {
      ...OLD,
      users: OLD.users.map(user => ({ ...user, signup_source: user.id === 9 ? '\u0000' : 'a\u0000b\nc' })),
      downloads: [{ ...OLD.downloads[0]!, filename: 'a\u0000\u0007b.pdf' }],
    };
    await importLegacyAccounts(legacyOf(odd), db, NOW);
    expect((await testPool().query('select signup_source from lead_profiles l join users u on u.id = l.user_id order by u.created_at, u.email')).rows.map(row => row.signup_source)).toEqual(['a b c', null, 'a b c']);
    expect((await testPool().query('select filename from downloads')).rows).toEqual([{ filename: 'a b.pdf' }]);
  });

  it('keeps nothing when one row does not fit', async () => {
    const twice = { ...OLD, sessions: [OLD.sessions[0], { ...OLD.sessions[1], id_hash: hash('a') }] };
    await expect(importLegacyAccounts(legacyOf(twice), db, NOW)).rejects.toThrow();
    expect(await counts()).toEqual([0, 0, 0, 0, 0]);
  });

  it('takes more rows than fit in one statement', async () => {
    const many = Array.from({ length: 2_500 }, (_, n) => ({ ...OLD.downloads[0]!, filename: `${n}.pdf` }));
    expect(await importLegacyAccounts(legacyOf({ ...OLD, downloads: many }), db, NOW)).toMatchObject({ downloads: 2_500 });
  });

  it('has nothing to do for a database with nobody in it', async () => {
    expect(await importLegacyAccounts(legacyOf({ users: [], sessions: [], email_tokens: [], downloads: [] }), db, NOW)).toEqual({ accounts: 0, confirmed: 0, wantingNews: 0, sessions: 0, links: 0, downloads: 0 });
  });
});
