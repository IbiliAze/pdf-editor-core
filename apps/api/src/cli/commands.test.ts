//////////////////////////////////////////////////////////////////////////////////////??DB
import { ImportRefused, type ImportReport } from '../db/legacy/import-accounts';
////////////////////////////////////////////////////////////////////////////////////?INFRA
import { ACCOUNTS_IMPORT_USAGE, ACCOUNTS_SINCE_USAGE, runAccountsImport, runAccountsSince, runLeads, runMailCheck, unexpectedFailure, type CliContext } from './commands';
////////////////////////////////////////////////////////////////////////////////?USE-CASES
import { ListNewAccountsUseCase } from '../modules/identity/application/use-cases/list-new-accounts.use-case';
import { ExportLeadsUseCase } from '../modules/leads/application/use-cases/export-leads.use-case';
////////////////////////////////////////////////////////////////////////////////////////??

const lines = { out: [] as string[], err: [] as string[] };
const io = { out: (line: string) => void lines.out.push(line), err: (line: string) => void lines.err.push(line) };
const since = vi.fn();
const exported = vi.fn();
const context: CliContext = {
  get: <T>(token: unknown) => new Map<unknown, unknown>([[ListNewAccountsUseCase, { execute: since }], [ExportLeadsUseCase, { execute: exported }]]).get(token) as T,
};

beforeEach(() => {
  lines.out.length = 0;
  lines.err.length = 0;
});

it('leads: prints the list and nothing else, because it is read by another program', async () => {
  exported.mockResolvedValue(['email', 'ada@example.test']);
  await expect(runLeads([], io, context)).resolves.toBe(0);
  expect(lines).toEqual({ out: ['email', 'ada@example.test'], err: [] });
});

describe('accounts:since', () => {
  it('lists who signed up since, with how many beside the list', async () => {
    since.mockResolvedValue([{ id: '1', email: 'ada@example.test', createdAt: new Date('2026-12-27T11:00:00Z') }]);
    await expect(runAccountsSince(['2026-12-27T10:00:00+01:00'], io, context)).resolves.toBe(0);
    expect(since).toHaveBeenCalledWith(new Date('2026-12-27T09:00:00Z'));
    expect(lines).toEqual({ out: ['2026-12-27T11:00:00.000Z ada@example.test'], err: ['1 since 2026-12-27T09:00:00.000Z'] });
  });

  it.each([[[]], [['yesterday']], [['2026-12-27']], [['2026-12-27T10:00:00']], [['2026-13-45T10:00:00Z']], [['2026-12-27T10:00:00Z', 'more']]])('explains itself for %j', async argv => {
    await expect(runAccountsSince(argv, io, context)).resolves.toBe(2);
    expect(lines.err).toEqual([ACCOUNTS_SINCE_USAGE]);
    expect(since).not.toHaveBeenCalled();
  });
});

describe('accounts:import', () => {
  const report: ImportReport = { accounts: 3, confirmed: 2, wantingNews: 1, sessions: 4, links: 1, downloads: 9 };
  const NUMBERS = '3 accounts (2 confirmed, 1 wanting news), 4 live sessions, 1 links in emails, 9 downloads.';

  it('says what was copied, and that a rehearsal kept nothing', async () => {
    const run = vi.fn().mockResolvedValue(report);
    await expect(runAccountsImport([], io, run)).resolves.toBe(0);
    await expect(runAccountsImport(['--rehearse'], io, run)).resolves.toBe(0);
    expect(run.mock.calls).toEqual([[{ isRehearsal: false }], [{ isRehearsal: true }]]);
    expect(lines.out).toEqual([NUMBERS, 'Copied. The old database was not changed.', NUMBERS, 'Rehearsed: all of it fits, and none of it was kept.']);
  });

  it('exits 1 with the reason when it is refused, and throws what it did not expect', async () => {
    await expect(runAccountsImport([], io, vi.fn().mockRejectedValue(new ImportRefused('There are accounts already.')))).resolves.toBe(1);
    expect(lines.err).toEqual(['There are accounts already.']);
    await expect(runAccountsImport([], io, vi.fn().mockRejectedValue(new Error('the database is down')))).rejects.toThrow('the database is down');
  });

  it.each([[['--dry-run']], [['--rehearse', 'twice']]])('explains itself for %j, and copies nothing', async argv => {
    const run = vi.fn();
    await expect(runAccountsImport(argv, io, run)).resolves.toBe(2);
    expect(lines.err).toEqual([ACCOUNTS_IMPORT_USAGE]);
    expect(run).not.toHaveBeenCalled();
  });
});

describe('mail:check', () => {
  it('says that the server can be used', async () => {
    await expect(runMailCheck([], io, vi.fn().mockResolvedValue(undefined))).resolves.toBe(0);
    expect(lines).toEqual({ out: ['The mail server is there and takes the sign-in. Nothing was sent.'], err: [] });
  });

  it('exits 1 with the codes when it cannot, and without what the server said', async () => {
    const refusal = Object.assign(new Error('Invalid login: 535 ada@example.test is not welcome'), { code: 'EAUTH', responseCode: 535 });
    await expect(runMailCheck([], io, vi.fn().mockRejectedValue(refusal))).resolves.toBe(1);
    await expect(runMailCheck([], io, vi.fn().mockRejectedValue(new Error('odd')))).resolves.toBe(1);
    expect(lines).toEqual({ out: [], err: ['The mail server cannot be used with the SMTP_ settings (EAUTH 535).', 'The mail server cannot be used with the SMTP_ settings (no code).'] });
  });
});

it('prints a failure as the logs do, without its secrets', () => {
  const made = ['mysql://user', 'hunter2@db/x'].join(':');
  expect(unexpectedFailure(new Error(`cannot reach ${made}`))).not.toContain('hunter2');
});
