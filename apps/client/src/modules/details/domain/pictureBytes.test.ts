//////////////////////////////////////////////////////////////////////////////////??DOMAIN
import { bareJpeg, bareJpeg2000 } from './pictureBytes';
////////////////////////////////////////////////////////////////////////////////////////??

const bytesOf = (text: string): number[] => Array.from(text, letter => letter.charCodeAt(0));
const segment = (code: number, text: string): number[] => [0xff, code, 0, text.length + 2, ...bytesOf(text)];
const START = [0xff, 0xd8];
const END = [0xff, 0xd9];
/** Points that have a mark in them, and a number that is written as one. */
const SCAN = [...segment(0xda, 'how'), 1, 2, 0xff, 0, 3, 0xff, 0xd3, 4];
const NEEDED = [...segment(0xe0, 'JFIF\0..'), ...segment(0xdb, 'tables'), ...segment(0xee, 'Adobe..')];

const jpeg = (...parts: number[][]): Uint8Array => Uint8Array.from(parts.flat());

describe('a JPEG', () => {
  it('is left with what it is drawn by', () => {
    const { bytes, hadDetails } = bareJpeg(
      jpeg(
        START,
        segment(0xe0, 'JFXX\0small'),
        NEEDED,
        segment(0xe1, 'Exif'),
        segment(0xe2, 'MPF\0'),
        segment(0xe2, 'ICC_PROFILE\0x'),
        segment(0xed, 'Photoshop'),
        segment(0xfe, 'made by'),
        segment(0xef, 'own'),
        SCAN,
        END,
        [7, 7, 7],
      ),
    );
    expect(bytes).toEqual(jpeg(START, NEEDED, segment(0xe2, 'ICC_PROFILE\0x'), SCAN, END));
    expect(hadDetails).toBe(true);
  });

  it('may be drawn in several goes, with tables between them', () => {
    const whole = [NEEDED, SCAN, segment(0xc4, 'more'), SCAN, END];
    expect(bareJpeg(jpeg(START, [0xff], segment(0xfe, 'made by'), ...whole))).toEqual({ bytes: jpeg(START, ...whole), hadDetails: false });
  });

  it('that has nothing to take out is the same one', () => {
    const plain = jpeg(START, NEEDED, SCAN, END);
    expect(bareJpeg(plain).bytes).toBe(plain);
  });

  it('that is none, or breaks off, is let be', () => {
    for (const odd of [jpeg([1, 2, 3, 4]), jpeg(START, [0xff, 0xe1, 200, 0, 1]), jpeg(START, NEEDED, SCAN)])
      expect(bareJpeg(odd)).toEqual({ bytes: odd, hadDetails: false });
  });
});

describe('a JPEG 2000', () => {
  const box = (kind: string, contents: string, length = contents.length + 8): number[] => [0, 0, 0, length, ...bytesOf(kind), ...bytesOf(contents)];
  const START_BOX = box('jP  ', '\r\n..');

  it('is left with its points and what they mean', () => {
    const points = box('jp2c', 'points', 0);
    const { bytes, hadDetails } = bareJpeg2000(jpeg(START_BOX, box('jp2h', 'size'), box('xml ', 'where'), box('uuid', 'Exif'), points));
    expect(bytes).toEqual(jpeg(START_BOX, box('jp2h', 'size'), points));
    expect(hadDetails).toBe(true);
  });

  it('may say how long a box is in eight bytes', () => {
    const long = [0, 0, 0, 1, ...bytesOf('uuid'), 0, 0, 0, 0, 0, 0, 0, 20, ...bytesOf('Exif')];
    expect(bareJpeg2000(jpeg(START_BOX, long, box('jp2c', 'points'))).bytes).toEqual(jpeg(START_BOX, box('jp2c', 'points')));
  });

  it('that has none of it, is not in boxes, or breaks off, is let be', () => {
    for (const odd of [
      jpeg(START_BOX, box('jp2c', 'points')),
      jpeg([0xff, 0x4f, 0xff, 0x51, 1, 2, 3, 4, 5]),
      jpeg(START_BOX, box('uuid', 'Exif', 90)),
      jpeg(START_BOX, box('uuid', '', 3)),
    ]) {
      expect(bareJpeg2000(odd)).toEqual({ bytes: odd, hadDetails: false });
    }
  });
});
