/** The bytes of a picture without what its maker wrote beside it, and whether there was anything of that. */
export interface Bared {
  bytes: Uint8Array;
  /** It says when, where or with what it was taken. A line about the program that packed it is taken out as well, and is not worth a word. */
  hadDetails: boolean;
}

const joined = (parts: readonly Uint8Array[]): Uint8Array => {
  const all = new Uint8Array(parts.reduce((sum, { length }) => sum + length, 0));
  let at = 0;
  for (const part of parts) {
    all.set(part, at);
    at += part.length;
  }
  return all;
};
const startsWith = (bytes: Uint8Array, at: number, word: string): boolean => [...word].every((letter, i) => bytes[at + i] === letter.charCodeAt(0));

const [START, END, SCAN, COMMENT, FILL] = [0xd8, 0xd9, 0xda, 0xfe, 0xff];
const [APP0, APP1, APP2, APP13, APP14, APP15] = [0xe0, 0xe1, 0xe2, 0xed, 0xee, 0xef];
/** How a JPEG says what colours its numbers are. Without it they come out wrong. */
const ABOUT_COLOURS = new Map([
  [APP0, 'JFIF\0'],
  [APP2, 'ICC_PROFILE\0'],
  [APP14, 'Adobe'],
]);

const isMarker = (bytes: Uint8Array, at: number): boolean => bytes[at] === 0xff && bytes[at + 1] !== 0 && bytes[at + 1] !== FILL;
/** Marks that stand among the points themselves, so that a reader can find its way again. */
const isRestart = (code: number): boolean => code >= 0xd0 && code <= 0xd7;

/**
 * A JPEG with all that is needed to draw it and nothing else: no camera, no place, no comment, no small picture, and
 * nothing after its end, where telephones put a second picture with details of its own. Its points stay as they are, bit
 * for bit. What is no JPEG, or breaks off, is given back as it was.
 */
export const bareJpeg = (bytes: Uint8Array): Bared => {
  const asItWas = { bytes, hadDetails: false };
  if (bytes[0] !== 0xff || bytes[1] !== START) return asItWas;
  const kept = [bytes.subarray(0, 2)];
  let hadDetails = false;
  let at = 2;
  while (at + 3 < bytes.length) {
    if (!isMarker(bytes, at)) {
      at += 1;
      continue;
    }
    const code = bytes[at + 1];
    if (code === END) break;
    const next = at + 2 + (bytes[at + 2] << 8) + bytes[at + 3];
    const isKept = code < APP0 || (code > APP15 && code !== COMMENT) || startsWith(bytes, at + 4, ABOUT_COLOURS.get(code) ?? '\u0100');
    hadDetails ||= code === APP1 || code === APP13;
    let end = next;
    if (code === SCAN) while (end < bytes.length && (!isMarker(bytes, end) || isRestart(bytes[end + 1]))) end += 1;
    if (end > bytes.length) return asItWas;
    if (isKept) kept.push(bytes.subarray(at, end));
    at = end;
  }
  kept.push(Uint8Array.of(0xff, END));
  const bare = joined(kept);
  return bare.length < bytes.length ? { bytes: bare, hadDetails } : asItWas;
};

/** Boxes of a JPEG 2000 that hold words and not points: XML, what only one program knows, and who has the rights. */
const WORDY = ['xml ', 'uuid', 'uinf', 'jp2i'];
const JP2_SIGNATURE = 'jP  ';

/** The same for a JPEG 2000 that is packed in boxes. */
export const bareJpeg2000 = (bytes: Uint8Array): Bared => {
  const asItWas = { bytes, hadDetails: false };
  if (!startsWith(bytes, 4, JP2_SIGNATURE)) return asItWas;
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const kept = [];
  let at = 0;
  while (at + 8 <= bytes.length) {
    const short = view.getUint32(at);
    // 0 is the rest of the file, and 1 says that the length follows in eight bytes, of which the first four are nought here.
    const length = short === 0 ? bytes.length - at : short === 1 && at + 16 <= bytes.length ? view.getUint32(at + 12) : short;
    if (length < 8 || at + length > bytes.length) return asItWas;
    if (!WORDY.some(kind => startsWith(bytes, at + 4, kind))) kept.push(bytes.subarray(at, at + length));
    at += length;
  }
  const bare = joined(kept);
  return bare.length < bytes.length ? { bytes: bare, hadDetails: true } : asItWas;
};
