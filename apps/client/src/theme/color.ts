/**
 * Colour arithmetic for the tokens: reading `#RRGGBB` and `#RRGGBBAA`, painting one colour over another as a browser
 * composites (in sRGB), and WCAG 2.x contrast. axe cannot measure text over `backdrop-filter`, so `glass.test.tsx` and
 * `tokens.test.ts` hold contrast with these sums instead, from the same values the browser paints.
 */

export type Rgb = readonly [number, number, number];

/** A token colour: its channels and its opacity (1 for `#RRGGBB`). */
export const parseHex = (hex: string): { rgb: Rgb; alpha: number } => {
  const match = /^#([0-9a-f]{6})([0-9a-f]{2})?$/i.exec(hex);
  if (!match) throw new Error(`${hex} is not a #RRGGBB or #RRGGBBAA colour`);
  const digits = match[1] ?? '';
  const rgb = [0, 2, 4].map(i => Number.parseInt(digits.slice(i, i + 2), 16)) as unknown as Rgb;
  return { rgb, alpha: match[2] === undefined ? 1 : Number.parseInt(match[2], 16) / 255 };
};

export const toHex = (rgb: Rgb): string =>
  `#${rgb
    .map(c => Math.round(c).toString(16).padStart(2, '0'))
    .join('')
    .toUpperCase()}`;

/** `colour` at `alpha` (times its own opacity) painted over the opaque `ground`. */
export const composite = (colour: string, alpha: number, ground: string): string => {
  const top = parseHex(colour);
  const bottom = parseHex(ground).rgb;
  const a = alpha * top.alpha;
  return toHex(top.rgb.map((c, i) => c * a + (bottom[i] ?? 0) * (1 - a)) as unknown as Rgb);
};

/** A see-through token over the opaque `ground`, as the browser paints it. */
export const over = (colour: string, ground: string): string => composite(colour, 1, ground);

/** `rgb(r g b / a%)`: how the CSS variables write a colour at an opacity. */
export const rgba = (hex: string, alpha: number): string => {
  const [r, g, b] = parseHex(hex).rgb;
  return `rgb(${r} ${g} ${b} / ${Math.round(alpha * 1000) / 10}%)`;
};

const channel = (value: number): number => {
  const c = value / 255;
  return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
};

/** Relative luminance, of an opaque colour only: paint a see-through one over its ground first (`over`). */
export const luminance = (hex: string): number => {
  const { rgb, alpha } = parseHex(hex);
  if (alpha < 1) throw new Error(`${hex} is see-through: measure it over its ground`);
  const [r, g, b] = rgb.map(channel);
  return 0.2126 * (r ?? 0) + 0.7152 * (g ?? 0) + 0.0722 * (b ?? 0);
};

export const contrast = (a: string, b: string): number => {
  const [light, dark] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return ((light ?? 0) + 0.05) / ((dark ?? 0) + 0.05);
};
