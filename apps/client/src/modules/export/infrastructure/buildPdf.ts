////////////////////////////////////////////////////////////////////////////////??PACKAGES
import fontkit from '@pdf-lib/fontkit';
////////////////////////////////////////////////////////////////////////////////??CONTEXTS
import { applyMatrix, invert, rectToPdfWith, totalRotation, viewTransform, visibleBox, type EditorElement, type Page } from '../../document';
import { inDrawOrder, kindOf, stepsAt, type ExportCtx, type ExportOptions, type ExportRun, type ExportState } from '../../workspace';
////////////////////////////////////////////////////////////////////////////////?USE-CASES
import { splitRedacted } from '../application/redacted';
import { chooseStrategy, picturedPages } from '../application/strategy';
////////////////////////////////////////////////////////////////////////////////////?INFRA
import { keepOriginal, rebuild, type Assembled } from './assemble';
import { createFontResolver } from './fonts';
////////////////////////////////////////////////////////////////////////////////////////??

/** Writes the open document, with everything that was done to it, as a PDF. */
export const buildPdf = (state: ExportState, options: ExportOptions = {}): Promise<Uint8Array> => writePdf(state, options, false);

/**
 * One page as it looks under its redactions: the original, its filled fields, its edited text and whatever was added
 * before a redaction. It is only ever pictured, and none of it is in the download.
 */
const flattenPage = (state: ExportState, page: Page): Promise<Uint8Array> => {
  const fields = state.formFields[page.id];
  return writePdf(
    { ...state, pages: [page], elements: splitRedacted(state, page.id).covered, formFields: fields ? { [page.id]: fields } : {}, decorations: {} },
    { pageIds: [page.id], flattenForms: true },
    true,
  );
};

const pagesFor = (state: ExportState, order: readonly Page[], { out, pdfPages }: Assembled, pictured: ReadonlySet<string>): ExportCtx[] => {
  const embedFont = createFontResolver(out);
  const made = new Map<string, Promise<unknown>>();
  const once = <T>(key: string, make: () => Promise<T>): Promise<T> => {
    const value = (made.get(key) as Promise<T> | undefined) ?? make();
    made.set(key, value);
    return value;
  };

  return order.flatMap(modelPage => {
    const page = pdfPages.get(modelPage.id);
    if (!page) return [];
    // A picture was made upright, so what is drawn over it is not turned.
    const isPicture = pictured.has(modelPage.id);
    const rotation = isPicture ? 0 : totalRotation(modelPage);
    const toDisplay = viewTransform(visibleBox(page.getMediaBox(), page.getCropBox()), rotation);
    const toFile = invert(toDisplay);
    return [
      {
        out,
        page,
        modelPage,
        state,
        linesById: state.linesById,
        blocksById: state.blocksById,
        totalRotation: rotation,
        toPdf: (x, y) => applyMatrix(toFile, x, y),
        rectToPdf: (x, y, w, h) => rectToPdfWith(toFile, x, y, w, h),
        embedFont,
        once,
        refForPage: pageId => pdfPages.get(pageId)?.ref,
      } satisfies ExportCtx,
    ];
  });
};

const drawElement = async (el: EditorElement, ctx: ExportCtx): Promise<void> => {
  try {
    await kindOf(el)?.draw(el, ctx);
  } catch (error) {
    // The rest of the document is worth having without it.
    console.warn(`Could not draw ${el.type} element`, error);
  }
};

const writePdf = async (state: ExportState, options: ExportOptions, cleanAll: boolean): Promise<Uint8Array> => {
  const pageIds = options.pageIds?.length ? options.pageIds : state.pages.map(page => page.id);
  const order = pageIds.flatMap(id => state.pages.filter(page => page.id === id));
  if (!order.length) throw new Error('No pages to export.');

  const strategy = cleanAll ? 'rebuild' : chooseStrategy(state, pageIds);
  // Under `cleanAll` this page is on its way to becoming a picture, and has no redactions of its own.
  const pictured = new Set(picturedPages(state, pageIds));
  const assembled =
    strategy === 'inplace' ? await keepOriginal(state, order) : await rebuild(state, order, options, cleanAll, page => flattenPage(state, page));
  const { out, cleaned } = assembled;
  out.registerFontkit(fontkit);
  const pages = pagesFor(state, order, assembled, pictured);
  const run: ExportRun = { out, state, options, strategy, pages, pictured, cleaned };

  for (const step of stepsAt('beforeDrawing')) await step.run(run);

  // On a picture, only what lies over its redactions is still drawn.
  const onTop = new Set([...pictured].flatMap(pageId => splitRedacted(state, pageId).onTop));
  const drawn = inDrawOrder(state.elements).filter(el => !pictured.has(el.pageId) || onTop.has(el));
  for (const [i, ctx] of pages.entries()) {
    options.onProgress?.('Drawing edits…', 0.4 + (i / pages.length) * 0.5);
    for (const el of drawn) if (el.pageId === ctx.modelPage.id) await drawElement(el, ctx);
    for (const step of stepsAt('onPage')) await step.run(run, ctx, i);
  }

  options.onProgress?.('Writing file…', 0.95);
  for (const step of stepsAt('finalize')) await step.run(run);
  // The form step has drawn the answers. pdf-lib would try the ones again that could not be drawn, and give up the file.
  let bytes = await out.save({ updateFieldAppearances: false });
  for (const step of stepsAt('postSave')) bytes = await step.run(bytes, options);
  return bytes;
};
