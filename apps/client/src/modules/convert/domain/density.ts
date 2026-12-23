//////////////////////////////////////////////////////////////////////////////////??DOMAIN
import { crc32 } from './crc32';
////////////////////////////////////////////////////////////////////////////////////////??

const INCH = 0.0254;
const PNG_START = 8;

/** How large a picture is on paper, in a chunk of its own that comes before the pixels. */
const withPngDensity = (png: Uint8Array, dpi: number): Uint8Array => {
  // The header is always first, and always of one length.
  const at = PNG_START + 12 + 13;
  const chunk = new Uint8Array(12 + 9);
  const view = new DataView(chunk.buffer);
  view.setUint32(0, 9);
  chunk.set(
    [...'pHYs'].map(letter => letter.charCodeAt(0)),
    4,
  );
  const perMetre = Math.round(dpi / INCH);
  view.setUint32(8, perMetre);
  view.setUint32(12, perMetre);
  chunk[16] = 1;
  view.setUint32(17, crc32(chunk.subarray(4, 17)));
  const whole = new Uint8Array(png.length + chunk.length);
  whole.set(png.subarray(0, at));
  whole.set(chunk, at);
  whole.set(png.subarray(at), at + chunk.length);
  return whole;
};

const says = (bytes: Uint8Array, at: number, word: string): boolean => [...word].every((letter, i) => bytes[at + i] === letter.charCodeAt(0));

const withJpegDensity = (jpeg: Uint8Array, dpi: number): Uint8Array => {
  if (!says(jpeg, 6, 'JFIF')) return jpeg;
  const whole = jpeg.slice();
  const view = new DataView(whole.buffer);
  whole[13] = 1;
  view.setUint16(14, dpi);
  view.setUint16(16, dpi);
  return whole;
};

/**
 * A picture that knows how fine it is. A browser leaves that out, and a page at 300 dots to the inch would then be printed
 * four times as large as it was.
 */
export const withDensity = (picture: Uint8Array, dpi: number): Uint8Array => {
  if (says(picture, 1, 'PNG')) return says(picture, PNG_START + 25 + 4, 'pHYs') ? picture : withPngDensity(picture, Math.round(dpi));
  return withJpegDensity(picture, Math.round(dpi));
};
