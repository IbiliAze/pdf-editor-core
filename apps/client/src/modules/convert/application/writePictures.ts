////////////////////////////////////////////////////////////////////////////////??CONTEXTS
import { breathe, buildPdf } from '../../export';
import type { ExportOptions, ExportState, WrittenFile } from '../../workspace';
//////////////////////////////////////////////////////////////////////////////////??DOMAIN
import { numbered } from '../domain/names';
import { USUAL_DPI } from '../domain/options';
////////////////////////////////////////////////////////////////////////////////////?INFRA
import { Archive } from '../infrastructure/archive';
import { drawPages } from '../infrastructure/drawPages';
////////////////////////////////////////////////////////////////////////////////////////??

/** How much of the time goes into the PDF that the pictures are drawn from. */
const BEFORE = 0.2;
/** As good as what was asked for: an A3 page at 300 dpi is a hair too large for a phone. */
const NEARLY = 0.95;

/** Which of its pages a file holds, by their numbers in the document. */
export const pageNumbers = ({ pages }: ExportState, pageIds: readonly string[] | undefined): number[] =>
  (pageIds?.length ? pageIds : pages.map(({ id }) => id)).flatMap(id => {
    const at = pages.findIndex(page => page.id === id);
    return at < 0 ? [] : [at + 1];
  });

/**
 * A picture of each page: one by itself, or several in a zip. They are drawn from the PDF that would be downloaded and
 * never from the original, so what was redacted is as gone from them as it is from that.
 */
export const writePictures =
  (type: 'image/png' | 'image/jpeg', extension: string) =>
  async (state: ExportState, options: ExportOptions): Promise<WrittenFile> => {
    const { pictureDpi: dpi = USUAL_DPI, onProgress, tell } = options;
    const numbers = pageNumbers(state, options.pageIds);
    const pdf = await buildPdf(state, { ...options, redactDpi: dpi, password: undefined, onProgress: (message, done) => onProgress?.(message, done * BEFORE) });

    const archive = new Archive();
    const coarser: number[] = [];
    onProgress?.(`Drawing page 1 of ${numbers.length}…`, BEFORE);
    for await (const { index, bytes, dpi: drawnAt } of drawPages(pdf, type, dpi)) {
      if (drawnAt < dpi * NEARLY) coarser.push(numbers[index]);
      if (numbers.length === 1) {
        if (coarser.length) tell?.(`The page is very large, so its picture has ${Math.floor(drawnAt)} dpi.`);
        return { bytes };
      }
      archive.add(numbered(options.fileName || state.fileName, numbers[index], state.pages.length, extension), bytes);
      if (index + 1 < numbers.length) onProgress?.(`Drawing page ${index + 2} of ${numbers.length}…`, BEFORE + ((1 - BEFORE) * (index + 1)) / numbers.length);
      await breathe();
    }
    if (coarser.length) tell?.(`Very large pages have fewer than ${dpi} dpi: ${coarser.join(', ')}.`);
    return { bytes: archive.finish(), extension: 'zip', mime: 'application/zip' };
  };
