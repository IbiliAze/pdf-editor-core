////////////////////////////////////////////////////////////////////////////////??PACKAGES
import { PDFDocument } from 'pdf-lib';
////////////////////////////////////////////////////////////////////////////////////??TEST
import { blankPages } from '../../../test/editor';
////////////////////////////////////////////////////////////////////////////////??CONTEXTS
import type { Page } from '../../document';
import type { ExportRun } from '../../workspace';
////////////////////////////////////////////////////////////////////////////////////?INFRA
import { tellCropped } from './tellCropped';
////////////////////////////////////////////////////////////////////////////////////////??

const told = async (redacted: string[], change: (pages: Page[], file: PDFDocument) => void): Promise<unknown[][]> => {
  const file = await PDFDocument.create();
  const models = blankPages(3);
  for (const _page of models) file.addPage([300, 400]);
  change(models, file);
  const tell = vi.fn();
  const pages = models.map((modelPage, i) => ({ modelPage, page: file.getPage(i) }));
  await tellCropped({ pages, pictured: new Set(redacted), state: { pages: models }, options: { tell } } as unknown as ExportRun);
  return tell.mock.calls;
};
const crop = { x: 10, y: 10, w: 50, h: 50 };

describe('what is cut off a page of a redacted document', () => {
  it('is said to be in the file still, whether it was cut off here or before', async () => {
    const both = (pages: Page[], file: PDFDocument) => {
      pages[1] = { ...pages[1], crop };
      file.getPage(2).setCropBox(20, 20, 200, 300);
    };
    expect(await told(['p1'], both)).toEqual([
      ['Pages 2 and 3 are cropped, and what is cut off there is still in the file. If it has to go, redact something on those pages as well.', true],
    ]);
  });

  it('is gone from a page that is a picture now', async () => {
    const one = (pages: Page[]) => {
      pages[0] = { ...pages[0], crop };
      pages[2] = { ...pages[2], crop };
    };
    expect(await told(['p1'], one)).toEqual([
      ['Page 3 is cropped, and what is cut off there is still in the file. If it has to go, redact something on that page as well.', true],
    ]);
  });

  it('is not spoken of when nothing was redacted, or nothing is cut off', async () => {
    expect(await told([], pages => void (pages[0] = { ...pages[0], crop }))).toEqual([]);
    // A box as large as the page, or larger, cuts nothing off.
    expect(await told(['p1'], (_pages, file) => file.getPage(1).setCropBox(-5, -5, 400, 500))).toEqual([]);
  });
});
