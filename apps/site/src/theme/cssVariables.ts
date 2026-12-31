////////////////////////////////////////////////////////////////////////////////??PACKAGES
import {
  CANVAS,
  CORNER,
  FOCUS,
  GLASS,
  GLASS_BLUR,
  GLASS_FINISH,
  GLASS_REDUCED,
  GLINT_REACH,
  GLOW,
  LAYOUT,
  MOTION,
  NEUTRALS,
  RADIUS,
  RAMPS,
  SEMANTIC,
  SHADOWS,
  TYPE,
} from '@pdf-editor/tokens';
import type { GlassTier, Scheme, ShadowSize } from '@pdf-editor/tokens';
////////////////////////////////////////////////////////////////////////////////////////??

/**
 * The site's CSS variables, written from `@pdf-editor/tokens` under the prefix the editor's theme gives the same values
 * (ADR-0009). The root layout puts the result in a `<style>` in the head. Light is what the product opens in, so it needs
 * no attribute; dark is `data-theme="dark"`, or `auto` on a device that is dark (`appearance.ts`). After them, what a
 * browser or its reader asks for: rounder corners, less glass, no lights.
 *
 * A colour, a font size, a radius, a shadow, a weight and a duration in a stylesheet are always one of these
 * (`conventions.test.ts`).
 */
export const siteCss = (): string => {
  const dark = `color-scheme:dark;${write(schemeVariables('dark'))}`;
  return [
    `:root{color-scheme:light;${write(schemeVariables('light'))}${write(sharedVariables())}}`,
    `:root[data-theme='dark']{${dark}}`,
    `@media (prefers-color-scheme: dark){:root[data-theme='auto']{${dark}}}`,
    ...ON_REQUEST,
  ].join('\n');
};

/** `#RRGGBB` and an opacity as `rgb(r g b / a)`. */
export const withAlpha = (hex: string, alpha: number): string => {
  const [r, g, b] = [1, 3, 5].map(at => parseInt(hex.slice(at, at + 2), 16));
  return `rgb(${r} ${g} ${b} / ${alpha})`;
};

type Variables = Record<string, string>;

const schemeVariables = (scheme: Scheme): Variables => {
  const neutrals = NEUTRALS[scheme];
  const { brand, negative } = SEMANTIC[scheme];
  return {
    ground: neutrals.ground,
    raised: neutrals.raised,
    muted: neutrals.muted,
    text: neutrals.text,
    'text-2': neutrals.text2,
    dim: neutrals.dim,
    hairline: neutrals.hairline,
    edge: neutrals.edge,
    focus: FOCUS[scheme],
    // The frosted panes, as see-through as the editor's. A card's is a tint alone: nothing but the lights is ever behind
    // one, and those are a blur already. The header's blurs the page that passes under it.
    'glass-surface': glass(scheme, 'surface'),
    'glass-chrome': glass(scheme, 'chrome'),
    'glass-filter': `blur(${GLASS_BLUR[scheme].full}px) saturate(${GLASS_BLUR[scheme].saturate})`,
    'glass-reduced': withAlpha(neutrals.raised, GLASS_REDUCED.opacity),
    rim: GLASS_FINISH[scheme].rim,
    // The light the rim catches at two corners, always two layers, and the faint one down a card.
    glints: `${glint('0 0', GLASS_FINISH[scheme].glint)}, ${glint('100% 100%', GLASS_FINISH[scheme].glintFar)}`,
    sheen: `linear-gradient(180deg, ${GLASS_FINISH[scheme].sheen}, #FFFFFF00)`,
    // Two faint, still lights behind the page.
    glow: withAlpha(GLOW[scheme].tone, GLOW[scheme].peak),
    'brand-fill': brand.fill,
    'brand-fill-hover': brand.fillHover,
    'brand-on-fill': brand.onFill,
    'brand-ink': brand.ink,
    'brand-wash': brand.wash,
    'brand-rim': withAlpha(brand.fill, 0.4),
    'negative-ink': negative.ink,
    'negative-wash': negative.wash,
    'shadow-xs': shadow(scheme, 'xs'),
    'shadow-md': shadow(scheme, 'md'),
    'shadow-pane': paneShadow(scheme, 'surface'),
    'shadow-bar': paneShadow(scheme, 'chrome'),
  };
};

