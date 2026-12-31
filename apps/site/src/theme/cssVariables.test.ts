////////////////////////////////////////////////////////////////////////////////??PACKAGES
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { CORNER, GLASS, GLASS_REDUCED, NEUTRALS, RADIUS, SEMANTIC, SHADOWS, TYPE } from '@pdf-editor/tokens';
////////////////////////////////////////////////////////////////////////////////////?THEME
import { siteCss, withAlpha } from './cssVariables';
////////////////////////////////////////////////////////////////////////////////////////??

const [light = '', dark = '', auto = '', ...asked] = siteCss().split('\n');

const valuesIn = (css: string): Record<string, string> =>
  Object.fromEntries([...css.matchAll(/--pdf-([\w-]+):([^;]+);/g)].map(([, name = '', value = '']) => [name, value]));

const ruleFor = (opening: string): string => asked.find(rule => rule.startsWith(opening)) ?? '';

describe('the site’s CSS variables', () => {
  it('are the light scheme’s until dark is chosen, or the device chooses it for whoever follows it', () => {
    expect(light).toMatch(/^:root\{color-scheme:light;/);
    expect(dark).toMatch(/^:root\[data-theme='dark'\]\{color-scheme:dark;/);
    expect(auto).toBe(`@media (prefers-color-scheme: dark){${dark.replace("'dark'", "'auto'")}}`);
    expect(valuesIn(light)).toMatchObject({ ground: NEUTRALS.light.ground, text: NEUTRALS.light.text, 'brand-fill': SEMANTIC.light.brand.fill });
    expect(valuesIn(dark)).toMatchObject({ ground: NEUTRALS.dark.ground, text: NEUTRALS.dark.text, 'brand-fill': SEMANTIC.dark.brand.fill });
  });

  it('change every colour, shadow and blur with the scheme, but for a page of a document, which is white in the dark too', () => {
    const shared = Object.keys(valuesIn(light)).filter(name => !(name in valuesIn(dark)));
    const colours = shared.filter(name => /#|rgb\(|blur\(/.test(valuesIn(light)[name] ?? ''));
    expect(colours.filter(name => !name.startsWith('page-'))).toEqual([]);
    expect(colours).toContain('page-fill');
    expect(Object.entries(valuesIn(dark)).filter(([, value]) => !/#|rgb\(|blur\(/.test(value))).toEqual([]);
  });

  it('grow every radius for the continuous corner, the pill’s aside, and only where the browser draws it', () => {
    const radii = Object.entries(valuesIn(light)).filter(([name]) => name.startsWith('radius-'));
    expect(radii.length).toBeGreaterThan(4);
    for (const [name, value] of radii) {
      const px = RADIUS[name.replace('radius-', '') as keyof typeof RADIUS];
      expect(value).toBe(name === 'radius-pill' ? `${px}px` : `calc(${px}px * var(--pdf-corner-scale, 1))`);
    }
    expect(valuesIn(light)['corner-scale']).toBe('1');
    expect(asked).toContain(`@supports (corner-shape: ${CORNER.shape}){:root{--pdf-corner-scale:${CORNER.scale};}}`);
  });

  it('make the glass as see-through as the editor’s, in both schemes', () => {
    expect(valuesIn(light)['glass-surface']).toBe(withAlpha(NEUTRALS.light.raised, GLASS.surface.opacity.light));
    expect(valuesIn(light)['glass-chrome']).toBe(withAlpha(NEUTRALS.light.raised, GLASS.chrome.opacity.light));
    expect(valuesIn(dark)['glass-surface']).toBe(withAlpha(NEUTRALS.dark.raised, GLASS.surface.opacity.dark));
    expect(valuesIn(dark)['glass-chrome']).toBe(withAlpha(NEUTRALS.dark.raised, GLASS.chrome.opacity.dark));
  });

  it('follow how much glass was chosen in the editor', () => {
    const reduced = 'var(--pdf-glass-reduced)';
    expect(valuesIn(ruleFor(":root:root[data-glass='reduced']{"))).toEqual({
      'glass-surface': reduced,
      'glass-chrome': reduced,
      'glass-filter': `blur(${GLASS_REDUCED.blur}px)`,
    });
    expect(valuesIn(ruleFor(":root:root[data-glass='off']{"))).toEqual({
      'glass-surface': 'var(--pdf-raised)',
      'glass-chrome': 'var(--pdf-raised)',
      'glass-filter': 'none',
      glints: 'none, none',
      sheen: 'none',
    });
  });

  // Each for a reader who asked for it, or whose browser cannot do otherwise. Three roots outrank what was chosen.
  it('turn the glass solid and the lights out where they would be in the way', () => {
    const solid = { 'glass-surface': 'var(--pdf-raised)', 'glass-chrome': 'var(--pdf-raised)' };
    expect(valuesIn(ruleFor('@media (prefers-reduced-transparency: reduce), (prefers-contrast: more), (forced-colors: active){:root:root:root{'))).toEqual({
      ...solid,
      'glass-filter': 'none',
      glints: 'none, none',
      sheen: 'none',
      rim: 'var(--pdf-dim)',
    });
    expect(valuesIn(ruleFor('@supports not ((backdrop-filter: blur(1px)) or (-webkit-backdrop-filter: blur(1px))){:root:root:root{'))).toEqual(solid);
    expect(valuesIn(ruleFor('@media (prefers-contrast: more), (forced-colors: active), print{:root:root:root{'))).toEqual({ glow: 'transparent' });
  });

  it('name the family’s typeface first, whose file is the editor’s own', () => {
    expect(valuesIn(light)['font-sans']).toBe(`var(--font-eight-mile-sans), ${TYPE.sans}`);
    const fontOf = (app: string) => readFileSync(join(__dirname, `../../../${app}/src/theme/fonts/EightMileSans-Variable.woff2`));
    expect(fontOf('site').equals(fontOf('client'))).toBe(true);
  });

  it('give type in rem, so that a reader who makes the text larger gets larger text', () => {
    expect(TYPE.sizes.md).toBe(16);
    expect(valuesIn(light)['size-md']).toBe('1rem');
    expect(Object.entries(valuesIn(light)).filter(([name, value]) => name.startsWith('size-') && !value.endsWith('rem'))).toEqual([]);
  });

  it('write a shadow from its layers', () => {
    const [[y, blur, opacity] = []] = SHADOWS.light.xs;
    expect(valuesIn(light)['shadow-xs']).toContain(`0 ${y}px ${blur}px rgb(0 0 0 / ${opacity})`);
    // In dark a card rests with none: its rim is what sets it off.
    expect(valuesIn(light)['shadow-pane']).toBe(valuesIn(light)['shadow-xs']);
    expect(valuesIn(dark)['shadow-pane']).toBe('0 0 #0000');
  });

  // A list of clips one short would move every light to its neighbour's place, and leave the pane unfilled.
  it('light a rim at two corners where the browser can paint a border alone, with a clip for every layer', () => {
    for (const scheme of [light, dark]) expect(valuesIn(scheme).glints?.match(/radial-gradient\(/g)).toHaveLength(2);
    const lit = valuesIn(ruleFor('@supports (background-clip: border-area){:root{'));
    const layers = (value = '') => value.replace('var(--pdf-glints)', 'glint, glint').split(', ').length;
    for (const pane of ['card', 'bar']) {
      expect(layers(lit[`${pane}-light`])).toBe(layers(lit[`${pane}-clip`]));
      expect(lit[`${pane}-light`]).toMatch(/, none$/);
      expect(lit[`${pane}-clip`]).toMatch(/, border-box$/);
    }
  });

  it('turn a hex colour into one that shows what is behind it', () => {
    expect(withAlpha('#0E1A20', 0.8)).toBe('rgb(14 26 32 / 0.8)');
  });
});
