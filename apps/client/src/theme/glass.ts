////////////////////////////////////////////////////////////////////////////////////?TYPES
import type { GlassMaterial, GlassTier, Scheme, ShadowLayer } from './tokens';
////////////////////////////////////////////////////////////////////////////////////?THEME
import { composite, rgba } from './color';
import { GLASS, GLASS_BLUR, GLASS_FINISH, GLASS_REDUCED, GLASS_TIERS, GLINT_REACH, GLOW, NEUTRALS } from './tokens';
////////////////////////////////////////////////////////////////////////////////////////??

/**
 * The glass (ADR-0009): the values in `tokens.ts` turned into what the browser paints. `cssVariables.ts` writes
 * `glassVariables` per scheme; `glass.module.css` says which surface takes which material; `global.css` swaps the
 * variables for the transparency levels and the solid fallbacks; `glass.test.tsx` checks contrast with the same sums.
 */

type CssVariables = Record<`--${string}`, string>;

/** The worst ground under glass: an account page where both lights of the glow peak at once. */
export const worstGround = (scheme: Scheme): string => {
  const { tone, peak, lights } = GLOW[scheme];
  let ground = NEUTRALS[scheme].ground;
  for (let light = 0; light < lights; light += 1) ground = composite(tone, peak, ground);
  return ground;
};

/** The opaque colour a material shows over `under`, at the material's opacity or the one given. */
export const glassOver = (scheme: Scheme, tier: GlassTier, under: string, opacity = GLASS[tier].opacity[scheme]): string =>
  composite(NEUTRALS[scheme].raised, opacity, under);

/** The `backdrop-filter` a material's blur names in a scheme. Surface has none, and is given no variable for it. */
export const glassFilter = (scheme: Scheme, blur: Exclude<GlassMaterial['blur'], 'none'>): string => {
  const { saturate, ...sigma } = GLASS_BLUR[scheme];
  return `blur(${sigma[blur]}px) saturate(${Math.round(saturate * 100)}%)`;
};

/** A shadow's layers as `box-shadow` takes them. */
export const shadowCss = (layers: readonly ShadowLayer[]): string =>
  layers.map(([y, blur, opacity]) => `0 ${y}px ${blur}px rgb(0 0 0 / ${opacity})`).join(', ');

/** The light on one corner of a rim. */
const glint = (corner: string, colour: string): string => `radial-gradient(circle ${GLINT_REACH}px at ${corner}, ${colour}, #FFFFFF00)`;

/**
 * Every glass variable for one scheme: per material its colour (`-bg`), its filter, its solid fallback and its shadow;
 * the Reduced level's colour and filter; the rim, its two glints and the sheen; the glow.
 */
export const glassVariables = (scheme: Scheme): CssVariables => {
  const neutrals = NEUTRALS[scheme];
  const finish = GLASS_FINISH[scheme];
  const variables: CssVariables = {};
  for (const tier of GLASS_TIERS) {
    const material = GLASS[tier];
    variables[`--pdf-glass-${tier}-bg`] = rgba(neutrals.raised, material.opacity[scheme]);
    if (material.blur !== 'none') variables[`--pdf-glass-${tier}-filter`] = glassFilter(scheme, material.blur);
    variables[`--pdf-glass-${tier}-solid`] = neutrals.raised;
    const shadow = material.shadow[scheme];
    variables[`--pdf-glass-${tier}-shadow`] = shadow ? `var(--pdf-shadow-${shadow})` : 'none';
  }
  variables['--pdf-glass-reduced-bg'] = rgba(neutrals.raised, GLASS_REDUCED.opacity);
  variables['--pdf-glass-reduced-filter'] = `blur(${GLASS_REDUCED.blur}px)`;
  variables['--pdf-glass-rim'] = finish.rim;
  // Always two layers: `glass.module.css` gives each layer a clip of its own, and one fewer would shift them.
  variables['--pdf-glass-glints'] = `${glint('0 0', finish.glint)}, ${glint('100% 100%', finish.glintFar)}`;
  variables['--pdf-glass-sheen'] = `linear-gradient(180deg, ${finish.sheen}, #FFFFFF00)`;
  variables['--pdf-glow'] = rgba(GLOW[scheme].tone, GLOW[scheme].peak);
  return variables;
};