/** What both schemes share. Type and the reading widths are in rem, so they follow the reader's own text size. */
const sharedVariables = (): Variables => ({
  column: rem(LAYOUT.column),
  prose: rem(LAYOUT.prose),
  topbar: `${LAYOUT.topBar}px`,
  gutter: `${LAYOUT.gutter}px`,
  inset: `${LAYOUT.inset}px`,
  // Where the two lights stand, as on the editor's account pages: over the top of the window and past its lower corner.
  lights: ['56rem 40rem at 18% -6%', '48rem 36rem at 96% 104%'].map(place => `radial-gradient(${place}, var(--pdf-glow), transparent 72%)`).join(', '),
  'corner-scale': '1',
  // What lies over a pane's colour, and which part of the pane each layer covers. `ON_REQUEST` adds the glints.
  'card-light': 'var(--pdf-sheen)',
  'card-clip': 'border-box',
  'bar-light': 'none',
  'bar-clip': 'border-box',
  'radius-xs': radius(RADIUS.xs),
  'radius-sm': radius(RADIUS.sm),
  'radius-md': radius(RADIUS.md),
  'radius-lg': radius(RADIUS.lg),
  'radius-pill': `${RADIUS.pill}px`,
  'dur-quick': `${MOTION.quick}ms`,
  'dur-base': `${MOTION.base}ms`,
  'ease-out': `cubic-bezier(${MOTION.easeOut.join(', ')})`,
  'font-sans': `var(--font-eight-mile-sans), ${TYPE.sans}`,
  'font-mono': TYPE.mono,
  'size-xs': rem(TYPE.sizes.xs),
  'size-sm': rem(TYPE.sizes.sm),
  'size-md': rem(TYPE.sizes.md),
  'size-lg': rem(TYPE.sizes.lg),
  'size-h1': rem(TYPE.headings.h1.size),
  'size-h2': rem(TYPE.headings.h2.size),
  'size-h3': rem(TYPE.headings.h3.size),
  'line-sm': String(TYPE.lineHeights.sm),
  'line-md': String(TYPE.lineHeights.md),
  'line-lg': String(TYPE.lineHeights.lg),
  'line-heading': String(TYPE.headings.h2.lineHeight),
  'weight-medium': String(TYPE.weights.medium),
  'weight-semibold': String(TYPE.weights.semibold),
  // The drawings of a page. A page is somebody's document, and white in the dark too, so it and the marks on it have no
  // scheme: the editor's own marks, over the greys of the light one.
  'page-fill': CANVAS.page,
  'page-words': NEUTRALS.light.edge,
  'page-title': RAMPS.gray[5],
  'page-ink': NEUTRALS.light.text,
  'page-choice': CANVAS.selection,
  'page-choice-wash': CANVAS.lineWash,
  'page-field': CANVAS.field,
  'page-field-wash': CANVAS.fieldWash,
  'page-redaction': CANVAS.redaction,
  'page-redaction-rim': CANVAS.redactionRim,
  'page-found': CANVAS.matchCurrentWash,
  'page-earlier': CANVAS.earlier,
  'page-earlier-wash': CANVAS.earlierWash,
  'page-later': CANVAS.later,
  'page-later-wash': CANVAS.laterWash,
});

/** A radius, grown to go with the continuous corner where the browser draws one (`CORNER`). A pill's is not: it is round. */
const radius = (px: number): string => `calc(${px}px * var(--pdf-corner-scale, 1))`;

const glass = (scheme: Scheme, tier: GlassTier): string => withAlpha(NEUTRALS[scheme].raised, GLASS[tier].opacity[scheme]);

const rem = (px: number): string => `${px / 16}rem`;

const shadow = (scheme: Scheme, size: ShadowSize): string =>
  SHADOWS[scheme][size].map(([y, blur, opacity]) => `0 ${y}px ${blur}px rgb(0 0 0 / ${opacity})`).join(', ');

/** A pane's shadow, or one that cannot be seen where the design gives it none. */
const paneShadow = (scheme: Scheme, tier: GlassTier): string => {
  const size = GLASS[tier].shadow[scheme];
  return size ? shadow(scheme, size) : '0 0 #0000';
};

/** The light on one corner of a rim. */
const glint = (corner: string, colour: string): string => `radial-gradient(circle ${GLINT_REACH}px at ${corner}, ${colour}, #FFFFFF00)`;

const write = (variables: Variables): string =>
  Object.entries(variables)
    .map(([name, value]) => `--pdf-${name}:${value};`)
    .join('');

const paneOf = (colour: string, filter?: string): string =>
  write({ 'glass-surface': colour, 'glass-chrome': colour, ...(filter ? { 'glass-filter': filter } : {}) });

const SOLID = 'var(--pdf-raised)';

/** No light on a pane. The glints stay two layers, or every clip after them would move along by one. */
const UNLIT: Variables = { glints: 'none, none', sheen: 'none' };

/**
 * What changes for some browsers and some readers. The corners grow only where the browser draws the shape, which
 * `global.css` gives to everything. The glints are painted in the border alone, where the browser can: a pane's colour is
 * clipped as its last layer is, so the last is an empty one that covers the whole pane. The glass follows the transparency that was chosen in the editor. It is solid,
 * whatever was chosen, for a reader who asked for less transparency or more contrast, in forced colours, and in a browser
 * that cannot blur what is behind it. The repeated `:root` outranks both schemes, and each rule the ones before it.
 */
const ON_REQUEST = [
  `@supports (corner-shape: ${CORNER.shape}){:root{${write({ 'corner-scale': String(CORNER.scale) })}}}`,
  `@supports (background-clip: border-area){:root{${write({
    'card-light': 'var(--pdf-sheen), var(--pdf-glints), none',
    'card-clip': 'border-box, border-area, border-area, border-box',
    'bar-light': 'var(--pdf-glints), none',
    'bar-clip': 'border-area, border-area, border-box',
  })}}}`,
  `:root:root[data-glass='reduced']{${paneOf('var(--pdf-glass-reduced)', `blur(${GLASS_REDUCED.blur}px)`)}}`,
  `:root:root[data-glass='off']{${paneOf(SOLID, 'none')}${write(UNLIT)}}`,
  `@media (prefers-reduced-transparency: reduce), (prefers-contrast: more), (forced-colors: active){:root:root:root{${paneOf(SOLID, 'none')}${write({ ...UNLIT, rim: 'var(--pdf-dim)' })}}}`,
  `@supports not ((backdrop-filter: blur(1px)) or (-webkit-backdrop-filter: blur(1px))){:root:root:root{${paneOf(SOLID)}}}`,
  `@media (prefers-contrast: more), (forced-colors: active), print{:root:root:root{${write({ glow: 'transparent' })}}}`,
];
