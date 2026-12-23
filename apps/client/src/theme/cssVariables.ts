////////////////////////////////////////////////////////////////////////////////??PACKAGES
import type { CSSVariablesResolver } from '@mantine/core';
////////////////////////////////////////////////////////////////////////////////////?TYPES
import type { Scheme, SemanticName } from './tokens';
////////////////////////////////////////////////////////////////////////////////////?THEME
import { rgba } from './color';
import { glassVariables, shadowCss } from './glass';
import { BACKDROP_OPACITY, CANVAS, FOCUS, LAYOUT, MOTION, NEUTRALS, SEMANTIC, SEMANTIC_ALIASES, SEMANTIC_NAMES, SHADOWS, SHADOW_SIZES } from './tokens';
////////////////////////////////////////////////////////////////////////////////////////??

type CssVariables = Record<`--${string}`, string>;

/**
 * The tokens as CSS variables, per scheme: every `--pdf-*` variable, the glass, and the Mantine variables that must read
 * them. Each colour name's `filled`, `light`, `outline` and `text` variables point at its tokens, which is what makes
 * `c="negative"`, an error's text and the focus ring follow the design.
 */
export const cssVariablesResolver: CSSVariablesResolver = () => ({
  variables: {
    '--pdf-topbar': `${LAYOUT.topBar}px`,
    '--pdf-gutter': `${LAYOUT.gutter}px`,
    '--pdf-sidebar': `${LAYOUT.sidebar}px`,
    '--pdf-rail': `${LAYOUT.rail}px`,
    '--pdf-panel': `${LAYOUT.panel}px`,
    '--pdf-inset': `${LAYOUT.inset}px`,
    '--pdf-tabbar': `${LAYOUT.tabBar.height}px`,
    '--pdf-tabbar-edge': `${LAYOUT.tabBar.edgeGap}px`,
    // From the foot: the edge gap where a home indicator cushions the bar, the plain gap on a phone with a home button.
    '--pdf-tabbar-foot': `max(${LAYOUT.tabBar.plainGap}px, min(${LAYOUT.tabBar.edgeGap}px, env(safe-area-inset-bottom)))`,
    // The corner scale is not here: Mantine writes this block after the stylesheets, which would undo the raise under
    // `@supports` in corners.css.
    '--pdf-backdrop': rgba('#000000', BACKDROP_OPACITY),
    '--pdf-dur-quick': `${MOTION.quick}ms`,
    '--pdf-dur-base': `${MOTION.base}ms`,
    '--pdf-dur-arrive': `${MOTION.arrive}ms`,
    '--pdf-ease-out': `cubic-bezier(${MOTION.easeOut.join(', ')})`,
    ...markVariables(),
  },
  light: schemeVariables('light'),
  dark: schemeVariables('dark'),
});

const kebab = (name: string): string => name.replace(/[A-Z]/g, letter => `-${letter.toLowerCase()}`);

/** What is drawn over a page: `--pdf-mark-line-hover` and the rest. One value each, in the dark as well (ADR-0009). */
const markVariables = (): CssVariables => Object.fromEntries(Object.entries(CANVAS).map(([name, colour]) => [`--pdf-mark-${kebab(name)}`, colour]));

const schemeVariables = (scheme: Scheme): CssVariables => {
  const neutrals = NEUTRALS[scheme];
  const semantic = SEMANTIC[scheme];
  const variables: CssVariables = {
    '--pdf-ground': neutrals.ground,
    '--pdf-raised': neutrals.raised,
    '--pdf-muted': neutrals.muted,
    '--pdf-text': neutrals.text,
    '--pdf-text-2': neutrals.text2,
    '--pdf-dim': neutrals.dim,
    '--pdf-hairline': neutrals.hairline,
    '--pdf-edge': neutrals.edge,
    '--pdf-focus': FOCUS[scheme],
    // Mantine's body is a card's colour, which its papers, dialogs and drawers read; global.css paints the page itself.
    '--mantine-color-body': neutrals.raised,
    '--mantine-color-text': neutrals.text,
    '--mantine-color-bright': neutrals.text,
    '--mantine-color-dimmed': neutrals.dim,
    '--mantine-color-placeholder': neutrals.dim,
    '--mantine-color-default': neutrals.raised,
    '--mantine-color-default-hover': neutrals.muted,
    '--mantine-color-default-color': neutrals.text,
    '--mantine-color-default-border': neutrals.edge,
    '--mantine-color-error': semantic.negative.ink,
    '--mantine-color-anchor': semantic.brand.ink,
    '--mantine-primary-color-contrast': semantic.brand.onFill,
    ...glassVariables(scheme),
  };
  for (const size of SHADOW_SIZES) variables[`--pdf-shadow-${size}`] = shadowCss(SHADOWS[scheme][size]);
  for (const name of SEMANTIC_NAMES) {
    const tokens = semantic[name];
    variables[`--pdf-${name}-fill`] = tokens.fill;
    variables[`--pdf-${name}-fill-hover`] = tokens.fillHover;
    variables[`--pdf-${name}-on-fill`] = tokens.onFill;
    variables[`--pdf-${name}-ink`] = tokens.ink;
    variables[`--pdf-${name}-wash`] = tokens.wash;
    Object.assign(variables, mantineColorVariables(name, name));
  }
  for (const [alias, name] of Object.entries(SEMANTIC_ALIASES)) Object.assign(variables, mantineColorVariables(alias, name));
  return variables;
};

/** The variables Mantine's resolver and its style props read for one colour name, pointed at a set of tokens. */
const mantineColorVariables = (mantineName: string, name: SemanticName): CssVariables => ({
  [`--mantine-color-${mantineName}-filled`]: `var(--pdf-${name}-fill)`,
  [`--mantine-color-${mantineName}-filled-hover`]: `var(--pdf-${name}-fill-hover)`,
  [`--mantine-color-${mantineName}-light`]: `var(--pdf-${name}-wash)`,
  [`--mantine-color-${mantineName}-light-hover`]: `var(--pdf-${name}-wash)`,
  [`--mantine-color-${mantineName}-light-color`]: `var(--pdf-${name}-ink)`,
  [`--mantine-color-${mantineName}-outline`]: `var(--pdf-${name}-ink)`,
  [`--mantine-color-${mantineName}-outline-hover`]: `var(--pdf-${name}-wash)`,
  [`--mantine-color-${mantineName}-text`]: `var(--pdf-${name}-ink)`,
});
