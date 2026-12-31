////////////////////////////////////////////////////////////////////////////////??PACKAGES
import { readFileSync, readdirSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import { DEFAULT_THEME, Menu, Modal, Notification, Paper, mergeMantineTheme } from '@mantine/core';
import { screen } from '@testing-library/react';
////////////////////////////////////////////////////////////////////////////////////??TEST
import { renderApp } from '../test/harness';
////////////////////////////////////////////////////////////////////////////////////?TYPES
import type { GlassTier, Scheme, TextRole } from './tokens';
////////////////////////////////////////////////////////////////////////////////////?THEME
import { composite, contrast } from './color';
import { cssVariablesResolver } from './cssVariables';
import { glassOver, glassVariables, worstGround } from './glass';
import { theme } from './theme';
import { BACKDROP_OPACITY, GLASS, GLASS_BLUR, GLASS_FINISH, GLASS_REDUCED, GLASS_TIERS, NEUTRALS, SCHEMES, SEMANTIC } from './tokens';
//////////////////////////////////////////////////////////////////////////////////??STYLES
import classes from './components.module.css';
import glass from './glass.module.css';
////////////////////////////////////////////////////////////////////////////////////////??

/**
 * Text on the editor's glass, measured (ADR-0009). axe cannot see through `backdrop-filter` and reports such text as
 * incomplete, so this is where WCAG AA is held for it. Each material is painted over the worst grounds it can meet:
 * an account page where both lights of the glow peak, and, for anything content scrolls under or a menu floats over, pure black and
 * pure white. A dialog's panel sits over the backdrop too. Then the stylesheets that draw the glass are held to their
 * rules.
 */

const TEXT = 4.5;
const UI = 3;

const UNDER = { black: '#000000', white: '#FFFFFF' } as const;

/**
 * What a material can float over. A surface (the sidebar, the panel, a card) stands beside the document and nothing
 * scrolls under it, so only the ground is ever behind it, at worst that of an account page with its glow.
 */
const grounds = (scheme: Scheme, tier: GlassTier): Record<string, string> => {
  const page = { 'the page at the glow’s peak': worstGround(scheme) };
  const all: Record<string, string> = tier === 'surface' ? page : { ...page, ...UNDER };
  if (tier !== 'overlay') return all;
  return Object.fromEntries(Object.entries(all).map(([name, under]) => [`${name}, under the backdrop`, composite('#000000', BACKDROP_OPACITY, under)]));
};

const ROLES: Record<Scheme, Record<TextRole, string>> = {
  light: { text: NEUTRALS.light.text, text2: NEUTRALS.light.text2, dim: NEUTRALS.light.dim },
  dark: { text: NEUTRALS.dark.text, text2: NEUTRALS.dark.text2, dim: NEUTRALS.dark.dim },
};

/** What a material shows over a ground: a surface has its sheen as well, at its strongest along the top. */
const paneOver = (scheme: Scheme, tier: GlassTier, under: string, opacity?: number): string => {
  const pane = glassOver(scheme, tier, under, opacity);
  return tier === 'surface' ? composite('#FFFFFF', parseInt(GLASS_FINISH[scheme].sheen.slice(7), 16) / 255, pane) : pane;
};

/** The materials that something passes under. */
const BLURRED = GLASS_TIERS.filter(tier => GLASS[tier].blur !== 'none');

/** What a material may carry as text: its greys, and the colours of its signals. */
const inks = (scheme: Scheme, tier: GlassTier): Record<string, string> => ({
  ...Object.fromEntries(GLASS[tier].text.map(role => [role, ROLES[scheme][role]])),
  ...Object.fromEntries(GLASS[tier].signals.map(name => [`${name} ink`, SEMANTIC[scheme][name].ink])),
});

/** Which of them cannot be read on a material, and over what. */
const unreadable = (scheme: Scheme, tier: GlassTier, opacity?: number): string[] =>
  Object.entries(grounds(scheme, tier)).flatMap(([name, under]) =>
    Object.entries(inks(scheme, tier))
      .map(([ink, colour]) => [`${ink} over ${name}`, contrast(colour, paneOver(scheme, tier, under, opacity))] as const)
      .filter(([, ratio]) => ratio < TEXT)
      .map(([what, ratio]) => `${what}: ${ratio.toFixed(2)}`),
  );

describe.each(SCHEMES)('glass in the %s scheme', scheme => {
  it.each(GLASS_TIERS)('holds the text %s may carry at 4.5:1 over everything it can meet', tier => {
    expect(unreadable(scheme, tier)).toEqual([]);
  });

  it.each(GLASS_TIERS)('holds the same text on %s at the Reduced level', tier => {
    expect(unreadable(scheme, tier, GLASS_REDUCED.opacity)).toEqual([]);
  });

  it('holds every grey at 4.5:1 on the bare page too, where both lights peak', () => {
    for (const [role, colour] of Object.entries(ROLES[scheme])) expect(contrast(colour, worstGround(scheme)), role).toBeGreaterThanOrEqual(TEXT);
  });

  it('keeps an idle icon on a bar at 3:1 over black and white', () => {
    for (const under of Object.values(UNDER)) {
      expect(contrast(NEUTRALS[scheme].text2, glassOver(scheme, 'chrome', under))).toBeGreaterThanOrEqual(UI);
    }
  });

  it('allows the faintest grey only on surface glass', () => {
    // Elsewhere it would fall under 4.5:1 over black or white, so the stylesheet turns it into secondary text.
    const allowed = GLASS_TIERS.filter(tier => GLASS[tier].text.includes('dim'));
    expect(allowed).toEqual(['surface']);
  });

  it('writes every glass variable, the same names in both schemes', () => {
    const merged = mergeMantineTheme(DEFAULT_THEME, theme);
    const written = cssVariablesResolver(merged)[scheme];
    expect(Object.keys(glassVariables(scheme)).sort()).toEqual(Object.keys(glassVariables('light')).sort());
    for (const [name, value] of Object.entries(glassVariables(scheme))) expect(written[name as `--${string}`]).toBe(value);
  });

  it('blurs with the scheme’s own strength, saturating as it does', () => {
    const variables = glassVariables(scheme);
    const { full, minimal, saturate } = GLASS_BLUR[scheme];
    const saturation = `saturate(${Math.round(saturate * 100)}%)`;
    // Beside a canvas a blur would be drawn again with every scroll.
    expect(variables).not.toHaveProperty('--pdf-glass-surface-filter');
    expect(variables['--pdf-glass-chrome-filter']).toBe(`blur(${full}px) ${saturation}`);
    expect(variables['--pdf-glass-raised-filter']).toBe(`blur(${minimal}px) ${saturation}`);
    expect(variables['--pdf-glass-overlay-filter']).toBe(`blur(${full}px) ${saturation}`);
    expect(variables['--pdf-glass-reduced-filter']).toBe(`blur(${GLASS_REDUCED.blur}px)`);
  });
});

describe('the glass materials', () => {
  it('run from most to least see-through', () => {
    for (const scheme of SCHEMES) {
      const opacity = (tier: GlassTier) => GLASS[tier].opacity[scheme];
      expect(opacity('surface')).toBeLessThan(opacity('chrome'));
      expect(opacity('chrome')).toBeLessThanOrEqual(opacity('raised'));
      expect(opacity('raised')).toBeLessThanOrEqual(opacity('overlay'));
      expect(GLASS_REDUCED.opacity).toBeGreaterThan(opacity('overlay'));
    }
  });

  // Dark glass shows through a thin even rim and a wide, saturated blur, never through gloss.
  it('finishes dark panes with a 12 % rim, a glint of 14 % and one of 6 %, and blurs dark wider than light', () => {
    expect(GLASS_FINISH.dark).toEqual({ rim: `${NEUTRALS.dark.text}1F`, glint: '#FFFFFF24', glintFar: '#FFFFFF0F', sheen: '#FFFFFF08' });
    expect(GLASS_BLUR.dark.full).toBeGreaterThan(GLASS_BLUR.light.full);
  });
});

describe('the edge of a pane', () => {
  it.each(SCHEMES)('has two glints in %s, one for each clip the stylesheet gives them', scheme => {
    expect(glassVariables(scheme)['--pdf-glass-glints']?.match(/radial-gradient\(/g)).toHaveLength(2);
  });

  it('casts a shadow under a card in light, and none in dark', () => {
    expect(glassVariables('light')['--pdf-glass-surface-shadow']).toBe('var(--pdf-shadow-xs)');
    expect(glassVariables('dark')['--pdf-glass-surface-shadow']).toBe('none');
  });
});

describe('the overlays', () => {
  it('draws a dialog as overlay glass, over a 35 % backdrop that is not blurred', () => {
    renderApp(
      <Modal opened onClose={() => {}} title="Download PDF">
        Body
      </Modal>,
    );

    expect(document.querySelector('.mantine-Modal-content')).toHaveClass(glass.overlay, classes.dialog);
    // Only the body scrolls, so the title is never over the text and needs no ground of its own.
    expect(document.querySelector('.mantine-Modal-header')).toHaveClass(classes.dialogHead);
    expect(document.querySelector('.mantine-Modal-header')).not.toHaveClass(glass.overlay);
    expect(document.querySelector('.mantine-Modal-body')).toHaveClass(classes.dialogBody);
    const backdrop = document.querySelector<HTMLElement>('.mantine-Modal-overlay');
    expect(backdrop?.getAttribute('style') ?? '').toMatch(/--overlay-bg:\s*rgba\(0,\s*0,\s*0,\s*0\.35\)/);
    expect(backdrop?.getAttribute('style') ?? '').not.toMatch(/blur\([1-9]/);
  });

  it('draws menus and toasts as raised glass, and a card as surface glass', () => {
    renderApp(
      <>
        <Menu opened>
          <Menu.Target>
            <button type="button">Account</button>
          </Menu.Target>
          <Menu.Dropdown>
            <Menu.Item>Sign out</Menu.Item>
          </Menu.Dropdown>
        </Menu>
        <Notification title="Saved">Your name was changed.</Notification>
        <Paper>A card</Paper>
      </>,
    );

    expect(screen.getByRole('menu')).toHaveClass(glass.raised);
    expect(screen.getByText('Your name was changed.').closest('.mantine-Notification-root')).toHaveClass(glass.raised);
    expect(screen.getByText('A card')).toHaveClass(glass.surface);
  });
});

describe('the stylesheets', () => {
  const ROOT = join(__dirname, '..', '..');
  const read = (path: string) => readFileSync(join(__dirname, path), 'utf8');

  const walk = (dir: string): string[] =>
    readdirSync(dir, { withFileTypes: true }).flatMap(entry => {
      const full = join(dir, entry.name);
      if (entry.isDirectory()) return walk(full);
      return /\.(css|tsx?)$/.test(entry.name) && !/\.test\.tsx?$/.test(entry.name) ? [full] : [];
    });

  const files = [join(ROOT, 'src'), join(ROOT, 'app')].flatMap(walk);

  /** A declaration, at the start of a line: not a mention in a comment, nor a feature query. */
  const DECLARATION = /^\s*(?:-webkit-)?backdrop-filter\s*:|backdropFilter/m;

  it('writes backdrop-filter in glass.module.css alone', () => {
    const writers = files.filter(file => DECLARATION.test(readFileSync(file, 'utf8'))).map(file => relative(ROOT, file).split(sep).join('/'));
    expect(writers).toEqual(['src/theme/glass.module.css']);
  });

  it('writes -webkit-backdrop-filter just before every backdrop-filter, with the same value', () => {
    const declarations = Array.from(read('glass.module.css').matchAll(/^\s*(-webkit-)?backdrop-filter\s*:\s*([^;]+);/gm));
    expect(declarations.length).toBeGreaterThan(0);
    declarations.forEach((declaration, index) => {
      if (declaration[1]) return;
      const before = declarations[index - 1];
      expect(before?.[1]).toBe('-webkit-');
      expect(before?.[2]).toBe(declaration[2]);
    });
  });

  it('turns the faintest grey into secondary text inside every glass but surface', () => {
    const css = read('glass.module.css');
    const rule = /:is\(\.chrome, \.raised, \.overlay, \.capsule\) \{([^}]*)\}/.exec(css)?.[1] ?? '';
    expect(rule).toContain('--pdf-dim: var(--pdf-text-2);');
    expect(rule).toContain('--mantine-color-dimmed: var(--pdf-text-2);');
  });

  it('draws the glints in the border alone, after the materials, over an empty layer that keeps the pane filled', () => {
    const css = read('glass.module.css');
    const glints = css.slice(css.indexOf('@supports (background-clip: border-area)'));
    expect(glints).toContain('background-image: var(--pdf-pane-sheen), var(--pdf-glass-glints), none;');
    expect(glints).toContain('background-clip: border-box, border-area, border-area, border-box;');
    expect(css.lastIndexOf('background-color:')).toBeLessThan(css.indexOf('@supports (background-clip: border-area)'));
    expect(css).not.toMatch(/inset 0 1px/);
  });

  it('drops the blur of a pane inside another, and draws a dialog over the card it also is', () => {
    const css = read('glass.module.css');
    expect(css).toContain(':is(.chrome, .raised, .overlay) :is(.chrome, .raised, .overlay) {');
    // Mantine builds a dialog's panel from Paper, which the theme makes surface glass: the later rule wins.
    expect(css.indexOf('.overlay {')).toBeGreaterThan(css.indexOf('.surface {'));
  });

  it('lightens every material’s blur at Reduced and drops it at Off and under reduced transparency or more contrast', () => {
    const css = read('global.css');
    const reduced = /\[data-glass='reduced'\] \{([^}]*)\}/.exec(css)?.[1] ?? '';
    const off = /\[data-glass='off'\] \{([^}]*)\}/.exec(css)?.[1] ?? '';
    const asked =
      /@media \(prefers-reduced-transparency: reduce\), \(prefers-contrast: more\), \(forced-colors: active\) \{[^{]*\{([^}]*)\}/.exec(css)?.[1] ?? '';
    for (const tier of BLURRED) {
      expect(reduced).toContain(`--pdf-glass-${tier}-filter: var(--pdf-glass-reduced-filter);`);
      expect(off).toContain(`--pdf-glass-${tier}-filter: none;`);
      expect(asked).toContain(`--pdf-glass-${tier}-filter: none;`);
    }
    for (const block of [off, asked]) {
      expect(block).toContain('--pdf-glass-glints: none, none;');
      expect(block).toContain('--pdf-glass-sheen: none;');
    }
    expect(asked).toContain('--pdf-glass-rim: var(--pdf-dim);');
  });

  // Forced colours keep a pane's alpha, so without its blur a see-through pane would show the text under it.
  it('makes the glass solid for Off, reduced transparency, more contrast, forced colours, and a browser that cannot blur', () => {
    const css = read('global.css');
    const blocks = [
      /\[data-glass='off'\] \{([^}]*)\}/,
      /@media \(prefers-reduced-transparency: reduce\), \(prefers-contrast: more\), \(forced-colors: active\) \{[^{]*\{([^}]*)\}/,
      /@supports not \(\(backdrop-filter: blur\(1px\)\) or \(-webkit-backdrop-filter: blur\(1px\)\)\) \{[^{]*\{([^}]*)\}/,
    ];
    for (const block of blocks) {
      const body = block.exec(css)?.[1] ?? '';
      for (const tier of GLASS_TIERS) expect(body).toContain(`--pdf-glass-${tier}-bg: var(--pdf-glass-${tier}-solid);`);
    }
  });

  it('never renders a portal in place, which a blurred pane would capture', () => {
    const inPlace = files.filter(file => file.endsWith('.tsx') && /withinPortal=\{false\}/.test(readFileSync(file, 'utf8')));
    expect(inPlace).toEqual([]);
  });
});
