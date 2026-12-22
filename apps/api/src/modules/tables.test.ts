////////////////////////////////////////////////////////////////////////////////??PACKAGES
import { readFileSync, readdirSync } from 'node:fs';
import { basename, join, relative, sep } from 'node:path';
////////////////////////////////////////////////////////////////////////////////////////??

const MODULES = __dirname;
const SCHEMA = join(__dirname, '../db/schema');

const walk = (dir: string): string[] =>
  readdirSync(dir, { withFileTypes: true }).flatMap(entry => {
    const full = join(dir, entry.name);
    return entry.isDirectory() ? walk(full) : [full];
  });

const rel = (file: string): string => relative(MODULES, file).split(sep).join('/');
const moduleOf = (path: string): string => path.split('/')[0] ?? '';

interface Table {
  /** The schema object's name, `leadProfiles`. */
  readonly ident: string;
  /** The table's name in SQL, `lead_profiles`. */
  readonly name: string;
  /** The module that owns it: the schema file it is declared in. */
  readonly owner: string;
}

/** Every table, from `db/schema/<module>.ts`. `_shared.ts` and `index.ts` declare none. */
const tables: Table[] = readdirSync(SCHEMA)
  .filter(file => file.endsWith('.ts') && !file.startsWith('_') && file !== 'index.ts')
  .flatMap(file =>
    [...readFileSync(join(SCHEMA, file), 'utf8').matchAll(/export const (\w+) = pgTable\(\s*'(\w+)'/g)].map(match => ({
      ident: match[1] ?? '',
      name: match[2] ?? '',
      owner: basename(file, '.ts'),
    })),
  );

const byIdent = new Map(tables.map(table => [table.ident, table]));
const byName = new Map(tables.map(table => [table.name, table]));

/** Module sources, tests excluded: what ships. */
const sources = walk(MODULES).filter(file => file.endsWith('.ts') && !file.endsWith('.test.ts') && rel(file).includes('/'));

interface Use {
  readonly file: string;
  readonly table: Table;
  readonly write: boolean;
}

/** The tables a file names: through the schema's objects, or as text in raw SQL. */
const usesOf = (file: string): Use[] => {
  const text = readFileSync(file, 'utf8');
  const path = rel(file);
  const imported = [...text.matchAll(/import \{([^}]+)\} from '[./]+\/db\/schema'/g)]
    .flatMap(match => (match[1] ?? '').split(','))
    .map(name => name.trim())
    .flatMap(name => (byIdent.has(name) ? [byIdent.get(name) as Table] : []));
  const objectUses = imported.map(table => ({
    file: path,
    table,
    write: new RegExp(`\\.(update|insert|delete)\\(\\s*${table.ident}\\b`).test(text),
  }));
  // Comments are prose ("the rows of no account come from sessions"), not SQL.
  const code = text.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '');
  const textUses = [...code.matchAll(/\b(from|join|update|into)\s+(\w+)|,\s*(\w+)\s+as\b/g)].flatMap(match => {
    const table = byName.get(match[2] ?? match[3] ?? '');
    if (!table) return [];
    const keyword = match[1];
    return [{ file: path, table, write: keyword === 'update' || keyword === 'into' || (keyword === 'from' && /delete\s+$/.test(code.slice(0, match.index))) }];
  });
  return [...objectUses, ...textUses];
};

const foreign = sources.flatMap(usesOf).filter(use => use.table.owner !== moduleOf(use.file));

/**
 * The reads of another module's tables that a decision records. Each is a read inside a query this module runs; none
 * is a write. Anything else goes through a port the owner provides.
 */
const ALLOWED_TABLE_READS: Record<string, Readonly<Record<string, string>>> = {};

const unique = (lines: string[]): string[] => [...new Set(lines)].sort();
const isAllowed = (use: Use): boolean => use.table.name in (ALLOWED_TABLE_READS[moduleOf(use.file)] ?? {});

const offenders = {
  reads: unique(foreign.filter(use => !isAllowed(use)).map(use => `${use.file} -> ${use.table.name} (${use.table.owner})`)),
  writes: unique(foreign.filter(use => use.write).map(use => `${use.file} -> ${use.table.name} (${use.table.owner})`)),
  stale: unique(
    Object.entries(ALLOWED_TABLE_READS).flatMap(([module, reads]) =>
      Object.keys(reads)
        .filter(name => !foreign.some(use => moduleOf(use.file) === module && use.table.name === name))
        .map(name => `${module} -> ${name}`),
    ),
  ),
};

/**
 * A module's tables are its own: `db/schema/<module>.ts` says which. Asserted over the source, beside
 * `boundaries.test.ts`, because a query can reach another module's data without importing anything of that module.
 *
 * 1. A module names another module's table, through the schema's object or as text in raw SQL, only where
 *    `ALLOWED_TABLE_READS` records the decision that allows it.
 * 2. No module writes another module's table (`update`, `insert`, `delete`), allowed read or not.
 * 3. Every allowed read is still made, so the list shrinks when a read goes away.
 *
 * Fix a failure by going through a port the owning module provides, or, when the read really is the right call, add it
 * here and record why in an ADR.
 */
describe('table ownership', () => {
  it('finds the tables and the module sources to check', () => {
    expect(tables.length).toBe(6);
    expect([...new Set(tables.map(table => table.owner))].sort()).toEqual(['downloads', 'identity', 'leads']);
    expect(sources.length).toBeGreaterThanOrEqual(50);
  });

  it('sees what a repository reads and writes', () => {
    // If they stopped being seen the checks below would pass with nothing to check.
    const written = usesOf(join(MODULES, 'downloads/infrastructure/drizzle-download.repository.ts'));
    expect(written.some(use => use.table.name === 'downloads' && use.write)).toBe(true);
    const joined = usesOf(join(MODULES, 'identity/infrastructure/drizzle-session.repository.ts'));
    expect([...new Set(joined.map(use => use.table.name))].sort()).toEqual(['sessions', 'users']);
  });

  it("reads another module's table only where a decision records it", () => {
    expect(offenders.reads).toEqual([]);
  });

  it("never writes another module's table", () => {
    expect(offenders.writes).toEqual([]);
  });

  it('lists no read that is no longer made', () => {
    expect(offenders.stale).toEqual([]);
  });
});
