////////////////////////////////////////////////////////////////////////////////??PACKAGES
import { readFileSync, readdirSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import { getTableColumns, getTableName, is } from 'drizzle-orm';
import { PgTable } from 'drizzle-orm/pg-core';
//////////////////////////////////////////////////////////////////////////////////////??DB
import * as schema from '../db/schema';
////////////////////////////////////////////////////////////////////////////////////////??

const SRC = join(__dirname, '..');
const SCHEMA = join(SRC, 'db/schema');
const USER_COLUMN = 'user_id';

const walk = (dir: string): string[] =>
  readdirSync(dir, { withFileTypes: true }).flatMap(entry => {
    const full = join(dir, entry.name);
    return entry.isDirectory() ? walk(full) : [full];
  });

/** `modules/leads/infrastructure/x.ts`, with forward slashes whatever the platform. */
const rel = (file: string): string => relative(SRC, file).split(sep).join('/');

/** A file without its comments, which are prose: "the scope is read off the row" builds nothing. */
const codeOf = (file: string): string =>
  readFileSync(file, 'utf8')
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/(?<!:)\/\/.*$/gm, '');

const unique = (lines: string[]): string[] => [...new Set(lines)].sort();

/** What ships: every source file of the API, tests excluded. */
const sources = walk(SRC).filter(file => file.endsWith('.ts') && !file.endsWith('.test.ts'));

// ---------------------------------------------------------------------------------------------------- 1. the tables

interface Table {
  /** The schema object's name, `leadProfiles`. */
  readonly ident: string;
  /** The table's name in SQL, `lead_profiles`. */
  readonly name: string;
  readonly hasUser: boolean;
}

/** Every table, as Drizzle itself holds it: what the migrations are generated from. */
const tables: Table[] = Object.entries(schema).flatMap(([ident, value]) =>
  is(value, PgTable) ? [{ ident, name: getTableName(value), hasUser: Object.values(getTableColumns(value)).some(column => column.name === USER_COLUMN) }] : [],
);

/** The names the schema files declare, read as text: a table `db/schema/index.ts` forgot to export would be missing above. */
const declaredNames = readdirSync(SCHEMA)
  .filter(file => file.endsWith('.ts'))
  .flatMap(file => [...readFileSync(join(SCHEMA, file), 'utf8').matchAll(/pgTable\(\s*'(\w+)'/g)].map(match => match[1] ?? ''));

/** The tables with no account column, and why each has none. Everything else belongs to one account. */
const UNOWNED_TABLES: Readonly<Record<string, string>> = {
  users: "The account itself: every other table's user_id names one of its rows.",
  attempt_counters: "Counts, by a visitor's address or a digest of an email before anyone is signed in, and by an account's id in the key after. They go within hours, whether the account does or not.",
};

// ---------------------------------------------------------------------------------------------------- 2. the methods

/** Every table whose rows are somebody's, the accounts themselves included. */
const userTables = tables.filter(table => table.hasUser || table.name === 'users');

/** The schema objects a file imports, whichever schema file it names. */
const importedFromSchema = (code: string): string[] =>
  [...code.matchAll(/import \{([^}]+)\} from '[./]+\/db\/schema(?:\/\w+)?'/g)].flatMap(match => (match[1] ?? '').split(',').map(name => name.trim().split(/\s+as\s+/)[0] ?? ''));

const importsUserTable = (code: string): boolean => userTables.some(table => importedFromSchema(code).includes(table.ident));

/** Whether a file names an account's table: through the schema's object, or as text in raw SQL. */
const namesUserTable = (code: string): boolean =>
  importsUserTable(code) ||
  [...code.matchAll(/\b(?:from|join|update|into)\s+(\w+)|,\s*(\w+)\s+as\b/g)].some(match => userTables.some(table => table.name === (match[1] ?? match[2])));

const isInfrastructure = (file: string): boolean => /^modules\/[^/]+\/infrastructure\//.test(rel(file));

/** The files whose statements reach an account's rows: every one is a class of methods, each of which runs its own. */
const repositories = sources.filter(file => isInfrastructure(file) && namesUserTable(codeOf(file)));

