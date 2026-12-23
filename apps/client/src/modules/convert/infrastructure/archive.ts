//////////////////////////////////////////////////////////////////////////////////??DOMAIN
import { crc32 } from '../domain/crc32';
////////////////////////////////////////////////////////////////////////////////////////??

interface Entry {
  name: Uint8Array;
  crc: number;
  size: number;
  at: number;
}

const VERSION = 20;
/** The names are in UTF-8. */
const UTF8 = 0x0800;

/** The day and the time as DOS wrote them, which is how a zip still does: to two seconds. */
const stampOf = (date: Date): number =>
  (((date.getFullYear() - 1980) << 25) |
    ((date.getMonth() + 1) << 21) |
    (date.getDate() << 16) |
    (date.getHours() << 11) |
    (date.getMinutes() << 5) |
    (date.getSeconds() >> 1)) >>>
  0;

/** Numbers one after the other, each in so many bytes, the lowest first. */
const packed = (...numbers: [value: number, bytes: 2 | 4][]): Uint8Array => {
  const view = new DataView(new ArrayBuffer(numbers.reduce((sum, [, bytes]) => sum + bytes, 0)));
  let at = 0;
  for (const [value, bytes] of numbers) {
    if (bytes === 2) view.setUint16(at, value, true);
    else view.setUint32(at, value, true);
    at += bytes;
  }
  return new Uint8Array(view.buffer);
};

/**
 * A zip, made file by file. What goes into it is packed already or is small, so it is only put together. Each file is
 * handed to the browser as it comes, which need not keep it in its memory.
 */
export class Archive {
  private readonly parts: Blob[] = [];
  private readonly entries: Entry[] = [];
  private at = 0;

  constructor(private readonly now: Date = new Date()) {}

  /** What both the file itself and the list at the end say of it. */
  private described({ name, crc, size }: Entry): [number, 2 | 4][] {
    return [
      [VERSION, 2],
      [UTF8, 2],
      [0, 2],
      [stampOf(this.now), 4],
      [crc, 4],
      [size, 4],
      [size, 4],
      [name.length, 2],
      [0, 2],
    ];
  }

  private write(...parts: Uint8Array[]): void {
    this.parts.push(new Blob(parts as BlobPart[]));
    for (const { length } of parts) this.at += length;
  }

  add(name: string, bytes: Uint8Array): void {
    const entry: Entry = { name: new TextEncoder().encode(name), crc: crc32(bytes), size: bytes.length, at: this.at };
    this.entries.push(entry);
    this.write(packed([0x04034b50, 4], ...this.described(entry)), entry.name, bytes);
  }

  finish(): Blob {
    const from = this.at;
    for (const entry of this.entries) {
      // Between the two: no comment, on the first disk, of no kind in particular.
      this.write(packed([0x02014b50, 4], [VERSION, 2], ...this.described(entry), [0, 2], [0, 2], [0, 2], [0, 4], [entry.at, 4]), entry.name);
    }
    const count = this.entries.length;
    this.write(packed([0x06054b50, 4], [0, 2], [0, 2], [count, 2], [count, 2], [this.at - from, 4], [from, 4], [0, 2]));
    return new Blob(this.parts);
  }
}
