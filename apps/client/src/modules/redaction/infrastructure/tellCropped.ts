////////////////////////////////////////////////////////////////////////////////??CONTEXTS
import { pagesSaid } from '../../document';
import type { ExportRun } from '../../workspace';
////////////////////////////////////////////////////////////////////////////////////////??

/** Less than this at an edge is a number that was rounded. */
const NOTHING = 1;

type OnePage = ExportRun['pages'][number];

const isCropped = ({ page, modelPage }: OnePage): boolean => {
  if (modelPage.crop) return true;
  const [whole, shown] = [page.getMediaBox(), page.getCropBox()];
  return (
    shown.x - whole.x > NOTHING ||
    shown.y - whole.y > NOTHING ||
    whole.x + whole.width - shown.x - shown.width > NOTHING ||
    whole.y + whole.height - shown.y - shown.height > NOTHING
  );
};

/**
 * Somebody who redacts a document takes care of what is in it. What is cut off a page is not seen, and Find does not reach
 * what a file brings cut off, so it is said that it is there. A page that became a picture has nothing around it.
 */
export const tellCropped = async ({ pages, pictured, state, options }: ExportRun): Promise<void> => {
  if (!pictured.size) return;
  const numbers = pages
    .filter(one => !pictured.has(one.modelPage.id) && isCropped(one))
    .map(({ modelPage }) => state.pages.findIndex(({ id }) => id === modelPage.id) + 1)
    .sort((a, b) => a - b);
  if (!numbers.length) return;
  const [are, those] = numbers.length > 1 ? [`Pages ${pagesSaid(numbers)} are`, 'those pages'] : [`Page ${numbers[0]} is`, 'that page'];
  options.tell?.(`${are} cropped, and what is cut off there is still in the file. If it has to go, redact something on ${those} as well.`, true);
};
