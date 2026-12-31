////////////////////////////////////////////////////////////////////////////////??PACKAGES
import { CANVAS, CORNER, FOCUS, GLASS, GLASS_FINISH, GLASS_REDUCED, GLASS_TIERS, GLOW, LAYOUT, MOTION, NEUTRALS, RADIUS, RAMPS, SCHEMES, SEMANTIC, SEMANTIC_ALIASES, SEMANTIC_NAMES, SHADOWS, SHADOW_SIZES, TYPE } from './index';
////////////////////////////////////////////////////////////////////////////////////////??

const HEX = /^#[0-9A-F]{6}$/;

/** WCAG 2's relative luminance and contrast ratio. */
const luminance = (hex: string): number => {
  const [r = 0, g = 0, b = 0] = [1, 3, 5].map(at => Number.parseInt(hex.slice(at, at + 2), 16) / 255).map(value => (value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const contrast = (a: string, b: string): number => {
  const [light, dark] = [luminance(a), luminance(b)].sort((x, y) => y - x) as [number, number];
  return (light + 0.05) / (dark + 0.05);
};

/** The one home of the design's values: the editor and the site both build their CSS from it. */
describe('@pdf-editor/tokens', () => {
  it('writes every colour as #RRGGBB, in both schemes', () => {
    expect(SCHEMES).toEqual(['light', 'dark']);
    const colours = [...SCHEMES.flatMap(scheme => [...Object.values(NEUTRALS[scheme]), ...Object.values(SEMANTIC[scheme]).flatMap(tokens => Object.values(tokens))]), ...Object.values(RAMPS).flat()];
    expect(colours.filter(colour => !HEX.test(colour))).toEqual([]);
  });

  it.each(SCHEMES)('keeps every text colour readable on every %s surface (WCAG AA, 4.5:1)', scheme => {
    const { ground, raised, muted, text, text2, dim } = NEUTRALS[scheme];
    const surfaces = { ground, raised, muted };
    const pairs = [
      ...Object.entries({ text, text2, dim }).flatMap(([name, colour]) => Object.entries(surfaces).map(([on, surface]) => [`${name} on ${on}`, colour, surface] as const)),
      ...SEMANTIC_NAMES.flatMap(name => {
        const { fill, fillHover, onFill, ink, wash } = SEMANTIC[scheme][name];
        return [
          [`${name} onFill`, onFill, fill] as const,
          [`${name} onFill, hovered`, onFill, fillHover] as const,
          ...Object.entries({ ...surfaces, wash }).map(([on, surface]) => [`${name} ink on ${on}`, ink, surface] as const),
        ];
      }),
    ];
    expect(pairs.filter(([, a, b]) => contrast(a, b) < 4.5).map(([name, a, b]) => `${name}: ${contrast(a, b).toFixed(2)}`)).toEqual([]);
  });

  it('rings what the keyboard is on in a colour that shows on every surface and on a page (3:1)', () => {
    for (const scheme of SCHEMES) {
      const { ground, raised, muted } = NEUTRALS[scheme];
      for (const surface of [ground, raised, muted]) expect(contrast(FOCUS[scheme], surface), `${scheme} on ${surface}`).toBeGreaterThanOrEqual(3);
    }
    expect(contrast(FOCUS.light, CANVAS.page)).toBeGreaterThanOrEqual(3);
  });

  it('draws the marks on a page in one colour each, for a page that stays white in the dark', () => {
    expect(CANVAS.page).toBe('#FFFFFF');
    for (const [mark, colour] of Object.entries(CANVAS)) {
      expect(colour, mark).toMatch(/^#[0-9A-F]{6}([0-9A-F]{2})?$/);
      // A wash that hid the words under it would be a mark on the document, not over it.
      if (/wash$|ticked$/i.test(mark)) expect(Number.parseInt(colour.slice(7), 16), mark).toBeLessThanOrEqual(0x80);
    }
  });

  it('has ten shades in every ramp, light to dark', () => {
    for (const [name, ramp] of Object.entries(RAMPS)) {
      expect(ramp, name).toHaveLength(10);
      expect([...ramp].sort((a, b) => luminance(b) - luminance(a)), name).toEqual(ramp);
    }
  });

  it('points each of Mantine\'s names at a signal, and has every shadow in both schemes', () => {
    for (const name of Object.values(SEMANTIC_ALIASES)) expect(SEMANTIC_NAMES).toContain(name);
    for (const scheme of SCHEMES) expect(Object.keys(SHADOWS[scheme])).toEqual([...SHADOW_SIZES]);
    expect(MOTION.easeOut).toEqual([0.2, 0.8, 0.2, 1]);
  });

  // How text reads on the glass is measured where the glass is drawn, in `apps/client/src/theme`.
  it('makes every glass material nearly opaque when transparency is reduced, and casts a shadow the design has', () => {
    expect(GLASS_TIERS).toEqual(['surface', 'chrome', 'raised', 'overlay']);
    for (const tier of GLASS_TIERS) {
      for (const scheme of SCHEMES) {
        const shadow = GLASS[tier].shadow[scheme];
        if (shadow !== null) expect(SHADOW_SIZES).toContain(shadow);
        expect(GLASS[tier].opacity[scheme], `${tier}, ${scheme}`).toBeGreaterThan(0.5);
        expect(GLASS_REDUCED.opacity, `${tier}, ${scheme}`).toBeGreaterThan(GLASS[tier].opacity[scheme]);
      }
    }
    expect(GLASS.surface.blur, 'beside a canvas that scrolls').toBe('none');
    // Only what rests on a dark page does without one: what floats over a document needs it to stand off the page.
    const without = GLASS_TIERS.flatMap(tier => SCHEMES.filter(scheme => GLASS[tier].shadow[scheme] === null).map(scheme => `${tier}, ${scheme}`));
    expect(without).toEqual(['surface, dark']);
    for (const scheme of SCHEMES) for (const colour of Object.values(GLASS_FINISH[scheme])) expect(colour).toMatch(/^#[0-9A-F]{8}$/);
  });

  it('lights the page in the brand\'s own amber, faintly', () => {
    for (const scheme of SCHEMES) {
      expect(GLOW[scheme].tone).toBe(SEMANTIC[scheme].brand.fill);
      expect(GLOW[scheme].peak).toBeLessThanOrEqual(0.05);
    }
  });

  it('draws Apple\'s continuous corner over radii that only grow, with a step that rounds every control completely', () => {
    expect(CORNER).toEqual({ shape: 'superellipse(1.4)', scale: 1.25 });
    const steps = [RADIUS.xs, RADIUS.sm, RADIUS.md, RADIUS.lg, RADIUS.xl, RADIUS.pill];
    expect([...steps].sort((a, b) => a - b)).toEqual(steps);
    // The tallest control is a phone's, 44px: the theme's default radius rounds it completely.
    expect(RADIUS.xl * 2).toBeGreaterThanOrEqual(44);
  });

  it('folds the sidebar to a rail with room for a 44px control, and names its typeface', () => {
    expect(LAYOUT.rail).toBeLessThan(LAYOUT.sidebar);
    expect(LAYOUT.rail).toBeGreaterThanOrEqual(44);
    expect(LAYOUT.tabBar.height).toBeGreaterThanOrEqual(44);
    expect(TYPE.family).toBe('Eight Mile Sans');
  });
});
