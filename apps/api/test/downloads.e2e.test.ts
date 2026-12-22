//////////////////////////////////////////////////////////////////////////////////?SUPPORT
import { askForAccount, signUp } from './support/accounts';
import { createTestApp, type TestApp } from './support/app';
import { closeTestPool, ensureMigrated, hasTestDatabase, testPool, truncateAll } from './support/database';
////////////////////////////////////////////////////////////////////////////////?USE-CASES
import { ListNewAccountsUseCase } from '../src/modules/identity/application/use-cases/list-new-accounts.use-case';
import { ExportLeadsUseCase } from '../src/modules/leads/application/use-cases/export-leads.use-case';
////////////////////////////////////////////////////////////////////////////////////////??

type List = { downloads: { id: string; filename: string; pageCount: number; byteSize: number; createdAt: string }[] };

describe.skipIf(!hasTestDatabase)('downloads and leads', () => {
  let t: TestApp;
  beforeAll(async () => {
    await ensureMigrated();
    t = await createTestApp();
  });
  beforeEach(async () => {
    await truncateAll();
    t.mailer.clear();
    t.clock.set('2026-12-01T09:00:00Z');
  });
  afterAll(async () => {
    await t?.close();
    await closeTestPool();
  });

  it('are listed newest first, with a name, a number of pages and a size, and nothing else of the document', async () => {
    const person = await signUp(t, 'ada@example.test');
    expect(await person.as('recordDownload', { body: { filename: 'first.pdf', pageCount: 3, byteSize: 5_000_000_000 } })).toMatchObject({ status: 201, body: { ok: true } });
    await person.as('recordDownload', { body: { filename: 'второй – 2.pdf' } });
    t.clock.advance(1_000);
    await person.as('recordDownload', { body: { filename: 'third.pdf', pageCount: 1 } });
    const { downloads } = (await person.as<List>('listDownloads')).body;
    expect(downloads).toEqual([
      { id: expect.any(String), filename: 'third.pdf', pageCount: 1, byteSize: 0, createdAt: '2026-12-01 09:00:01' },
      { id: expect.any(String), filename: 'второй – 2.pdf', pageCount: 0, byteSize: 0, createdAt: '2026-12-01 09:00:00' },
      { id: expect.any(String), filename: 'first.pdf', pageCount: 3, byteSize: 5_000_000_000, createdAt: '2026-12-01 09:00:00' },
    ]);
    const { rows } = await testPool().query<{ column_name: string }>(`select column_name from information_schema.columns where table_name = 'downloads' order by column_name`);
    expect(rows.map(row => row.column_name)).toEqual(['byte_size', 'created_at', 'filename', 'id', 'page_count', 'user_id']);
  });

  it('refuse anything of a document beyond that', async () => {
    const person = await signUp(t, 'ada@example.test');
    for (const extra of [{ text: 'a word of it' }, { content: 'JVBERi0=' }, { formValues: { name: 'Ada' } }]) {
      expect(await person.as('recordDownload', { body: { filename: 'a.pdf', ...extra } })).toMatchObject({ status: 400, body: { error: 'invalid', field: Object.keys(extra)[0] } });
    }
    expect((await person.as<List>('listDownloads')).body.downloads).toEqual([]);
  });

  it('are as many as asked for, brought into range', async () => {
    const person = await signUp(t, 'ada@example.test');
    for (let n = 1; n <= 3; n += 1) await person.as('recordDownload', { body: { filename: `${n}.pdf` } });
    const listed = async (limit: string) => (await person.as<List>('listDownloads', { query: { limit } })).body.downloads.map(({ filename }) => filename);
    expect(await listed('2')).toEqual(['3.pdf', '2.pdf']);
    expect(await listed('0')).toEqual(['3.pdf']);
    expect(await listed('many')).toHaveLength(3);
  });

  it('are counted in the list of leads: people who confirmed their address and want news, and nobody else', async () => {
    const ada = await signUp(t, 'ada@example.test', { marketingOptIn: true, source: 'utm_campaign=x, "y"' });
    await ada.as('recordDownload', { body: { filename: 'a.pdf' } });
    t.clock.advance(60_000);
    const bob = await signUp(t, 'bob@example.test');
    await bob.as('putPreferences', { body: { marketingOptIn: true } });
    await signUp(t, 'no-news@example.test');
    await askForAccount(t, 'never-confirmed@example.test', { marketingOptIn: true });
    expect(await t.app.get(ExportLeadsUseCase).execute()).toEqual([
      'email,opted_in_at,signup_source,downloads,created_at',
      'ada@example.test,2026-12-01 09:00:00,"utm_campaign=x, ""y""",1,2026-12-01 09:00:00',
      'bob@example.test,2026-12-01 09:01:00,,0,2026-12-01 09:01:00',
    ]);
  });

  it('accounts are listed from a moment on, that moment included', async () => {
    await signUp(t, 'before@example.test');
    t.clock.advance(1_000);
    const since = t.clock.now();
    await signUp(t, 'at@example.test');
    t.clock.advance(1_000);
    await askForAccount(t, 'after@example.test');
    expect((await t.app.get(ListNewAccountsUseCase).execute(since)).map(({ email }) => email)).toEqual(['at@example.test', 'after@example.test']);
  });
});
