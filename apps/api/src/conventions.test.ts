////////////////////////////////////////////////////////////////////////////////??PACKAGES
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join, relative, resolve, sep } from 'node:path';
////////////////////////////////////////////////////////////////////////////////////////??

const REPO = resolve(__dirname, '../../..');

/** Where each banner order applies, and the order. Labels sharing a rank are alternatives. */
const AREAS = [
  {
    roots: ['apps/api/src', 'apps/api/test'],
    order: [['PACKAGES'], ['CONFIG'], ['DB'], ['INFRA'], ['PRESENTATION'], ['SUPPORT'], ['SHARED'], ['ERRORS'], ['TOKENS'], ['TYPES'], ['PORTS'], ['USE-CASES'], ['DOMAIN']],
  },
  {
    roots: ['apps/client/src', 'apps/client/app', 'apps/client/scripts', 'apps/site/src', 'apps/site/app'],
    order: [['PACKAGES'], ['TEST'], ['STORE'], ['SERVER'], ['SOCKETS'], ['CONTEXTS'], ['USE-CASES'], ['DOMAIN'], ['INFRA'], ['HOOKS'], ['TYPES'], ['UTILS'], ['FACTORIES'], ['THEME'], ['STYLES'], ['COMPONENTS']],
  },
  {
    roots: ['packages/contracts/src', 'packages/tokens/src'],
    order: [['PACKAGES'], ['TYPES'], ['SCHEMAS', 'DOMAIN', 'UTILS']],
  },
] as const;

const SKIP = new Set(['node_modules', 'dist', '.next', 'coverage', 'migrations']);

const walk = (dir: string): string[] =>
  existsSync(dir)
    ? readdirSync(dir, { withFileTypes: true }).flatMap(entry => {
        if (SKIP.has(entry.name)) return [];
        const full = join(dir, entry.name);
        return entry.isDirectory() ? walk(full) : /\.tsx?$/.test(entry.name) ? [full] : [];
      })
    : [];

const BANNER_WIDTH = 90;
const isBanner = (line: string): boolean => line.startsWith('////');

/** What is wrong with one banner line, if anything: its width, its question marks, or its label. */
const bannerProblem = (line: string): string | undefined => {
  if (line.length !== BANNER_WIDTH) return `is ${line.length} characters, not ${BANNER_WIDTH}`;
  const match = /^\/+(\?\??)([A-Z-]*)$/.exec(line);
  if (!match) return 'is not slashes, question marks and an upper-case label';
  const [, marks = '', label = ''] = match;
  const expected = label.length % 2 === 1 ? '?' : '??';
  return marks === expected ? undefined : `has ${marks.length} question mark(s) before a ${label.length}-letter label`;
};

const labelOf = (line: string): string => line.replace(/^\/+\?+/, '');

interface Finding {
  file: string;
  problem: string;
}

const check = (file: string, order: ReadonlyArray<ReadonlyArray<string>>): Finding[] => {
  const name = relative(REPO, file).split(sep).join('/');
  const lines = readFileSync(file, 'utf8').split('\n');
  const findings: Finding[] = [];
  const report = (problem: string) => findings.push({ file: name, problem });

  lines.forEach((line, index) => {
    if (/^\/\/#[A-Z-]*$/.test(line)) report(`line ${index + 1} is an unexpanded banner marker`);
    if (!isBanner(line)) return;
    const problem = bannerProblem(line);
    if (problem) report(`line ${index + 1} ${problem}`);
  });

  const banners = lines.filter(isBanner).map(labelOf);
  const firstImport = lines.findIndex(line => line.startsWith('import '));
  if (firstImport >= 0 && !lines.slice(0, firstImport).some(isBanner)) report('has imports without a banner above them');
  if (banners.length === 0) return findings;
  if (banners.at(-1) !== '') report('does not close its imports with the 88-slash line');

  const ranks = banners.slice(0, -1).map(label => order.findIndex(rank => rank.includes(label)));
  banners.slice(0, -1).forEach((label, i) => {
    if (ranks[i] === -1) report(`uses the banner ${label}, which this area does not have`);
  });
  for (let i = 1; i < ranks.length; i++) {
    if ((ranks[i] ?? -1) <= (ranks[i - 1] ?? -1)) report(`puts ${banners[i]} after ${banners[i - 1]}`);
  }
  return findings;
};

/**
 * Every file's leading imports sit under slash banners that Better Comments highlights: exactly 90 characters each,
 * slashes then `?` (odd-length label) or `??` (even-length label) then the label, closed by 88 slashes and `??`, in the
 * area's order. AGENTS.md has the orders.
 */
describe('import banners', () => {
  const files = AREAS.flatMap(area => area.roots.flatMap(root => walk(join(REPO, root)).map(file => ({ file, order: area.order }))));

  it('finds the files to check', () => {
    expect(files.length).toBeGreaterThan(20);
  });

  it('are the right width, shape and order in every file', () => {
    expect(files.flatMap(({ file, order }) => check(file, order))).toEqual([]);
  });
});
