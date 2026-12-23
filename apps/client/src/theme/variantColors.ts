////////////////////////////////////////////////////////////////////////////////??PACKAGES
import { defaultVariantColorsResolver } from '@mantine/core';
import type { VariantColorsResolver } from '@mantine/core';
////////////////////////////////////////////////////////////////////////////////////?TYPES
import type { SemanticName } from './tokens';
////////////////////////////////////////////////////////////////////////////////////?THEME
import { SEMANTIC_ALIASES, SEMANTIC_NAMES } from './tokens';
////////////////////////////////////////////////////////////////////////////////////////??

/**
 * How a component with one of the design's colour names is filled. Mantine puts white text on every fill, which
 * nobody could read on the amber: each name brings its own text colour instead. Every other
 * colour falls back to Mantine.
 */
export const variantColorResolver: VariantColorsResolver = input => {
  // A control that is neither the main one nor a warning: Cancel, beside Download.
  if (input.color === 'gray' && input.variant === 'light')
    return { background: 'var(--pdf-muted)', hover: 'var(--pdf-muted)', color: 'var(--pdf-text-2)', border: '1px solid transparent' };
  const name = semanticName(input.color ?? input.theme.primaryColor);
  if (name === null) return defaultVariantColorsResolver(input);
  switch (input.variant) {
    case 'filled':
      return {
        background: `var(--pdf-${name}-fill)`,
        hover: `var(--pdf-${name}-fill-hover)`,
        color: `var(--pdf-${name}-on-fill)`,
        border: '1px solid transparent',
      };
    // No darker step on hover: with 4 % of its fill mixed into its wash, a signal's text falls under 4.5:1.
    case 'light':
      return { background: `var(--pdf-${name}-wash)`, hover: `var(--pdf-${name}-wash)`, color: `var(--pdf-${name}-ink)`, border: '1px solid transparent' };
    case 'outline':
      return { background: 'transparent', hover: `var(--pdf-${name}-wash)`, color: `var(--pdf-${name}-ink)`, border: `1px solid var(--pdf-${name}-ink)` };
    case 'subtle':
      return { background: 'transparent', hover: `var(--pdf-${name}-wash)`, color: `var(--pdf-${name}-ink)`, border: '1px solid transparent' };
    default:
      return defaultVariantColorsResolver(input);
  }
};

const NAMES: ReadonlySet<string> = new Set(SEMANTIC_NAMES);

/** The design's name for a Mantine colour, through the aliases; null when it is not one of them. */
export const semanticName = (color: string): SemanticName | null => {
  const name = Object.hasOwn(SEMANTIC_ALIASES, color) ? SEMANTIC_ALIASES[color as keyof typeof SEMANTIC_ALIASES] : color;
  return NAMES.has(name) ? (name as SemanticName) : null;
};
