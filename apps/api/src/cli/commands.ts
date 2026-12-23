//////////////////////////////////////////////////////////////////////////////////////??DB
import { ImportRefused, type ImportReport } from '../db/legacy/import-accounts';
//////////////////////////////////////////////////////////////////////////////////??SHARED
import { faultTrace } from '../shared/logging/redaction';
////////////////////////////////////////////////////////////////////////////////?USE-CASES
import { ListNewAccountsUseCase } from '../modules/identity/application/use-cases/list-new-accounts.use-case';
import { ExportLeadsUseCase } from '../modules/leads/application/use-cases/export-leads.use-case';
////////////////////////////////////////////////////////////////////////////////////////??

/** What a command writes. The entry files bind it to `process`; the tests to arrays. */
export interface CliIo {
  out(line: string): void;
  err(line: string): void;
}

/** The booted application, as far as a command needs it. An `INestApplicationContext` is one. */
export interface CliContext {
  get<T>(token: symbol | (abstract new (...args: never[]) => T)): T;
}

/** `pnpm leads`: the people who asked to hear from Eight Mile, as CSV. Resolves to the exit code. */
export const runLeads = async (_argv: readonly string[], io: CliIo, ctx: CliContext): Promise<number> => {
  for (const line of await ctx.get(ExportLeadsUseCase).execute()) io.out(line);
  return 0;
};

export const ACCOUNTS_SINCE_USAGE = `Usage: pnpm accounts:since <time>

Lists who signed up at that time or later, oldest first: 2026-12-27T10:00:00Z. After the move from the old database those
are the accounts it does not have, for when the old service has to be gone back to.`;

/** `pnpm accounts:since <time>`. The zone has to be written, or the same words would mean another moment elsewhere. */
export const runAccountsSince = async (argv: readonly string[], io: CliIo, ctx: CliContext): Promise<number> => {
  const [text = ''] = argv;
  const since = new Date(text);
  if (argv.length !== 1 || !/T.*(Z|[+-]\d\d:\d\d)$/.test(text) || Number.isNaN(since.getTime())) {
    io.err(ACCOUNTS_SINCE_USAGE);
    return 2;
  }
  const accounts = await ctx.get(ListNewAccountsUseCase).execute(since);
  for (const { email, createdAt } of accounts) io.out(`${createdAt.toISOString()} ${email}`);
  io.err(`${accounts.length} since ${since.toISOString()}`);
  return 0;
};

export const ACCOUNTS_IMPORT_USAGE = `Usage: pnpm accounts:import [--rehearse]

Copies the accounts of 0.x from its MySQL (DB_HOST, DB_PORT, DB_NAME, DB_USERNAME, DB_PASSWORD) into DATABASE_URL, once.
The old database is only read. With --rehearse everything is done and then undone.`;

/** `pnpm accounts:import`. It prints numbers, and nobody's address. */
export const runAccountsImport = async (argv: readonly string[], io: CliIo, run: (options: { isRehearsal: boolean }) => Promise<ImportReport>): Promise<number> => {
  const [option] = argv;
  if (argv.length > 1 || (option !== undefined && option !== '--rehearse')) {
    io.err(ACCOUNTS_IMPORT_USAGE);
    return 2;
  }
  const isRehearsal = option === '--rehearse';
  try {
    const { accounts, confirmed, wantingNews, sessions, links, downloads } = await run({ isRehearsal });
    io.out(`${accounts} accounts (${confirmed} confirmed, ${wantingNews} wanting news), ${sessions} live sessions, ${links} links in emails, ${downloads} downloads.`);
    io.out(isRehearsal ? 'Rehearsed: all of it fits, and none of it was kept.' : 'Copied. The old database was not changed.');
    return 0;
  } catch (error) {
    if (!(error instanceof ImportRefused)) throw error;
    io.err(error.message);
    return 1;
  }
};

/**
 * `pnpm mail:check`: whether the mail server takes this service's sign-in. Nothing is sent. Without it the first to find
 * out about a wrong password would be somebody who waits for an email. Of the reason only the codes are printed: the
 * server's own words may name an account.
 */
export const runMailCheck = async (_argv: readonly string[], io: CliIo, check: () => Promise<void>): Promise<number> => {
  try {
    await check();
    io.out('The mail server is there and takes the sign-in. Nothing was sent.');
    return 0;
  } catch (error) {
    const { code = 'no code', responseCode = '' } = error as { code?: string; responseCode?: number };
    io.err(`The mail server cannot be used with the SMTP_ settings (${`${code} ${responseCode}`.trim()}).`);
    return 1;
  }
};

/** What a command prints when it fails in a way it did not expect, before it exits 1: as the logs print it, redacted. */
export const unexpectedFailure = (error: unknown): string => `${faultTrace(error)}\n`;
