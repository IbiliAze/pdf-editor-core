/**
 * The design's values live in `@pdf-editor/tokens` (packages/tokens), which the public site reads as well. The theme
 * imports them from here, so the editor's code names one place whichever package holds them. By name and not with a `*`:
 * the package is CommonJS, whose names a `*` can only look up at run time.
 */
export {
  BACKDROP_OPACITY,
  CANVAS,
  CORNER,
  FOCUS,
  GLASS,
  GLASS_BLUR,
  GLASS_FINISH,
  GLASS_REDUCED,
  GLASS_TIERS,
  GLINT_REACH,
  GLOW,
  LAYOUT,
  MOTION,
  NEUTRALS,
  RADIUS,
  RAMPS,
  SCHEMES,
  SEMANTIC,
  SEMANTIC_ALIASES,
  SEMANTIC_NAMES,
  SHADOW_SIZES,
  SHADOWS,
  TYPE,
} from '@pdf-editor/tokens';
export type { GlassMaterial, GlassTier, Scheme, SemanticName, ShadowLayer, TextRole } from '@pdf-editor/tokens';
