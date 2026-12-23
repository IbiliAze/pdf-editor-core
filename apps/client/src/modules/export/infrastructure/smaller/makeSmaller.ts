////////////////////////////////////////////////////////////////////////////////??PACKAGES
import { PDFDocument } from 'pdf-lib';
////////////////////////////////////////////////////////////////////////////////??CONTEXTS
import type { ExportOptions } from '../../../workspace';
//////////////////////////////////////////////////////////////////////////////////??DOMAIN
import { LEVELS, sizeInWords } from '../../domain/smaller';
////////////////////////////////////////////////////////////////////////////////////?INFRA
import { breathe } from '../breathe';
import { Drawer } from './draw';
import { Recompressor } from './recompress';
import { shownSizes } from './shownSizes';
import { pack, shareSame, sweep } from './tidy';
////////////////////////////////////////////////////////////////////////////////////////??

/** Where the bar is when the file is written, and this begins. */
const FROM = 0.95;
/** What the rest has taken by then, as a part of all the time it takes. The pictures are most of the work. */
const REST = 0.3;

/** The same wishes, with a bar that leaves room for the pictures when they are to be made smaller. */
export const withRoomFor = (options: ExportOptions): ExportOptions => {
  const { smaller, onProgress } = options;
  if (!smaller || !onProgress) return options;
  return {
    ...options,
    onProgress: (message, done) => onProgress(message, done <= FROM ? (done / FROM) * REST : REST + ((done - FROM) / (1 - FROM)) * (1 - REST)),
  };
};

/** Writes the finished file again with less in it, when somebody asked for that. It is never larger than it was. */
export const makeSmaller = async (bytes: Uint8Array, { smaller, onProgress, tell }: ExportOptions): Promise<Uint8Array> => {
  if (!smaller) return bytes;
  onProgress?.('Looking for what can be smaller…', FROM);
  await breathe();
  const doc = await PDFDocument.load(bytes, { updateMetadata: false });
  shareSame(doc);

  const shown = [...shownSizes(doc)];
  const drawer = new Drawer();
  const recompressor = new Recompressor(doc, drawer, LEVELS[smaller]);
  try {
    for (const [i, [ref, size]] of shown.entries()) {
      onProgress?.(`Making picture ${i + 1} of ${shown.length} smaller…`, FROM + ((1 - FROM) * i) / shown.length);
      try {
        await recompressor.rewrite(ref, size);
      } catch (error) {
        // It stays as it was, which is what everything else here falls back on too.
        console.warn('A picture could not be made smaller', error);
      }
      await breathe();
    }
  } finally {
    drawer.end();
  }

  pack(doc);
  sweep(doc);
  const written = await doc.save({ updateFieldAppearances: false, addDefaultPage: false });
  const isSmaller = written.length < bytes.length;
  const [was, is] = [bytes, isSmaller ? written : bytes].map(({ length }) => sizeInWords(length));
  tell?.(is === was ? `There was nothing in it to make smaller, so it is still ${was}.` : `It is ${is} now, and was ${was}.`);
  return isSmaller ? written : bytes;
};
