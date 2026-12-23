////////////////////////////////////////////////////////////////////////////////??PACKAGES
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, join, relative, resolve, sep } from 'node:path';
////////////////////////////////////////////////////////////////////////////////////////??

const MODULES = __dirname;

const walk = (dir: string): string[] =>
  readdirSync(dir, { withFileTypes: true }).flatMap(entry => {
    const full = join(dir, entry.name);
    return entry.isDirectory() ? walk(full) : [full];
  });

/** `text/domain/lines.ts`, with forward slashes whatever the platform. */
const rel = (file: string): string => relative(MODULES, file).split(sep).join('/');
const contextOf = (path: string): string => path.split('/')[0] ?? '';
/** The path inside its context: `domain/lines.ts`. */
const inner = (path: string): string => path.split('/').slice(1).join('/');
const layerOf = (path: string): string => inner(path).split('/')[0] ?? '';

const isFile = (path: string): boolean => existsSync(path) && statSync(path).isFile();
/** A relative specifier resolved to the file it names, relative to `modules/` (it starts with `..` when outside). */
const resolveImport = (importer: string, specifier: string): string => {
  const target = resolve(dirname(importer), specifier);
  return rel([`${target}.ts`, `${target}.tsx`, target, join(target, 'index.ts')].find(isFile) ?? `${target}.ts`);
};

interface Edge {
  readonly from: string;
  readonly to: string;
}

const isSource = (file: string): boolean => /\.tsx?$/.test(file) && !/\.test\.tsx?$/.test(file);
/** Every source file inside a context. `all.ts`, which lists the contexts, and this test stand beside them. */
const sources = walk(MODULES).filter(file => isSource(file) && rel(file).includes('/'));

