/** How much is given up for a smaller file. */
export type Smaller = 'light' | 'medium' | 'strong';

declare module '../../workspace/application/contracts' {
  interface ExportOptions {
    smaller?: Smaller;
  }
}

export interface Level {
  /** As fine as a picture is kept, in dots to the inch of the page. */
  dpi: number;
  /** Of a JPEG, from 0 to 1. */
  quality: number;
  /** A JPEG with fewer bits to a point than this has given up as much already. */
  bitsPerPoint: number;
  /** Whether pictures of few colours, such as drawings and screenshots, may become a JPEG when that is smaller. */
  isRough: boolean;
}

export const LEVELS: Record<Smaller, Level> = {
  light: { dpi: 220, quality: 0.85, bitsPerPoint: 1.6, isRough: false },
  medium: { dpi: 150, quality: 0.72, bitsPerPoint: 0.9, isRough: false },
  strong: { dpi: 96, quality: 0.5, bitsPerPoint: 0.5, isRough: true },
};

export interface Size {
  width: number;
  height: number;
}

/** A picture that is hardly finer than it has to be is let be: to scale it would blur it and save next to nothing. */
const HARDLY = 1.25;
const POINTS_PER_INCH = 72;

/** How many points a picture is to have, when it is shown so large at the most, in points of the page. */
export const sizeFor = ({ width, height }: Size, shown: Size, { dpi }: Level): Size => {
  const scale = Math.max((shown.width * dpi) / POINTS_PER_INCH / width, (shown.height * dpi) / POINTS_PER_INCH / height);
  if (scale * HARDLY >= 1) return { width, height };
  return { width: Math.max(1, Math.round(width * scale)), height: Math.max(1, Math.round(height * scale)) };
};

const UNITS = [
  { bytes: 1e6, name: 'MB' },
  { bytes: 1e3, name: 'KB' },
];

/** `4.1 MB`, as a file manager tells it. */
export const sizeInWords = (bytes: number): string => {
  const { bytes: unit, name } = UNITS.find(each => bytes >= each.bytes * 0.9995) ?? { bytes: 1, name: 'bytes' };
  const amount = bytes / unit;
  return `${amount.toFixed(name === 'MB' && amount < 99.95 ? 1 : 0)} ${name}`;
};
