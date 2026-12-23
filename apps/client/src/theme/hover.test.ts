////////////////////////////////////////////////////////////////////////////////??PACKAGES
import { readFileSync, readdirSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import postcss from 'postcss';
////////////////////////////////////////////////////////////////////////////////////////??

const CLIENT = join(__dirname, '../..');

const walk = (dir: string): string[] =>
  readdirSync(dir, { withFileTypes: true }).flatMap(entry => {
    const full = join(dir, entry.name);
    return entry.isDirectory() ? walk(full) : entry.name.endsWith('.css') ? [full] : [];
  });

/** Every `@mixin hover` that stands around a rule and not inside one, by its line. */
const loose = (css: string): number[] => {
  const lines: number[] = [];
  postcss.parse(css).walkAtRules('mixin', rule => {
    if (rule.params === 'hover' && rule.parent?.type !== 'rule') lines.push(rule.source?.start?.line ?? 0);
  });
  return lines;
};

/**
 * Mantine's `@mixin hover` means the rule it is written in. Around a rule it compiles to `:hover .link`, and the pointer
 * anywhere on the page then lights every link at once. Nothing warns of it, and a test of the markup cannot see it.
 */
describe('hover styles', () => {
  it('are told apart by where the mixin stands', () => {
    expect(loose('.a { @mixin hover { color: red; } }')).toEqual([]);
    expect(loose('@media print {\n@mixin hover { .a { color: red; } } }\n@mixin hover { .a { color: red; } }')).toEqual([2, 3]);
  });

  it('belong to the thing hovered, in every stylesheet', () => {
    const files = [join(CLIENT, 'src'), join(CLIENT, 'app')].flatMap(walk);

    expect(files.filter(file => readFileSync(file, 'utf8').includes('@mixin hover')).length).toBeGreaterThan(3);
    expect(files.flatMap(file => loose(readFileSync(file, 'utf8')).map(line => `${relative(CLIENT, file).split(sep).join('/')}:${line}`))).toEqual([]);
  });
});
