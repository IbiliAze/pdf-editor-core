////////////////////////////////////////////////////////////////////////////////??PACKAGES
import { readFileSync, readdirSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
////////////////////////////////////////////////////////////////////////////////////////??

/**
 * The motion guard: nothing moves for a reader who asked for reduced motion. Every stylesheet here starts an animation or
 * a transition only inside `prefers-reduced-motion: no-preference`, and global.css stops whatever Mantine's own
 * stylesheets would still run. jsdom runs no CSS, so this holds the rule and not the picture.
 */

const SRC = join(__dirname, '..');
const ROOT = join(SRC, '..');

const walk = (dir: string): string[] =>
  readdirSync(dir, { withFileTypes: true }).flatMap(entry => {
    const full = join(dir, entry.name);
    if (entry.isDirectory()) return walk(full);
    return entry.name.endsWith('.css') ? [full] : [];
  });

const STYLESHEETS = [SRC, join(ROOT, 'app')].flatMap(walk);

const GATE = /prefers-reduced-motion:\s*no-preference/;

/** Starts motion: an animation or a transition that is not `none`, or the steps of one. */
const STARTS_MOTION = /^(?:@keyframes\b|(?:animation|animation-name|transition|transition-property)\s*:(?!\s*none\b))/;

/**
 * What in a stylesheet starts motion outside the gate. Walks the text once, keeping the blocks it is inside: a rule's
 * selector, an at-rule's condition, a mixin's name.
 */
const ungated = (css: string): string[] => {
  const text = css.replace(/\/\*[\s\S]*?\*\//g, '');
  const found: string[] = [];
  const blocks: string[] = [];
  let statement = '';
  const check = () => {
    const line = statement.trim();
    if (STARTS_MOTION.test(line) && !blocks.some(block => GATE.test(block))) found.push(line.replace(/\s+/g, ' '));
  };

  for (const char of text) {
    if (char === '{') {
      check();
      blocks.push(statement.trim());
      statement = '';
    } else if (char === '}') {
      check();
      blocks.pop();
      statement = '';
    } else if (char === ';') {
      check();
      statement = '';
    } else {
      statement += char;
    }
  }
  return found;
};

describe('motion', () => {
  it('finds what starts motion outside the gate, and passes what is inside it or stops it', () => {
    expect(ungated('.a { transition: opacity 1s; }')).toEqual(['transition: opacity 1s']);
    expect(ungated('.a { animation: spin 1s infinite }')).toEqual(['animation: spin 1s infinite']);
    expect(ungated('@keyframes spin { to { rotate: 1turn; } }')).toEqual(['@keyframes spin']);
    expect(ungated('/* transition: all 1s; */ .a { transition: none; animation: none !important; color: red; }')).toEqual([]);
    expect(ungated('@media (prefers-reduced-motion: no-preference) { .a { transition: opacity 1s; } @keyframes spin { to { rotate: 1turn; } } }')).toEqual([]);
    expect(ungated('@media (prefers-reduced-motion: reduce) { .a { transition: opacity 1s; } }')).toEqual(['transition: opacity 1s']);
  });

  it('starts every animation and transition only for a reader who has not asked for less of it', () => {
    const outside = STYLESHEETS.flatMap(file => ungated(readFileSync(file, 'utf8')).map(line => `${relative(ROOT, file).split(sep).join('/')}: ${line}`));

    expect(STYLESHEETS.length).toBeGreaterThan(3);
    expect(outside).toEqual([]);
  });

  it('stops every transition and animation under reduced motion, the net under what Mantine leaves running', () => {
    const css = readFileSync(join(__dirname, 'global.css'), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');

    expect(css).toMatch(
      /@media \(prefers-reduced-motion: reduce\) \{\s*\*,\s*\*::before,\s*\*::after \{\s*transition: none !important;\s*animation: none !important;\s*\}\s*\}/,
    );
  });
});
