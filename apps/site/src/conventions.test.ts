////////////////////////////////////////////////////////////////////////////////??PACKAGES
import { readdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { CORNER } from '@pdf-editor/tokens';
////////////////////////////////////////////////////////////////////////////////////??TEST
import { codeOf as codeIn, shippedFiles } from './test/sources';
////////////////////////////////////////////////////////////////////////////////////?THEME
import { siteCss } from './theme/cssVariables';
////////////////////////////////////////////////////////////////////////////////////////??

/**
 * How the site is written, held for every file of it. A stylesheet's values are the design's variables, and nothing in one
 * is wider than a phone. No page needs a server, and the browser is given no more code than it runs. The order of the
 * imports is the repository's own check (`apps/api/src/conventions.test.ts`).
 */
const SITE = join(__dirname, '..');

const codeOf = (name: string): string => codeIn(join('site', name));

const GLOBAL = 'src/styles/global.css';
const STYLESHEETS = ['src', 'app'].flatMap(folder =>
  readdirSync(join(SITE, folder), { recursive: true, encoding: 'utf8' })
    .filter(name => name.endsWith('.css'))
    .map(name => join(folder, name)),
);
const MODULES = STYLESHEETS.filter(name => name !== GLOBAL);
const SOURCES = shippedFiles('site/src', 'site/app').map(name => name.replace(/^site\//, ''));

interface Rule {
  file: string;
  /** The media query the rule is in, or nothing. */
  media: string;
  selector: string;
  declarations: Array<{ property: string; value: string }>;
}

const folded = (text: string): string => text.replace(/\s+/g, ' ').trim();

/** A stylesheet's rules, one after another. It knows one level of at-rules, which is all the site has. */
const rulesOf = (file: string, css: string): Rule[] => {
  const rules: Rule[] = [];
  let media = '';
  for (const [, selector, body = '', query = ''] of css.matchAll(/([^{}]+)\{([^{}]*)\}|([^{}]+)\{|\}/g)) {
    if (!selector) {
      media = folded(query.replace('@media', ''));
      continue;
    }
    const declarations = body
      .split(';')
      .filter(line => line.includes(':'))
      .map(line => {
        const at = line.indexOf(':');
        return { property: line.slice(0, at).trim(), value: folded(line.slice(at + 1)) };
      });
    rules.push({ file, media, selector: folded(selector), declarations });
  }
  return rules;
};

const RULES = STYLESHEETS.flatMap(file => rulesOf(file, codeOf(file)));

const declared = (test: (property: string, value: string) => boolean, rules = RULES): string[] =>
  rules.flatMap(({ file, selector, declarations }) =>
    declarations.filter(({ property, value }) => test(property, value)).map(({ property, value }) => `${file} ${selector} { ${property}: ${value} }`),
  );

/** What a property may be given, where the design has a variable for it. The first that names the property counts. */
const FROM_THE_DESIGN: ReadonlyArray<[property: RegExp, value: RegExp]> = [
  [/radius$/, /^var\(--pdf-radius-\w+\)$/],
  // The page's two lights, and what lies over the colour of a card and of the header: its glints and its sheen.
  [/^background-image$/, /^var\(--pdf-(?:lights|card-light|bar-light)\)$/],
  [/color$|^(?:background|fill|stroke)$/, /^(?:var\(--pdf-[\w-]+\)|transparent|currentColor|inherit|none)$/],
  [
    /^(?:border|outline)(?:-(?:top|right|bottom|left|inline|block)(?:-(?:start|end))?)?$/,
    /^(?:0|none|\dpx (?:solid|dashed) (?:var\(--pdf-[\w-]+\)|transparent))$/,
  ],
  [/shadow$/, /^(?:var\(--pdf-shadow-\w+\)|none)$/],
  [/^filter$/, /^drop-shadow\(var\(--pdf-shadow-\w+\)\)$/],
  [/^font-size$/, /^(?:var\(--pdf-size-\w+\)|calc\(var\(--pdf-size-\w+\) \* [\d.]+\))$/],
  [/^font-weight$/, /^var\(--pdf-weight-\w+\)$/],
  [/^font-family$/, /^var\(--pdf-font-\w+\)$/],
  [/^font$/, /^inherit$/],
  // A line on its own, and the headline, which is set closer than any other text.
  [/^line-height$/, /^(?:var\(--pdf-line-\w+\)|1|1\.1)$/],
  [/^transition$/, /^(?:[\w-]+ var\(--pdf-dur-\w+\) var\(--pdf-ease-\w+\)(?:, |$))+$/],
];

/** A colour or a time, wherever else it is written. */
const LITERAL = /#[\da-f]{3,8}\b|\b(?:rgba?|hsla?|hwb|lab|lch|oklab|oklch|color|color-mix|[\w-]+-gradient)\(|\d(?:ms|s)\b/i;

const isFromTheDesign = (property: string, value: string): boolean => {
  const [, allowed] = FROM_THE_DESIGN.find(([name]) => name.test(property)) ?? [];
  return allowed ? allowed.test(value) : !LITERAL.test(value);
};

describe('the stylesheets', () => {
  it('are all found', () => {
    expect(MODULES.length).toBeGreaterThan(10);
    expect(RULES.length).toBeGreaterThan(100);
  });

  it('take every colour, size, radius, shadow, weight, font and time from the design’s variables', () => {
    // The one exception makes every transition as good as instant for a reader who asked for less motion.
    expect(declared((property, value) => !isFromTheDesign(property, value))).toEqual([
      `${GLOBAL} *, *::before, *::after { transition-duration: 0.01ms !important }`,
    ]);
  });

  it('use every variable that there is, and none that there is not', () => {
    // The typeface's own is written by Next, which names the file it made of it.
    const written = new Set([...siteCss().matchAll(/(--[\w-]+):/g)].map(([, name]) => name)).add('--font-eight-mile-sans');
    const read = new Set([...STYLESHEETS, ...SOURCES].flatMap(name => [...codeOf(name).matchAll(/var\((--[\w-]+)/g)].map(([, variable]) => variable)));
    expect([...read].filter(name => !written.has(name))).toEqual([]);
    expect([...written].filter(name => !read.has(name))).toEqual([]);
  });

  // Less transparency and more contrast change the variables, and no stylesheet (`cssVariables.test.ts`).
  it('change at few widths, and for a reader who has asked for less motion or has no scripts', () => {
    expect(new Set(RULES.map(({ media }) => media).filter(Boolean))).toEqual(
      new Set([
        '(max-width: 22rem)',
        '(max-width: 26rem)',
        '(min-width: 40rem)',
        '(min-width: 64rem)',
        '(prefers-reduced-motion: reduce)',
        '(scripting: none)',
      ]),
    );
  });

  // ADR-0009. The variables grow every radius to go with the shape, and only where the browser draws it.
  it('give every corner Apple’s curve, and leave a pill round', () => {
    const shapes = declared(
      property => property === 'corner-shape',
      RULES.filter(({ file }) => file === GLOBAL),
    );
    expect(shapes).toContain(`${GLOBAL} :where(:root body *) { corner-shape: ${CORNER.shape} }`);
    expect(shapes).toContain(`${GLOBAL} :where(:root body *)::before, :where(:root body *)::after { corner-shape: inherit }`);
    const saysOf = ({ declarations }: Rule, property: string) => declarations.find(declaration => declaration.property === property)?.value;
    const isPill = (rule: Rule) => saysOf(rule, 'border-radius') === 'var(--pdf-radius-pill)';
    expect(RULES.filter(isPill).length).toBeGreaterThan(4);
    expect(RULES.filter(rule => isPill(rule) !== (saysOf(rule, 'corner-shape') === 'round')).map(({ file, selector }) => `${file} ${selector}`)).toEqual([]);
  });

  // Only the variables know of the themes, so nothing has to be written twice.
  it('know nothing of a theme', () => {
    expect(RULES.filter(({ media, selector }) => /prefers-color-scheme/.test(media) || /\.(?:dark|light)\b|\[data-(?:theme|glass)/.test(selector))).toEqual([]);
  });
});

describe('a class', () => {
  /** The classes a stylesheet has rules for. */
  const classesIn = (file: string): Set<string> =>
    new Set(RULES.filter(rule => rule.file === file).flatMap(({ selector }) => [...selector.matchAll(/\.([a-zA-Z][\w-]*)/g)].map(([, name = '']) => name)));

  /** What a component asks of each stylesheet it imports, as `src/components/Card.module.css: card`. */
  const askedBy = (source: string): string[] =>
    [...codeOf(source).matchAll(/import (\w+) from '(\.[^']+\.module\.css)';/g)].flatMap(([, called = '', path = '']) => {
      const file = join(dirname(source), path);
      return [...codeOf(source).matchAll(new RegExp(`\\b${called}\\.(\\w+)`, 'g'))].map(([, name = '']) => `${file}: ${name}`);
    });

  // The type checker takes any name, and the tests give every name a class.
  it('that a component names is in its stylesheet, and one that is there is named', () => {
    const there = MODULES.flatMap(file => [...classesIn(file)].map(name => `${file}: ${name}`));
    expect([...new Set(SOURCES.flatMap(askedBy))].sort()).toEqual(there.sort());
  });

  it('is written out only where it is a global one, of which there are two', () => {
    const written = SOURCES.flatMap(source =>
      [...codeOf(source).matchAll(/className=(?:"([^"]*)"|\{`([^`]*)`\})/g)].flatMap(([, plain = '', template = '']) =>
        `${plain} ${template.replace(/\$\{[^}]*\}/g, ' ')}`.split(/\s+/).filter(Boolean),
      ),
    );
    expect(new Set(written)).toEqual(new Set(['container', 'skip-link']));
    expect(classesIn(GLOBAL)).toEqual(new Set(['container', 'skip-link']));
  });
});

/**
 * What makes a page wider than a phone, which then scrolls sideways as a whole. The pages themselves were measured in a
 * browser; this finds the usual causes before one is.
 */
const PHONE = 320;

/** Columns that stay within the page: every one may be narrower than what is in it. */
const SHRINKING_COLUMNS = /^(?:(?:minmax\(0, [\d.]+fr\)|repeat\(\d, minmax\(0, 1fr\)\))(?: |$))+$/;

const FITS_A_PHONE = /^(?:auto|0|fit-content|min-content|\d{1,2}%|100%)$/;

const sidewaysCauses = (rules: Rule[]): string[] => [
  ...rules
    .filter(
      ({ declarations }) =>
        declarations.some(({ property, value }) => property === 'display' && /grid/.test(value)) &&
        !declarations.some(({ property }) => property === 'grid-template-columns'),
    )
    .map(({ file, selector }) => `${file} ${selector} { display: grid } with no columns, so its one column is as wide as the widest thing in it`),
  ...declared((property, value) => property.startsWith('grid-template') && !SHRINKING_COLUMNS.test(value), rules),
  ...declared(
    (property, value) =>
      /^(?:min-)?(?:width|inline-size)$/.test(property) && !FITS_A_PHONE.test(value) && !(/^\d+px$/.test(value) && parseInt(value, 10) <= PHONE),
    rules,
  ),
  // The window's own width counts the scroll bar's, which the page does not have.
  ...declared((_property, value) => /\d(?:[sld]?vw|vi)\b/.test(value), rules),
  ...declared((property, value) => property === 'white-space' && value === 'nowrap', rules),
  ...declared((property, value) => /^margin(?:-(?:inline|left|right).*)?$/.test(property) && /-/.test(value.replace(/--pdf-[\w-]+/g, '')), rules),
];

describe('a phone', () => {
  it('is wide enough for everything', () => {
    expect(sidewaysCauses(RULES)).toEqual([
      // The few words of a button, and a name that only a screen reader reads.
      'src/components/Brand.module.css .maker { white-space: nowrap }',
      'src/components/Button.module.css .button { white-space: nowrap }',
      // The names in a table, and only from 40rem, where the longest leaves the other columns their room.
      'src/components/ReadingPage.module.css .text td code { white-space: nowrap }',
    ]);
  });

  it('breaks an address that has no space in it', () => {
    expect(declared((property, value) => property === 'overflow-wrap' && value === 'break-word')).toContain(`${GLOBAL} body { overflow-wrap: break-word }`);
  });
});

describe('the header that stays at the top of the window', () => {
  it('is the only thing that stays, over the lights behind the page, and what is jumped to stops below it', () => {
    expect(declared((property, value) => property === 'position' && /sticky|fixed/.test(value))).toEqual([
      'src/components/SiteHeader.module.css .header { position: sticky }',
      `${GLOBAL} body::before { position: fixed }`,
    ]);
    expect(declared(property => /^scroll-(?:padding|margin)/.test(property))).toEqual([
      `${GLOBAL} html { scroll-padding-top: calc(var(--pdf-topbar) + 2 * var(--pdf-gutter)) }`,
    ]);
  });
});

it('nothing moves by itself', () => {
  expect(STYLESHEETS.filter(name => /@keyframes|\banimation\b/.test(codeOf(name)))).toEqual([]);
});

describe('the source', () => {
  const importsOf = (name: string) =>
    [...codeOf(name).matchAll(/^(?:import|export)\s+(type\s)?[^'";]*?from '([^']+)'/gm)].map(([, type, from = '']) => ({ from, isType: Boolean(type) }));

  it('asks for no server: every page is written once, when the site is built', () => {
    const needsMore = /['"]use server['"]|next\/(?:headers|dynamic|script)|\bfetch\(|\bsearchParams\b(?!\.)|XMLHttpRequest|sendBeacon|WebSocket|process\.env/;
    expect(SOURCES.filter(name => needsMore.test(codeOf(name)))).toEqual([]);
  });

  /**
   * The contracts bring their schemas along, which is more code than everything else these pages run. What a module of the
   * browser's needs of them is passed down to it by a server component.
   */
  it('gives the browser four small parts, and none of the contracts with them', () => {
    const entries = SOURCES.filter(name => /^\s*'use client'/.test(codeOf(name)));
    expect([...entries].sort()).toEqual(['Arrival', 'DropZone', 'TaskNav', 'ThemeToggle'].map(name => `src/components/${name}.tsx`));
    const loaded = new Set(entries);
    for (const name of loaded) {
      for (const { from, isType } of importsOf(name)) {
        const base = join(dirname(name), from);
        const file = from.startsWith('.') && !isType && SOURCES.find(source => source === `${base}.ts` || source === `${base}.tsx`);
        if (file) loaded.add(file);
      }
    }
    expect(loaded.size).toBeGreaterThan(entries.length + 3);
    expect([...loaded].filter(name => importsOf(name).some(({ from, isType }) => from === '@pdf-editor/contracts' && !isType))).toEqual([]);
  });

  it('knows one kind of link to a page of its own, the one that fetches nothing ahead', () => {
    const goesRound = /['"]next\/link['"]|\buseRouter\b|\bprefetch\b/;
    expect(SOURCES.filter(name => goesRound.test(codeOf(name)))).toEqual(['src/components/PageLink.tsx']);
  });

  it('imports neither Mantine nor another app of the repository', () => {
    const odd = SOURCES.flatMap(name => importsOf(name).map(({ from }) => `${name}: ${from}`)).filter(line =>
      /@mantine\/|@pdf-editor\/(?!contracts$|tokens$)|\.\.\/(?:api|client)\//.test(line),
    );
    expect(odd).toEqual([]);
  });
});

describe('the checks above', () => {
  const read = (css: string): Rule[] => rulesOf('a.css', css);

  it('read a rule in a media query and out of it', () => {
    expect(read('.a { color: red; margin: 0 1px }\n@media (min-width: 40rem) {\n .b,\n .c { width: 1px; } }\n.d { top: 0 }')).toEqual([
      {
        file: 'a.css',
        media: '',
        selector: '.a',
        declarations: [
          { property: 'color', value: 'red' },
          { property: 'margin', value: '0 1px' },
        ],
      },
      { file: 'a.css', media: '(min-width: 40rem)', selector: '.b, .c', declarations: [{ property: 'width', value: '1px' }] },
      { file: 'a.css', media: '', selector: '.d', declarations: [{ property: 'top', value: '0' }] },
    ]);
  });

  it.each([
    ['color', 'red'],
    ['border-top-color', '#fff'],
    ['background', 'linear-gradient(var(--pdf-raised), var(--pdf-muted))'],
    ['border-bottom', '1px solid rgb(0 0 0 / 0.1)'],
    ['border-top-left-radius', '4px'],
    ['font-size', '13px'],
    ['font-weight', '600'],
    ['font', '600 13px/1 Arial'],
    ['line-height', '1.5'],
    ['box-shadow', '0 1px 2px rgb(0 0 0 / 0.1)'],
    ['transition', 'color var(--pdf-dur-quick) var(--pdf-ease-out), opacity 0.2s'],
    ['backdrop-filter', 'drop-shadow(0 0 1px #000)'],
  ])('find a value that is not the design’s: %s: %s', (property, value) => {
    expect(isFromTheDesign(property, value)).toBe(false);
  });

  it.each([
    '.a { display: grid; gap: 8px }',
    '.a { display: grid; grid-template-columns: 1fr }',
    '@media (min-width: 40rem) { .a { grid-template-columns: repeat(2, 1fr) } }',
    '.a { grid-template-columns: minmax(0, 1fr) auto }',
    '.a { width: 100vw }',
    '.a { min-width: 400px }',
    '.a { min-width: 24rem }',
    '.a { white-space: nowrap }',
    '.a { margin: 0 -24px }',
  ])('find what would scroll a page sideways: %s', css => {
    expect(sidewaysCauses(read(css))).not.toEqual([]);
  });
});
