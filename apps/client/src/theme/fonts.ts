////////////////////////////////////////////////////////////////////////////////??PACKAGES
import localFont from 'next/font/local';
////////////////////////////////////////////////////////////////////////////////////////??

/**
 * Eight Mile Sans, the family's typeface: OFL 1.1 (`fonts/OFL-EightMileSans.txt`), bundled as its one variable face so
 * the page links nothing off-site. The root layout puts the variable on `<html>`; the theme names the variable, so the
 * theme stays importable where next/font is not (the tests). `adjustFontFallback: false` keeps next/font from slipping
 * a metric-matched Arial in front of the system fonts that draw what this face lacks.
 */
export const eightMileSans = localFont({
  src: './fonts/EightMileSans-Variable.woff2',
  weight: '100 900',
  display: 'swap',
  adjustFontFallback: false,
  variable: '--font-eight-mile-sans',
});
