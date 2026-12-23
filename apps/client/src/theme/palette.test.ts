////////////////////////////////////////////////////////////////////////////////??PACKAGES
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
////////////////////////////////////////////////////////////////////////////////////////??

/**
 * The palette guard (ADR-0009). What is on the screen names its colours by what they mean (brand, accent, positive,
 * negative, warning) or uses the greys; Mantine's own hues never appear, as a prop, a literal or a CSS variable, and
 * nothing writes a colour of its own: a value that is not in `packages/tokens` has not been checked for contrast in both
 * schemes. A colour that is put into a document belongs to its tool, in the tool's domain, and is not looked for here.
 */

const SRC = join(__dirname, '..');
const ROOT = join(SRC, '..');
const SCANNED = [
  join(SRC, 'components'),
  join(ROOT, 'app'),
  ...readdirSync(join(SRC, 'modules'), { withFileTypes: true }).flatMap(entry => {
    const presentation = join(SRC, 'modules', entry.name, 'presentation');
    return entry.isDirectory() && existsSync(presentation) ? [presentation] : [];
  }),
];

const HUES = ['red', 'orange', 'yellow', 'teal', 'indigo', 'blue', 'green', 'cyan', 'grape', 'violet', 'pink', 'lime'];

const RULES = [
  { name: 'a hue as a string', pattern: new RegExp(`['"\`](?:${HUES.join('|')})(?:\\.\\d)?['"\`]`, 'g') },
  { name: 'a hue as a CSS variable', pattern: new RegExp(`--mantine-color-(?:${HUES.join('|')})-`, 'g') },
  { name: 'a colour of its own', pattern: /(?:color|background|border|fill|stroke|shadow)[\w-]*\s*:[^;]*(?:#[0-9a-f]{3,8}\b|\b(?:rgba?|hsla?|oklch)\()/gi },
];

const walk = (dir: string): string[] =>
  readdirSync(dir, { withFileTypes: true }).flatMap(entry => {
    const full = join(dir, entry.name);
    if (entry.isDirectory()) return walk(full);
    return /\.(tsx?|css)$/.test(entry.name) && !/\.test\.tsx?$/.test(entry.name) ? [full] : [];
  });

const findings = (): string[] =>
  SCANNED.flatMap(walk).flatMap(file => {
    const name = relative(ROOT, file).split(sep).join('/');
    return readFileSync(file, 'utf8')
      .split('\n')
      .flatMap((line, index) => RULES.filter(rule => line.match(rule.pattern)).map(rule => `${name}:${index + 1} uses ${rule.name}: ${line.trim()}`));
  });

it('keeps Mantine’s own hues and untested colours out of the components and the pages', () => {
  expect(SCANNED.flatMap(walk).length).toBeGreaterThan(SCANNED.length);
  expect(findings()).toEqual([]);
});

it('would catch a hue, however it is written, and a colour of its own', () => {
  const line = `<Badge color="teal">Open</Badge> var(--mantine-color-red-6) color: 'orange.8'; background: #ff0000;`;
  expect(RULES.map(rule => line.match(rule.pattern)?.length ?? 0)).toEqual([2, 1, 1]);
});