interface Method {
  /** `DrizzleLeadRepository.wantsNews`. */
  readonly id: string;
  readonly owner: string;
  readonly name: string;
  readonly file: string;
  /** Its first parameter is the account. */
  readonly scoped: boolean;
}

const CLASS_START = /^(?:export )?(?:abstract )?class (\w+)/;
/** A member that takes parameters, at a class body's own indent: a method, an accessor, or a property holding a function. */
const MEMBER = /^ {2}(?:(?:public|private|protected|static|override|readonly|async) )*(?:get |set )?(\w+)\s*(?:<[^>(]*>)?\s*(?::[^=(]+)?(?:=\s*(?:async\s*)?)?\(/;
/** The account, first. */
const USER_FIRST = /^\s*scope: UserScope\s*[,)]/;

/** Every method of every class in a file, with whether it takes the account first. */
const methodsOf = (file: string): Method[] => {
  const code = codeOf(file);
  const found: Method[] = [];
  let owner: string | undefined;
  let offset = 0;
  for (const line of code.split('\n')) {
    const start = CLASS_START.exec(line);
    if (start) owner = start[1];
    else if (line.startsWith('}')) owner = undefined;
    const member = owner ? MEMBER.exec(line) : null;
    const name = member?.[1];
    if (owner && member && name && name !== 'constructor') {
      found.push({ id: `${owner}.${name}`, owner, name, file: rel(file), scoped: USER_FIRST.test(code.slice(offset + member[0].length)) });
    }
    offset += line.length + 1;
  }
  return found;
};

const methods = repositories.flatMap(methodsOf);

const SWEEP = "the cron's sweep over every account in one statement, which answers how many went and nothing of whose they were";
const BEFORE_SIGN_IN = 'runs before anyone is known, to find out who they are';
const LINK = 'the token of a link in an email is what says whose it is, and only its hash is looked for';
const COMMAND = 'a command on the host asks, and no route reaches it';

/**
 * The methods of those files that do not take the account first, and why each cannot. A method here reaches every
 * account's rows, so each is one of: a look-up by a credential, a sweep, or a list that a command prints.
 */
const UNSCOPED_METHODS: Readonly<Record<string, string>> = {
  'DrizzleUserRepository.findByEmail': `Signing up, signing in and asking for a link: it ${BEFORE_SIGN_IN}.`,
  'DrizzleUserRepository.insert': 'Makes the account, whose id is the scope every later statement takes.',
  'DrizzleUserRepository.listConfirmed': `ACCOUNT_DIRECTORY, for the list of leads: ${COMMAND}.`,
  'DrizzleUserRepository.listSince': `ACCOUNT_DIRECTORY, for pnpm accounts:since: ${COMMAND}.`,
  'DrizzleSessionRepository.findLiveByHash': `The session guard's look-up, by the hash of the cookie's token: it ${BEFORE_SIGN_IN}.`,
  'DrizzleSessionRepository.deleteByHash': 'Signing out: the cookie names its one session, and one that has ended already is not a mistake.',
  'DrizzleSessionRepository.deleteExpired': `Ended sessions: ${SWEEP}.`,
  'DrizzleEmailTokenRepository.isLive': `Whether a link works, before the slow hash: ${LINK}.`,
  'DrizzleEmailTokenRepository.consume': `Using a link up: ${LINK}.`,
  'DrizzleEmailTokenRepository.deleteExpired': `Ended links: ${SWEEP}.`,
  'DrizzleDownloadRepository.byAccount': `DOWNLOAD_COUNTS, for the list of leads, a number for each: ${COMMAND}.`,
  'DrizzleLeadRepository.listWantingNews': `The list of leads: ${COMMAND}.`,
};

// ----------------------------------------------------------------------------------------------------- 3. the scopes

/**
 * Every `{ … }` in a file that holds a value, innermost first, as its own entries: a nested one is left behind as `§`.
 * One that is assigned to (`const { roomId, kind } = scope`) takes a value apart and makes nothing, so it is left out.
 */
const braceBodies = (code: string): string[] => {
  const bodies: string[] = [];
  // A brace inside a quoted string opens nothing.
  let rest = code.replace(/'(?:[^'\\\n]|\\.)*'|"(?:[^"\\\n]|\\.)*"/g, quoted => quoted.replace(/[{}]/g, '_'));
  for (let before = ''; before !== rest; ) {
    before = rest;
    rest = rest.replace(/\{([^{}]*)\}/g, (group: string, body: string, at: number, whole: string) => {
      // `${userId}` in a template is text, too.
      if (whole[at - 1] !== '$' && !/^\s*=(?![=>])/.test(whole.slice(at + group.length))) bodies.push(body);
      return '§';
    });
  }
  return bodies;
};

/** A literal's entries, split at its own commas: one inside a call's brackets separates arguments, not entries. */
const entriesOf = (body: string): string[] => {
  let flat = body;
  for (let before = ''; before !== flat; ) {
    before = flat;
    flat = flat.replace(/\([^()]*\)|\[[^[\]]*\]/g, '§');
  }
  return flat
    .split(',')
    .map(entry => entry.trim())
    .filter(Boolean);
};

const keyOf = (entry: string): string => /^[\w$]+/.exec(entry)?.[0] ?? '';

/**
 * Whether an object literal makes a scope: an account's id and nothing else, or a copy of a scope with the id changed. A
 * row inserted with `userId: scope.userId` among its columns is not one.
 */
const buildsScope = (body: string): boolean => {
  const entries = entriesOf(body);
  const keys = entries.map(keyOf);
  const exact = entries.length === 1 && keys[0] === 'userId';
  const changedCopy = entries.some(entry => /^\.\.\.\s*[\w$.]*scope$/i.test(entry)) && keys.includes('userId');
  return exact || changedCopy;
};

/** Scopes made in a file: an object that is an account's id, or a value asserted to be one. */
const scopesMadeIn = (file: string): number => {
  const code = codeOf(file);
  return braceBodies(code).filter(buildsScope).length + [...code.matchAll(/\b(?:as|satisfies)\s+UserScope\b/g)].length;
};

/**
 * Where a scope comes from, each place with how many it makes, and why. Everywhere else a scope is one that was handed
 * along: the principal's, or the one a look-up by a credential returned.
 */
const SCOPE_SOURCES: Readonly<Record<string, { readonly builds: number; readonly why: string }>> = {
  'modules/identity/infrastructure/drizzle-session.repository.ts': { builds: 1, why: "The session guard's look-up: the account is read off the row the token's hash finds." },
  'modules/identity/infrastructure/drizzle-email-token.repository.ts': { builds: 1, why: "A link in an email: the account is read off the row the token's hash finds." },
  'modules/identity/infrastructure/drizzle-user.repository.ts': { builds: 1, why: "An account's own row, whose id is the scope." },
};

const scopeUses = sources.map(file => ({ path: rel(file), builds: scopesMadeIn(file) }));

// ------------------------------------------------------------------------------------------------------- the checks

const offenders = {
  unowned: unique(tables.filter(table => !table.hasUser && !(table.name in UNOWNED_TABLES)).map(table => table.name)),
  staleTables: unique(Object.keys(UNOWNED_TABLES).filter(name => !tables.some(table => table.name === name && !table.hasUser))),
  outside: unique(sources.filter(file => !isInfrastructure(file) && !rel(file).startsWith('db/') && importsUserTable(codeOf(file))).map(rel)),
  bare: unique(repositories.filter(file => methodsOf(file).length === 0).map(rel)),
  unscoped: unique(methods.filter(method => !method.scoped && !(method.id in UNSCOPED_METHODS)).map(method => `${method.id} (${method.file})`)),
  staleMethods: unique(Object.keys(UNSCOPED_METHODS).filter(id => !methods.some(method => method.id === id && !method.scoped))),
  builders: unique(
    scopeUses
      .filter(use => use.builds !== (SCOPE_SOURCES[use.path]?.builds ?? 0))
      .map(use => `${use.path} makes ${use.builds} scope(s), and ${SCOPE_SOURCES[use.path]?.builds ?? 0} are recorded`),
  ),
  staleSources: unique(Object.keys(SCOPE_SOURCES).filter(path => !scopeUses.some(use => use.path === path && use.builds > 0))),
};

/**
 * No account sees, changes or learns of another, asserted over the source, beside `tables.test.ts`: a statement with no
 * account in it compiles, runs and passes every test that has one account.
 *
 * 1. Every table has a `user_id` column, or `UNOWNED_TABLES` says why it has none.
 * 2. Every method of an infrastructure class that names an account's table takes the account first, as
 *    `scope: UserScope`, or `UNSCOPED_METHODS` says why it cannot. `tx?: Tx` stays last. An account's table is named only
 *    in such a class, so no statement escapes the rule.
 * 3. A scope is made only where `SCOPE_SOURCES` records it, as often as it records. A request never names its account.
 * 4. Every entry of the three lists still holds, so each shrinks when its reason goes away.
 *
 * Fix a failure by giving the method the account as its first parameter, and by passing along the scope the caller was
 * handed. A method that reaches every account without a reason is a leak: fix it and add a case to
 * `test/users.e2e.test.ts`, never an entry.
 */
describe('accounts', () => {
  it('finds the tables, the repositories and their methods to check', () => {
    // Raise as the code grows, so a broken walk cannot pass by finding nothing.
    expect(tables.map(table => table.name).sort()).toEqual([...declaredNames].sort());
    expect(userTables.length).toBe(5);
    expect(repositories.length).toBeGreaterThanOrEqual(5);
    expect(methods.length).toBeGreaterThanOrEqual(25);
    expect(methods.filter(method => method.scoped).length).toBeGreaterThanOrEqual(14);
  });

  it('reads every method the classes really have', async () => {
    // The signatures are read as text. What a class really has comes from the class itself, so a method written in a
    // shape the text reader does not know cannot go unchecked.
    const missed: string[] = [];
    for (const file of repositories) {
      const loaded = (await import(file)) as Record<string, unknown>;
      const read = methodsOf(file);
      for (const owner of new Set(read.map(method => method.owner))) {
        const loadedClass = loaded[owner] as { prototype: object } | undefined;
        const real = loadedClass ? Object.getOwnPropertyNames(loadedClass.prototype).filter(name => name !== 'constructor') : [`${owner} is not exported`];
        missed.push(...real.filter(name => !read.some(method => method.owner === owner && method.name === name)).map(name => `${owner}.${name}`));
      }
    }
    expect(missed).toEqual([]);
  });

  it('sees an account first where there is one, and none where there is not', () => {
    const byId = new Map(methods.map(method => [method.id, method]));
    expect(byId.get('DrizzleDownloadRepository.list')?.scoped).toBe(true);
    expect(byId.get('DrizzleLeadRepository.erase')?.scoped).toBe(true);
    expect(byId.get('DrizzleSessionRepository.findLiveByHash')?.scoped).toBe(false);
    expect(byId.get('DrizzleEmailTokenRepository.consume')?.scoped).toBe(false);
  });

  it('sees a scope where one is made, and not a row that carries an account id', () => {
    expect(buildsScope(' userId ')).toBe(true);
    expect(buildsScope(' userId: caller.userId ')).toBe(true);
    expect(buildsScope(' ...account.scope, userId: asked ')).toBe(true);
    expect(buildsScope(' ...row, userId: scope.userId ')).toBe(false);
    expect(buildsScope(' ...principal, scope: § ')).toBe(false);
    expect(braceBodies("const scope = { userId }; const { userId } = scope; const text = '{ userId }'; const key = `x:${userId}`;").filter(buildsScope)).toHaveLength(1);
  });

  it('gives every table an account, or records why it has none', () => {
    expect(offenders.unowned).toEqual([]);
  });

  it("names an account's table only in a context's infrastructure, in a class of methods", () => {
    expect(offenders.outside).toEqual([]);
    expect(offenders.bare).toEqual([]);
  });

  it("takes the account first in every method that reaches an account's rows, or records why it cannot", () => {
    expect(offenders.unscoped).toEqual([]);
  });

  it('makes a scope only where it is recorded', () => {
    expect(offenders.builders).toEqual([]);
  });

  it('records nothing that no longer holds', () => {
    expect(offenders.staleTables).toEqual([]);
    expect(offenders.staleMethods).toEqual([]);
    expect(offenders.staleSources).toEqual([]);
  });
});
