////////////////////////////////////////////////////////////////////////////////??PACKAGES
import fontkit from '@pdf-lib/fontkit';
import { PDFName, PDFNumber, type PDFPage } from 'pdf-lib';
////////////////////////////////////////////////////////////////////////////////??CONTEXTS
import { applyMatrix, invert, rectToPdfWith, totalRotation, viewTransform, visibleBox, windowOf, type EditorElement, type Page } from '../../document';
import { inDrawOrder, kindOf, stepsAt, type ExportCtx, type ExportOptions, type ExportRun, type ExportState } from '../../workspace';
////////////////////////////////////////////////////////////////////////////////?USE-CASES
import { splitRedacted } from '../application/redacted';
import { chooseStrategy, picturedPages } from '../application/strategy';
////////////////////////////////////////////////////////////////////////////////////?INFRA
import { keepOriginal, rebuild, type Assembled } from './assemble';
import { aboutMissing, createFontResolver, FontNotLoaded } from './fonts';
////////////////////////////////////////////////////////////////////////////////////////??

/** Writes the open document, with everything that was done to it, as a PDF. */
export const buildPdf = (state: ExportState, options: ExportOptions = {}): Promise<Uint8Array> => writePdf(state, options);

/**
 * One page as it looks under its redactions: the original, its filled fields, its edited text and whatever was added
 * before a redaction. It is only ever pictured, and none of it is in the download.
 */
const flattenPage = (state: ExportState, page: Page, { tell }: ExportOptions): Promise<Uint8Array> => {
  const fields = state.formFields[page.id];
  // The boxes are put on the picture by the coordinates of the whole page.
  const { crop: _window, ...wholePage } = page;
  return writePdf(
    { ...state, pages: [wholePage], elements: splitRedacted(state, page.id).covered, formFields: fields ? { [page.id]: fields } : {}, decorations: {} },
    { pageIds: [page.id], flattenForms: true, tell },
    state,
  );
};

/** How many points one unit of a page is. pdf.js shows the page that much larger. */
export const unitOf = (page: PDFPage): number => {
  const unit = page.node.lookup(PDFName.of('UserUnit'));
  return unit instanceof PDFNumber && unit.asNumber() > 0 ? unit.asNumber() : 1;
};

const pagesFor = (
  state: ExportState,
  order: readonly Page[],
  { out, pdfPages, annotations }: Assembled,
  pictured: ReadonlySet<string>,
  onMissing: (characters: string[]) => void,
  whole?: ExportState,
): ExportCtx[] => {
  const embedFont = createFontResolver(out, onMissing);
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
    const unit = unitOf(page);
    const toDisplay = viewTransform(visibleBox(page.getMediaBox(), page.getCropBox()), rotation, unit);
    const toFile = invert(toDisplay);
    return [
      {
        out,
        page,
        modelPage,
        window: windowOf(whole?.pages.find(({ id }) => id === modelPage.id) ?? modelPage),
        state,
        linesById: state.linesById,
        blocksById: state.blocksById,
        totalRotation: rotation,
        unit,
        toPdf: (x, y) => applyMatrix(toFile, x, y),
        rectToPdf: (x, y, w, h) => rectToPdfWith(toFile, x, y, w, h),
        embedFont,
        once,
        refForPage: pageId => pdfPages.get(pageId)?.ref,
        annotations: annotations.get(modelPage.id) ?? new Map(),
      } satisfies ExportCtx,
    ];
  });
};

const drawElement = async (el: EditorElement, ctx: ExportCtx, pages: readonly Page[], { tell }: ExportOptions): Promise<void> => {
  try {
    await kindOf(el)?.draw(el, ctx);
  } catch (error) {
    if (error instanceof FontNotLoaded) throw error;
    // The rest of the document is worth having without it, and somebody has to know that it is not there.
    console.warn(`Could not draw ${el.type} element`, error);
    tell?.(`Something you added to page ${pages.findIndex(({ id }) => id === el.pageId) + 1} could not be written, and is missing from the file.`, true);
  }
};

/** `whole` is the document that a page is taken from which is to become a picture. Such a page is cut loose from its file first. */
const writePdf = async (asked: ExportState, options: ExportOptions, whole?: ExportState): Promise<Uint8Array> => {
  const cleanAll = whole !== undefined;
  const state = stepsAt('prepare').reduce((prepared, step) => step.run(prepared, options, cleanAll), asked);
  const pageIds = options.pageIds?.length ? options.pageIds : state.pages.map(page => page.id);
  const order = pageIds.flatMap(id => state.pages.filter(page => page.id === id));
  if (!order.length) throw new Error('No pages to export.');

  const strategy = cleanAll ? 'rebuild' : chooseStrategy(state, pageIds);
  // Under `cleanAll` this page is on its way to becoming a picture, and has no redactions of its own.
  const pictured = new Set(picturedPages(state, pageIds));
  const assembled =
    strategy === 'inplace' ? await keepOriginal(state, order) : await rebuild(state, order, options, cleanAll, page => flattenPage(state, page, options));
  const { out, cleaned } = assembled;
  out.registerFontkit(fontkit);
  const missing = new Set<string>();
  const pages = pagesFor(state, order, assembled, pictured, characters => characters.forEach(character => missing.add(character)), whole);
  const run: ExportRun = { out, state, options, strategy, pages, pictured, cleaned, forPicture: cleanAll };

  for (const step of stepsAt('beforeDrawing')) await step.run(run);

  // On a picture, only what lies over its redactions is still drawn.
  const onTop = new Set([...pictured].flatMap(pageId => splitRedacted(state, pageId).onTop));
  const drawn = inDrawOrder(state.elements).filter(el => !pictured.has(el.pageId) || onTop.has(el));
  for (const [i, ctx] of pages.entries()) {
    options.onProgress?.('Drawing edits…', 0.4 + (i / pages.length) * 0.5);
    for (const el of drawn) if (el.pageId === ctx.modelPage.id) await drawElement(el, ctx, (whole ?? state).pages, options);
    for (const step of stepsAt('onPage')) await step.run(run, ctx, i);
  }

  if (missing.size) options.tell?.(aboutMissing([...missing]), true);
  options.onProgress?.('Writing file…', 0.95);
  for (const step of stepsAt('finalize')) await step.run(run);
  // The form step has drawn the answers. pdf-lib would try the ones again that could not be drawn, and give up the file.
  let bytes = await out.save({ updateFieldAppearances: false });
  for (const step of stepsAt('postSave')) bytes = await step.run(bytes, options);
  return bytes;
};
