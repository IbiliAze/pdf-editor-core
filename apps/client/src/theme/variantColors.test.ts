////////////////////////////////////////////////////////////////////////////////??PACKAGES
import { DEFAULT_THEME, defaultVariantColorsResolver, mergeMantineTheme, type VariantColorsResolver } from '@mantine/core';
////////////////////////////////////////////////////////////////////////////////////?THEME
import { theme } from './theme';
import { semanticName, variantColorResolver } from './variantColors';
////////////////////////////////////////////////////////////////////////////////////////??

const merged = mergeMantineTheme(DEFAULT_THEME, theme);
const resolve = ({ color, variant }: Pick<Parameters<VariantColorsResolver>[0], 'color' | 'variant'>) =>
  variantColorResolver({ theme: merged, color, variant });

describe('the colours of a filled, light, outline or subtle control', () => {
  it('fills a design colour with its own text colour', () => {
    expect(resolve({ color: 'warning', variant: 'filled' })).toEqual({
      background: 'var(--pdf-warning-fill)',
      hover: 'var(--pdf-warning-fill-hover)',
      color: 'var(--pdf-warning-on-fill)',
      border: '1px solid transparent',
    });
  });

  it('washes, outlines and leaves bare a design colour in its ink', () => {
    expect(resolve({ color: 'negative', variant: 'light' })).toMatchObject({
      background: 'var(--pdf-negative-wash)',
      hover: 'var(--pdf-negative-wash)',
      color: 'var(--pdf-negative-ink)',
    });
    expect(resolve({ color: 'negative', variant: 'outline' })).toEqual({
      background: 'transparent',
      hover: 'var(--pdf-negative-wash)',
      color: 'var(--pdf-negative-ink)',
      border: '1px solid var(--pdf-negative-ink)',
    });
    expect(resolve({ color: 'negative', variant: 'subtle' })).toMatchObject({ background: 'transparent', border: '1px solid transparent' });
  });

  it('reads Mantine’s red, green, yellow and blue as the design’s own', () => {
    expect(['red', 'green', 'yellow', 'blue'].map(semanticName)).toEqual(['negative', 'positive', 'warning', 'accent']);
    expect(resolve({ color: 'red', variant: 'filled' }).background).toBe('var(--pdf-negative-fill)');
  });

  it('uses the primary colour, the brand, when a control names none', () => {
    expect(merged.primaryColor).toBe('brand');
    expect(resolve({ color: undefined, variant: 'filled' }).background).toBe('var(--pdf-brand-fill)');
  });

  it('draws a neutral control in the design’s greys, not in Mantine’s', () => {
    expect(resolve({ color: 'gray', variant: 'light' })).toMatchObject({ background: 'var(--pdf-muted)', color: 'var(--pdf-text-2)' });
  });

  it('leaves any other colour, and any other variant, to Mantine', () => {
    expect(semanticName('gray')).toBeNull();
    expect(resolve({ color: 'gray', variant: 'filled' })).toEqual(defaultVariantColorsResolver({ theme: merged, color: 'gray', variant: 'filled' }));
    expect(resolve({ color: 'negative', variant: 'default' })).toEqual(defaultVariantColorsResolver({ theme: merged, color: 'negative', variant: 'default' }));
  });
});
