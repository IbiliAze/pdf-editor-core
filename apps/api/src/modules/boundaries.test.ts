////////////////////////////////////////////////////////////////////////////////??PACKAGES
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { dirname, join, relative, resolve, sep } from 'node:path';
////////////////////////////////////////////////////////////////////////////////////////??

const MODULES = __dirname;

const walk = (dir: string): string[] =>
  readdirSync(dir, { withFileTypes: true }).flatMap(entry => {
    const full = join(dir, entry.name);
    return entry.isDirectory() ? walk(full) : [full];
  });

/** `leads/application/ports/x.ts`, with forward slashes whatever the platform. */
const rel = (file: string): string => relative(MODULES, file).split(sep).join('/');
const moduleOf = (path: string): string => path.split('/')[0] ?? '';
/** The path inside its module: `application/ports/x.ts`. */
const inner = (path: string): string => path.split('/').slice(1).join('/');
const isModuleFile = (path: string): boolean => /^[^/]+\.module\.ts$/.test(inner(path));
const isDomain = (path: string): boolean => inner(path).startsWith('domain/');

/** A relative specifier resolved to the file it names, relative to `modules/` (it starts with `..` when outside). */
const resolveImport = (importer: string, specifier: string): string => {
  const target = resolve(dirname(importer), specifier);
  const candidates = [`${target}.ts`, target, join(target, 'index.ts')];
  const file = candidates.find(candidate => existsSync(candidate) && statSync(candidate).isFile()) ?? `${target}.ts`;
  return rel(file);
};

interface Edge {
  readonly from: string;
  readonly to: string;
}

/** Every source file inside a module folder (this test sits beside them and is not one), tests excluded. */
const sources = walk(MODULES).filter(file => file.endsWith('.ts') && !file.endsWith('.test.ts') && rel(file).includes('/'));

