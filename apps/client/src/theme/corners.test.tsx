////////////////////////////////////////////////////////////////////////////////??PACKAGES
import { readFileSync, readdirSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import {
  ActionIcon,
  Alert,
  Button,
  Checkbox,
  CloseButton,
  Loader,
  NativeSelect,
  NumberInput,
  Paper,
  PasswordInput,
  SegmentedControl,
  Slider,
  Textarea,
  TextInput,
  Tooltip,
} from '@mantine/core';
////////////////////////////////////////////////////////////////////////////////////??TEST
import { renderApp } from '../test/harness';
////////////////////////////////////////////////////////////////////////////////////?THEME
import { cssVariablesResolver } from './cssVariables';
import { theme } from './theme';
import { CORNER, RADIUS } from './tokens';
////////////////////////////////////////////////////////////////////////////////////////??

/**
 * The corners guard (ADR-0009): every rounded rectangle has Apple's continuous corner, drawn as
 * `corner-shape: superellipse(1.4)` with its radius grown by 1.25 where the browser draws it, and every circle or
 * capsule stays round. corners.css draws the shape on every element at no specificity and raises the scale under
 * `@supports`; theme.ts multiplies Mantine's radii by it; a radius written by hand reads the scale, or is a circle or a
 * pill and says `corner-shape: round` beside it. jsdom draws nothing, so how the corners look is checked in a browser;
 * this holds the rules those checks rest on.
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

const CORNERS = join(__dirname, 'corners.css');

const nameOf = (file: string) => relative(ROOT, file).split(sep).join('/');

const stripComments = (css: string) => css.replace(/\/\*[\s\S]*?\*\//g, '');

type Rule = { selector: string; within: string[]; declarations: Map<string, string> };

/** Every rule in a stylesheet with its own declarations and the blocks it sits in, nested rules apart. */
const rules = (css: string): Rule[] => {
  const found: Rule[] = [];
  const open: Rule[] = [];
  let statement = '';
  const declare = () => {
    const match = /^([\w-]+)\s*:\s*([\s\S]+)$/.exec(statement.trim());
    if (match && open.length) open[open.length - 1].declarations.set(match[1], match[2].trim());
    statement = '';
  };
  for (const char of stripComments(css)) {
    if (char === '{') {
      open.push({ selector: statement.trim().replace(/\s+/g, ' '), within: open.map(rule => rule.selector), declarations: new Map() });
      statement = '';
    } else if (char === '}') {
      declare();
      const rule = open.pop();
      if (rule?.declarations.size) found.push(rule);
    } else if (char === ';') {
      declare();
    } else {
      statement += char;
    }
  }
  return found;
};

/** A radius that reads the scale: one of Mantine's, which theme.ts multiplies, or a length times the scale. */
const SCALED = /var\(--mantine-radius-|var\(--pdf-corner-scale/;

/** A circle's or a pill's radius. */
const ROUND = /^(?:50%|999px|9999px)$/;

/** No corner at all. */
const SQUARE = /^(?:0|0px|none)$/;

/** What is wrong with one rule's corners, if anything. */
const cornerProblems = (rule: Rule): string[] => {
  const shape = rule.declarations.get('corner-shape');
  const problems: string[] = [];
  if (shape !== undefined && shape !== 'round' && shape !== 'inherit') problems.push(`${rule.selector}: corner-shape: ${shape} outside corners.css`);
  for (const [property, radius] of rule.declarations) {
    if (!/^border(?:-[a-z]+)*-radius$/.test(property) || SQUARE.test(radius)) continue;
    if (ROUND.test(radius)) {
      if (shape !== 'round') problems.push(`${rule.selector}: a circle or a pill (${radius}) without corner-shape: round`);
    } else if (radius === 'inherit') {
      if (shape !== 'inherit' && !/::(?:before|after)$/.test(rule.selector))
        problems.push(`${rule.selector}: a radius taken from its parent without its shape`);
    } else if (!SCALED.test(radius)) {
      problems.push(`${rule.selector}: a radius (${radius}) that does not grow with the scale`);
    }
  }
  return problems;
};

/** The selector of corners.css's round list. */
const roundList = () => rules(readFileSync(CORNERS, 'utf8')).find(rule => rule.declarations.get('corner-shape') === 'round')?.selector ?? '';

describe('corners', () => {
  it('finds a corner that does not grow, a circle or a pill drawn as a superellipse, and any other shape', () => {
    const check = (css: string) => rules(css).flatMap(cornerProblems);

    expect(check('.a { border-radius: var(--mantine-radius-md); } .b { border-radius: calc(8px * var(--pdf-corner-scale)); }')).toEqual([]);
    expect(check('.a { border-radius: 50%; corner-shape: round; } .b { border-radius: 999px; corner-shape: round; } .c { border-radius: 0; }')).toEqual([]);
    expect(check('.a { border-radius: inherit; corner-shape: inherit; } .b::after { border-radius: inherit; }')).toEqual([]);
    expect(check('.a { border-radius: 8px; }')).toEqual(['.a: a radius (8px) that does not grow with the scale']);
    expect(check('.a { border-start-end-radius: 8px; }')).toEqual(['.a: a radius (8px) that does not grow with the scale']);
    expect(check('.a { border-radius: 50%; }')).toEqual(['.a: a circle or a pill (50%) without corner-shape: round']);
    expect(check('.a { border-radius: inherit; }')).toEqual(['.a: a radius taken from its parent without its shape']);
    expect(check('.a { border-radius: var(--mantine-radius-md); corner-shape: squircle; }')).toEqual(['.a: corner-shape: squircle outside corners.css']);
    expect(check('@media print { .a { border-radius: 6px; } }')).toHaveLength(1);
  });

  it('grows every hand-written radius with the scale, keeps every circle and pill round, and names no other shape', () => {
    const problems = STYLESHEETS.filter(file => file !== CORNERS).flatMap(file =>
      rules(readFileSync(file, 'utf8'))
        .flatMap(cornerProblems)
        .map(line => `${nameOf(file)}: ${line}`),
    );

    expect(STYLESHEETS.length).toBeGreaterThan(10);
    expect(problems).toEqual([]);
  });

  it("draws every element with the token's shape at no specificity, and a pseudo-element with its element's", () => {
    const css = rules(readFileSync(CORNERS, 'utf8'));
    const shapeOf = (selector: string) => css.find(rule => rule.selector === selector)?.declarations.get('corner-shape');

    expect(CORNER).toEqual({ shape: 'superellipse(1.4)', scale: 1.25 });
    expect(shapeOf(':where(:root body *)')).toBe(CORNER.shape);
    expect(shapeOf(':where(:root body *)::before, :where(:root body *)::after')).toBe('inherit');
    expect(roundList()).toMatch(/^:where\(:root\) :where\(/);
    // No `squircle` is left in any stylesheet, the keyword or the old scale's variable.
    expect(STYLESHEETS.filter(file => /squircle/.test(stripComments(readFileSync(file, 'utf8')))).map(nameOf)).toEqual([]);
  });

  it('raises the scale to the token only where the browser draws the shape, and declares it in corners.css alone', () => {
    const scales = (file: string) => rules(readFileSync(file, 'utf8')).filter(rule => rule.declarations.has('--pdf-corner-scale'));
    const declared = scales(CORNERS).map(rule => [...rule.within, rule.selector, rule.declarations.get('--pdf-corner-scale')]);
    const { variables, light, dark } = cssVariablesResolver(theme as never);

    expect(declared).toEqual([
      [':root', '1'],
      [`@supports (corner-shape: ${CORNER.shape})`, ':root', String(CORNER.scale)],
    ]);
    expect(STYLESHEETS.filter(file => file !== CORNERS && scales(file).length).map(nameOf)).toEqual([]);
    // Mantine writes the resolver's `:root` after the stylesheets, so a 1 there would win over the raise.
    for (const block of [variables, light, dark]) {
      expect(Object.keys(block).filter(name => /corner|squircle/.test(name))).toEqual([]);
    }
  });

  it("multiplies every one of Mantine's radii by the scale", () => {
    for (const step of ['xs', 'sm', 'md', 'lg', 'xl'] as const) {
      expect(theme.radius?.[step]).toBe(`calc(${RADIUS[step]}px * var(--pdf-corner-scale, 1))`);
    }
    expect(theme.defaultRadius).toBe('xl');
  });

  it("keeps Mantine's pills and circles round, and leaves its rounded rectangles to the continuous corner", () => {
    const { container } = renderApp(
      <>
        <Button>Save</Button>
        <Button radius="md">Boxed</Button>
        <ActionIcon aria-label="Copy">+</ActionIcon>
        <ActionIcon aria-label="Square" radius="sm">
          +
        </ActionIcon>
        <TextInput label="Name" />
        <PasswordInput label="Password" />
        <NumberInput label="Width" />
        <NativeSelect label="Format" data={['A4']} />
        <Textarea label="Note" radius="md" />
        <Slider aria-label="Zoom" />
        <SegmentedControl data={['Light', 'Dark']} />
        <Checkbox label="Flatten the form" />
        <Tooltip label="Copy" opened>
          <span>one line</span>
        </Tooltip>
        <Tooltip label="A summary of several lines" multiline opened>
          <span>several lines</span>
        </Tooltip>
        <CloseButton aria-label="Close" />
        <Loader aria-label="Loading" />
        <Paper>Paper</Paper>
        <Alert>Alert</Alert>
      </>,
    );
    const round = roundList().replace(/^:where\(:root\) /, '');
    const isRound = (selector: string) => [...container.ownerDocument.querySelectorAll<HTMLElement>(selector)].map(element => element.matches(round));

    // Pills and circles: the theme's default radius is xl, the pill step.
    expect(isRound('.mantine-Button-root')).toEqual([true, false]);
    expect(isRound('.mantine-ActionIcon-root:is([aria-label="Copy"], [aria-label="Square"])')).toEqual([true, false]);
    // The eye that shows a password is an icon button of its own, inside a pill.
    expect(isRound('.mantine-PasswordInput-visibilityToggle')).toEqual([true]);
    expect(isRound('.mantine-Input-input')).toEqual([true, true, true, true, false]);
    expect(isRound('.mantine-Input-section').every(Boolean)).toBe(true);
    for (const selector of [
      '.mantine-Slider-track, .mantine-Slider-thumb',
      '.mantine-SegmentedControl-root',
      '.mantine-SegmentedControl-indicator, .mantine-SegmentedControl-label',
      '.mantine-CloseButton-root',
      '.mantine-Loader-root, .mantine-Loader-root *',
    ]) {
      expect(isRound(selector).length, selector).toBeGreaterThan(0);
      expect(isRound(selector).every(Boolean), selector).toBe(true);
    }
    // A tooltip of one line is a capsule; one of several lines is a rounded rectangle.
    expect(isRound('.mantine-Tooltip-tooltip')).toEqual([true, false]);
    // Rounded rectangles: papers, alerts, fields of several lines, and a checkbox, since a round one is a radio.
    for (const selector of ['.mantine-Paper-root', '.mantine-Alert-root', 'textarea', '.mantine-Checkbox-input']) {
      expect(isRound(selector).length, selector).toBeGreaterThan(0);
      expect(isRound(selector).some(Boolean), selector).toBe(false);
    }
  });
});