const specifiersOf = (file: string): string[] =>
  [...readFileSync(file, 'utf8').matchAll(/(?:from|import|declare module) ?\(?'([^']+)'/g)].map(match => match[1] ?? '');
const edgesOf = (files: readonly string[]): Edge[] =>
  files.flatMap(file =>
    specifiersOf(file)
      .filter(specifier => specifier.startsWith('.'))
      .map(specifier => ({ from: rel(file), to: resolveImport(file, specifier) })),
  );

const imports = edgesOf(sources);
const crossContext = imports.filter(edge => !edge.to.startsWith('..') && contextOf(edge.from) !== contextOf(edge.to));

/**
 * The context map (docs/adrs/0002, and the picture of it in ARCHITECTURE.md): which contexts may name which. What a
 * context adds to the editor it hands over as a `Contribution`, so neither the shell nor the exporter is in this list as
 * something that names a feature.
 */
const ALLOWED_EDGES: Record<string, readonly string[]> = {
  document: [],
  // The shell, and the contracts every context fills in.
  workspace: ['document'],
  // Writes the file from what the contexts registered, and offers them what drawing on it needs.
  export: ['document', 'workspace'],
  text: ['document', 'workspace', 'export'],
  markup: ['document', 'workspace', 'export'],
  forms: ['document', 'workspace', 'export'],
  // The list of what was said about the document. What is said about a mark is kept with the mark, so `markup` has the rules for
  // a comment, the name it is signed with and how one is written; what came with a file is read, answered and taken out here,
  // and the exporter takes out what nothing names any more.
  review: ['document', 'workspace', 'export', 'markup'],
  // The exporter asks it for the picture of a page, through the registry.
  redaction: ['document', 'workspace'],
  decorations: ['document', 'workspace', 'export'],
  pages: ['document', 'workspace', 'export'],
  // A part of the Pages panel, which shows it through the registry. It names pages, and does nothing to them.
  outline: ['document', 'workspace'],
  // Stands at the gate before every download.
  account: ['workspace', 'export'],
  // Keeps the open document in this browser, and opens it again. It knows no other context: what one keeps with the document
  // is in its snapshot.
  library: ['document', 'workspace'],
  // Writes the document as other kinds of file. Its pictures are drawn from the PDF that the exporter writes, and never from
  // the original, or they would show what was redacted.
  convert: ['document', 'workspace', 'export'],
  // Reads another PDF beside the open one, and says what is different. It has the exporter write the open document as it is now
  // and compares that file, or something that a feature adds would be missing. The words of both are found with the walk
  // through a page that `text` makes. From `convert` it takes rules alone: what is a row, what is a column, and when a letter
  // counts as covered by a redaction.
  compare: ['document', 'workspace', 'export', 'text', 'convert'],
  // What the document says of itself. It asks the exporter whether the original is kept, and with it what that says, and has
  // it take out what nothing names any more: that is how a detail that was removed is gone from the bytes.
  details: ['document', 'workspace', 'export'],
  // Reads the words in pictures and gives them to the page's text, which is where Find and the redactions look. Whoever uses
  // them knows no more than that a line was recognised.
  recognition: ['document', 'workspace', 'export'],
  // Turns what was found into highlights and redactions.
  search: ['document', 'workspace', 'markup', 'redaction'],
};

/** Another context is reached through its index, or through its rules, which are pure. */
const isPublicSurface = ({ to }: Edge): boolean => inner(to) === 'index.ts' || layerOf(to) === 'domain' || DECLARED.includes(to);
/** Where a context adds its own sessions by declaration merging, which has to name the file itself. */
const DECLARED = ['workspace/application/contracts.ts'];

/** What domain code may import: nothing that does I/O, draws or knows a framework. */
const DOMAIN_PACKAGES = ['@pdf-editor/contracts', '@pdf-editor/tokens'];
/** What a layer may not reach, within its own context: a rule knows no use of it, and nothing knows how it is shown. */
const ABOVE: Record<string, readonly string[]> = {
  domain: ['application', 'infrastructure', 'presentation'],
  application: ['presentation'],
  infrastructure: ['application', 'presentation'],
};
const DECIDED = [
  // The exporter writes by the strategy and the split that its application layer decides, and that is what it is for.
  'export/infrastructure/buildPdf.ts -> export/application/redacted.ts',
  'export/infrastructure/buildPdf.ts -> export/application/strategy.ts',
  'export/infrastructure/assemble.ts -> export/application/strategy.ts',
];

const unique = (offenders: string[]): string[] => [...new Set(offenders)].sort();
const arrow = ({ from, to }: Edge): string => `${from} -> ${to}`;

/** The first cycle in a graph, or undefined when there is none. */
const findCycle = (graph: Record<string, readonly string[]>): string[] | undefined => {
  const visit = (node: string, path: readonly string[]): string[] | undefined => {
    if (path.includes(node)) return [...path.slice(path.indexOf(node)), node];
    for (const next of graph[node] ?? []) {
      const cycle = visit(next, [...path, node]);
      if (cycle) return cycle;
    }
    return undefined;
  };
  for (const node of Object.keys(graph)) {
    const cycle = visit(node, []);
    if (cycle) return cycle;
  }
  return undefined;
};

/**
 * A context is reached only through its public surface, dependencies between contexts run one way, and domain code is
 * pure. Asserted over the source because TypeScript has no idea which folder an import may come from. Tests are left out:
 * one that opens a real document and writes a real file uses the whole editor.
 *
 * A failure names the importing file and what it reached. Fix the import, or, when a new dependency really is the right
 * call, change `ALLOWED_EDGES` and say why.
 */
describe('context boundaries', () => {
  it('finds the sources to check, and the imports between them', () => {
    expect(sources.length).toBeGreaterThanOrEqual(100);
    expect(crossContext.length).toBeGreaterThanOrEqual(100);
    const reached = new Set(crossContext.filter(edge => contextOf(edge.from) === 'search').map(edge => contextOf(edge.to)));
    expect([...reached].sort()).toEqual(['document', 'markup', 'redaction', 'workspace']);
  });

  it('knows every context', () => {
    expect(unique(sources.map(file => contextOf(rel(file))))).toEqual(Object.keys(ALLOWED_EDGES).sort());
  });

  it('reaches another context only through its index or its rules', () => {
    expect(unique(crossContext.filter(edge => !isPublicSurface(edge)).map(arrow))).toEqual([]);
  });

  it('follows the direction that is allowed, and that has no way round', () => {
    expect(unique(crossContext.filter(edge => !ALLOWED_EDGES[contextOf(edge.from)]?.includes(contextOf(edge.to))).map(arrow))).toEqual([]);
    expect(findCycle(ALLOWED_EDGES)).toBeUndefined();
  });

  it('lists no direction that nothing takes', () => {
    const taken = new Set(crossContext.map(({ from, to }) => `${contextOf(from)} -> ${contextOf(to)}`));
    expect(
      Object.entries(ALLOWED_EDGES)
        .flatMap(([from, tos]) => tos.map(to => `${from} -> ${to}`))
        .filter(edge => !taken.has(edge)),
    ).toEqual([]);
  });

  it('keeps the rules pure', () => {
    const rules = sources.filter(file => layerOf(rel(file)) === 'domain');
    expect(
      unique(
        edgesOf(rules)
          .filter(edge => layerOf(edge.to) !== 'domain' && !DECLARED.includes(edge.to))
          .map(arrow),
      ),
    ).toEqual([]);
    expect(
      unique(
        rules.flatMap(file =>
          specifiersOf(file)
            .filter(name => !name.startsWith('.') && !DOMAIN_PACKAGES.includes(name))
            .map(name => `${rel(file)} -> ${name}`),
        ),
      ),
    ).toEqual([]);
    expect(
      rules
        .filter(file =>
          /\b(document|window|localStorage|sessionStorage|fetch)\s*[.(]/.test(readFileSync(file, 'utf8').replace(/\/\*[\s\S]*?\*\/|\/\/.*$/gm, '')),
        )
        .map(rel),
    ).toEqual([]);
  });

  it('keeps each layer from the ones above it', () => {
    const own = imports.filter(edge => contextOf(edge.from) === contextOf(edge.to));
    expect(unique(own.filter(edge => ABOVE[layerOf(edge.from)]?.includes(layerOf(edge.to))).map(arrow))).toEqual(DECIDED.toSorted());
  });

  it('lets nothing central name a context, but the list of them', () => {
    const outside = walk(join(MODULES, '..')).filter(file => isSource(file) && rel(file).startsWith('..') && !rel(file).startsWith('../test/'));
    const named = edgesOf(outside).filter(edge => !edge.to.startsWith('..'));
    expect(unique(named.map(arrow))).toEqual([
      '../EditorApp.tsx -> all.ts',
      '../EditorApp.tsx -> workspace/index.ts',
      '../EditorApp.tsx -> workspace/presentation/Editor.tsx',
    ]);
  });
});