const specifiersOf = (file: string): string[] =>
  readFileSync(file, 'utf8')
    .split('\n')
    .flatMap(line => [...line.matchAll(/from '([^']+)'/g)].map(match => match[1] ?? ''));

const imports: Edge[] = sources.flatMap(file =>
  specifiersOf(file)
    .filter(specifier => specifier.startsWith('.'))
    .map(specifier => ({ from: rel(file), to: resolveImport(file, specifier) })),
);

const insideModules = imports.filter(edge => !edge.to.startsWith('..'));

/**
 * The kernel every module builds on. It may not name a module, or the modules would depend on each other through it.
 * Only the composition roots (`app.module.ts`, `main.ts`, `bootstrap.ts`, `cli/`) import modules.
 */
const KERNEL = ['shared', 'db', 'config'].map(dir => join(MODULES, '..', dir));
const kernelSources = KERNEL.flatMap(walk).filter(file => file.endsWith('.ts') && !file.endsWith('.test.ts'));
const crossModule = insideModules.filter(edge => moduleOf(edge.from) !== moduleOf(edge.to));

/** The files of the whole API, composition roots included, whose code matches. A comment that only names a thing is not a use of it. */
const filesWith = (pattern: RegExp): string[] =>
  walk(join(MODULES, '..'))
    .filter(file => file.endsWith('.ts') && !file.endsWith('.test.ts'))
    .filter(file => pattern.test(readFileSync(file, 'utf8').replace(/\/\*[\s\S]*?\*\/|^\s*\/\/.*$/gm, '')))
    .map(file => relative(join(MODULES, '..'), file).split(sep).join('/'))
    .sort();

/** The context map (docs/adrs/0002): which contexts may name which, `domain/` included, since another's domain is still that context. */
const ALLOWED_EDGES: Record<string, readonly string[]> = {
  // Says who wants news through the kernel's LEAD_BOOK, and sends email through its MAILER, so it names no context.
  identity: [],
  // Its routes stand behind identity's guard.
  downloads: ['identity'],
  // The list of leads: identity's ACCOUNT_DIRECTORY and downloads's DOWNLOAD_COUNTS, which only read.
  leads: ['identity', 'downloads'],
  platform: [],
};

/**
 * Repositories whose full surface stays inside their context, by token and by type. Another context injects a narrow
 * port the owner binds to the same object (`useExisting`): `ACCOUNT_DIRECTORY`, `DOWNLOAD_COUNTS`.
 */
const PRIVATE_NAMES: Record<string, readonly string[]> = {
  identity: [
    'USER_REPOSITORY',
    'SESSION_REPOSITORY',
    'EMAIL_TOKEN_REPOSITORY',
    'ATTEMPT_COUNTER_REPOSITORY',
    'PASSWORD_HASHER',
    'UserRepository',
    'SessionRepository',
    'EmailTokenRepository',
    'AttemptCounterRepository',
    'PasswordHasher',
  ],
  downloads: ['DOWNLOAD_REPOSITORY', 'DownloadRepository'],
  leads: ['LEAD_REPOSITORY', 'LeadRepository'],
};

/** What every controller needs from identity: its guard, and the account it attaches. */
const AUTH_KERNEL = ['identity/presentation/session.guard.ts', 'identity/presentation/authenticated.ts'];

const isPublicSurface = ({ from, to }: Edge): boolean => {
  const path = inner(to);
  if (path === `${moduleOf(to)}.tokens.ts`) return true;
  if (path.startsWith('application/ports/')) return true;
  if (path.startsWith('domain/')) return true;
  if (isModuleFile(to)) return isModuleFile(from);
  return AUTH_KERNEL.includes(to);
};

/** What domain code may import: nothing that does I/O or knows a framework. */
const DOMAIN_PACKAGES = ['@pdf-editor/contracts', '@pdf-editor/tokens'];
/** The errors a rule raises, and the account's id that a principal carries: a type, and no I/O. */
const DOMAIN_SHARED = /^\.\.\/shared\/(errors\/|users\.ts$)/;

const unique = (offenders: string[]): string[] => [...new Set(offenders)].sort();
const arrow = ({ from, to }: Edge): string => `${from} -> ${to}`;

const offenders = {
  surface: unique(crossModule.filter(edge => !isPublicSurface(edge)).map(arrow)),
  domainReach: unique(
    imports
      .filter(edge => isDomain(edge.from))
      .filter(edge => (edge.to.startsWith('..') ? !DOMAIN_SHARED.test(edge.to) : !isDomain(edge.to)))
      .map(arrow),
  ),
  domainPackages: unique(
    sources
      .filter(file => isDomain(rel(file)))
      .flatMap(file => specifiersOf(file).filter(s => !s.startsWith('.') && !DOMAIN_PACKAGES.includes(s)).map(s => `${rel(file)} -> ${s}`)),
  ),
  // Another module's `domain/` counts too: a rule borrowed from a module is a dependency on it, even when it is pure.
  direction: unique(
    crossModule
      .filter(edge => !(isModuleFile(edge.from) && isModuleFile(edge.to)))
      .filter(edge => !(ALLOWED_EDGES[moduleOf(edge.from)] ?? []).includes(moduleOf(edge.to)))
      .map(arrow),
  ),
  unknownModules: unique(sources.map(file => moduleOf(rel(file))).filter(module => !(module in ALLOWED_EDGES))),
  kernel: unique(
    kernelSources.flatMap(file =>
      specifiersOf(file)
        .filter(specifier => specifier.startsWith('.'))
        .map(specifier => resolveImport(file, specifier))
        .filter(to => !to.startsWith('..'))
        .map(to => `${relative(join(MODULES, '..'), file).split(sep).join('/')} -> modules/${to}`),
    ),
  ),
  privateNames: unique(
    sources.flatMap(file =>
      Object.entries(PRIVATE_NAMES)
        .filter(([owner]) => moduleOf(rel(file)) !== owner)
        .flatMap(([, names]) => names)
        .filter(name => new RegExp(`\\b${name}\\b`).test(readFileSync(file, 'utf8')))
        .map(name => `${rel(file)} -> ${name}`),
    ),
  ),
};

/** The first cycle in a graph, or undefined when there is none. */
const findCycle = (graph: Record<string, readonly string[]>): string[] | undefined => {
  const state = new Map<string, 'visiting' | 'done'>();
  const stack: string[] = [];

  const visit = (node: string): string[] | undefined => {
    if (state.get(node) === 'done') return undefined;
    if (state.get(node) === 'visiting') return [...stack.slice(stack.indexOf(node)), node];
    state.set(node, 'visiting');
    stack.push(node);
    for (const next of graph[node] ?? []) {
      const cycle = visit(next);
      if (cycle) return cycle;
    }
    stack.pop();
    state.set(node, 'done');
    return undefined;
  };

  for (const node of Object.keys(graph)) {
    const cycle = visit(node);
    if (cycle) return cycle;
  }
  return undefined;
};

/**
 * A module is reached only through its public surface, dependencies between modules run one way, and domain code is
 * pure. Asserted over the source because TypeScript has no idea which folder an import may come from.
 *
 * 1. A cross-module import targets `<m>.tokens.ts`, `application/ports/**`, `domain/**`, a `*.module.ts` (from another
 *    module file), or identity's guard.
 * 2. Code under `domain/` imports only domain code, `shared/errors` and the account's scope, and no package but the
 *    contracts and the design's values, which are plain values both.
 * 3. Module A imports module B, its `domain/` included, only where `ALLOWED_EDGES` says so, and every module is listed
 *    there.
 * 4. A name in `PRIVATE_NAMES` (a repository's token or type) appears only inside its own module.
 * 5. `ALLOWED_EDGES` is acyclic, and so is the graph of Nest modules, which contains no `forwardRef`.
 * 6. `shared/`, `db/` and `config/` import nothing from `modules/`.
 * 7. The environment is read where the config is built, and by the migrations and the account import, which run outside
 *    the application. Everything else is handed an `AppConfig`.
 *
 * A failure names the importing file and what it reached. Fix the import, or, when a new dependency really is the right
 * call, change `ALLOWED_EDGES` and say why in an ADR.
 */
describe('module boundaries', () => {
  it('finds the module sources to check', () => {
    // Raise as the contexts grow, so a broken walk cannot pass by finding nothing.
    expect(sources.length).toBeGreaterThanOrEqual(50);
    expect(crossModule.length).toBeGreaterThanOrEqual(9);
    expect(kernelSources.length).toBeGreaterThanOrEqual(35);
  });

  it('sees the cross-module imports it checks', () => {
    // The list of leads reaches identity (the directory) and downloads (the counts): if the walk stopped resolving
    // imports, the surface and direction checks below would pass with nothing to check.
    const reached = new Set(crossModule.filter(edge => moduleOf(edge.from) === 'leads').map(edge => moduleOf(edge.to)));
    expect([...reached].sort()).toEqual(['downloads', 'identity']);
  });

  it('imports another module only through its public surface', () => {
    expect(offenders.surface).toEqual([]);
  });

  it('keeps domain code pure', () => {
    expect(offenders.domainReach).toEqual([]);
    expect(offenders.domainPackages).toEqual([]);
  });

  it('follows the allowed dependency direction, between known modules', () => {
    expect(offenders.direction).toEqual([]);
    expect(offenders.unknownModules).toEqual([]);
  });

  it('never names a private repository outside its module', () => {
    expect(offenders.privateNames).toEqual([]);
  });

  it('keeps the kernel free of any module', () => {
    expect(offenders.kernel).toEqual([]);
  });

  it('reads the environment in the kernel alone', () => {
    expect(filesWith(/\bprocess\.env\b/)).toEqual(['bootstrap.ts', 'cli/accounts-import.main.ts', 'config/config.module.ts', 'db/migrate.ts']);
  });

  it('declares an acyclic dependency graph', () => {
    expect(findCycle(ALLOWED_EDGES)).toBeUndefined();
  });

  it('wires Nest modules without a cycle or a forwardRef', () => {
    const moduleFiles = sources.map(rel).filter(isModuleFile);
    const graph = Object.fromEntries(
      moduleFiles.map(file => [file, insideModules.filter(edge => edge.from === file && isModuleFile(edge.to)).map(edge => edge.to)]),
    );
    expect(moduleFiles.length).toBe(Object.keys(ALLOWED_EDGES).length);
    expect(findCycle(graph)).toBeUndefined();
    expect(moduleFiles.filter(file => /\bforwardRef\s*\(/.test(readFileSync(join(MODULES, file), 'utf8')))).toEqual([]);
  });
});
