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

/** The columns that scroll and do not say that what is in them keeps its height. */
const squashing = (css: string): string[] => {
  const columns: string[] = [];
  const kept = new Set<string>();
  postcss.parse(css).walkRules(rule => {
    const has = (prop: RegExp, value: RegExp): boolean => rule.some(node => node.type === 'decl' && prop.test(node.prop) && value.test(node.value));
    if (has(/^flex-direction$/, /^column$/) && has(/^overflow(-y)?$/, /auto|scroll/)) columns.push(rule.selector);
    const [, column] = /^:where\((.+) > \*\)$/.exec(rule.selector) ?? [];
    if (column && has(/^flex$/, /^none$/)) kept.add(column);
  });
  return columns.filter(column => !kept.has(column));
};

/** What scrolls and is not the frame that things in it are placed by. */
const unframed = (css: string): string[] => {
  const scrolling = new Set<string>();
  const framed = new Set<string>();
  postcss.parse(css).walkRules(rule => {
    rule.each(node => {
      if (node.type !== 'decl') return;
      if (/^overflow(-[xy])?$/.test(node.prop) && /auto|scroll/.test(node.value)) scrolling.add(rule.selector);
      if (node.prop === 'position' && node.value !== 'static') framed.add(rule.selector);
    });
  });
  return [...scrolling].filter(selector => !framed.has(selector));
};

const everywhere = (find: (css: string) => string[]): string[] =>
  [join(CLIENT, 'src'), join(CLIENT, 'app')]
    .flatMap(walk)
    .flatMap(file => find(readFileSync(file, 'utf8')).map(one => `${relative(CLIENT, file).split(sep).join('/')} ${one}`));

/**
 * In a flex column that is full, whatever cuts off its own overflow is made lower before anything scrolls, down to
 * nothing. A warning in a dialog was a strip of 20 pixels that way, and neither a test of the markup nor the types see it.
 */
describe('a column that scrolls', () => {
  it('is known by its rule', () => {
    const column = '.a { flex-direction: column; overflow-y: auto; }';
    expect(squashing(column)).toEqual(['.a']);
    expect(squashing(`${column} :where(.a > *) { flex: none; }`)).toEqual([]);
    expect(squashing('.a { flex-direction: column; } .b { overflow: auto; }')).toEqual([]);
  });

  it('keeps what is in it as high as it is, in every stylesheet', () => {
    expect(everywhere(squashing)).toEqual([]);
  });
});

/**
 * A label that only a screen reader hears is placed out of the flow. Where what scrolls is no frame for it, it stands where
 * it would be without scrolling, under the window, and the whole editor could be scrolled by that much.
 */
describe('whatever scrolls', () => {
  it('is known by its rule', () => {
    expect(unframed('.a { overflow: hidden auto; } .b { overflow-x: scroll; position: sticky; } .c { overflow: hidden; }')).toEqual(['.a']);
    expect(unframed('.a { overflow: auto; } .a { position: relative; }')).toEqual([]);
  });

  it('is the frame of what is in it, in every stylesheet', () => {
    expect(everywhere(unframed)).toEqual([]);
  });
});
