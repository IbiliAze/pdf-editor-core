////////////////////////////////////////////////////////////////////////////////??PACKAGES
import { AnnotationMode, type RenderTask } from 'pdfjs-dist';
//////////////////////////////////////////////////////////////////////////////////??DOMAIN
import { annotationNames, refIn, type FieldLooks, type FormValue } from '../domain';
////////////////////////////////////////////////////////////////////////////////////?INFRA
import type { PDFDocumentProxy, PDFPageProxy, PageViewport } from './pdfjs';
////////////////////////////////////////////////////////////////////////////////////////??

interface Widget {
  id: string;
  subtype?: string;
  contentsObj?: { str: string };
  fieldName?: string;
  checkBox?: boolean;
  radioButton?: boolean;
  exportValue?: string;
  buttonValue?: string;
}

/** What pdf.js is told of one box of a field, or of the mark of a comment: not to draw it, or what is in it. */
type Told = { noView: true } | { value: FormValue };

const answerIn = ({ checkBox, radioButton, exportValue, buttonValue }: Widget, value: FormValue): FormValue =>
  checkBox || radioButton ? value === true || (value !== '' && value === (exportValue ?? buttonValue ?? 'Yes')) : value;

/** What pdf.js calls these comments, by the names that they keep. */
const idsOf = async (pdfPage: PDFPageProxy, names: readonly string[]): Promise<string[]> => {
  if (names.every(refIn)) return [...names];
  const all = (await pdfPage.getAnnotations({ intent: 'any' })) as Widget[];
  const named = annotationNames(all.map(({ id, subtype = '', contentsObj }) => ({ ref: refIn(id), subtype, words: contentsObj?.str ?? '' })));
  return all.flatMap(({ id }, i) => (names.includes(named[i]) ? [id] : []));
};

const toldOf = async (pdfPage: PDFPageProxy, { hidden, answers, marks = [] }: FieldLooks): Promise<Map<string, Told>> => {
  const told = new Map<string, Told>();
  if (marks.length) for (const id of await idsOf(pdfPage, marks)) told.set(id, { noView: true });
  if (!hidden.length && !Object.keys(answers).length) return told;
  for (const widget of (await pdfPage.getAnnotations()) as Widget[]) {
    const { id, subtype, fieldName = '' } = widget;
    if (subtype !== 'Widget') continue;
    if (hidden.includes(fieldName)) told.set(id, { noView: true });
    else if (fieldName in answers) told.set(id, { value: answerIn(widget, answers[fieldName]) });
  }
  return told;
};

/** Draws a page of a file, with the fields of its form as they are now. */
export const drawPage = async (
  pdfjs: PDFDocumentProxy,
  pdfPage: PDFPageProxy,
  canvas: { canvasContext: CanvasRenderingContext2D; viewport: PageViewport },
  looks: FieldLooks,
): Promise<void> => {
  const told = await toldOf(pdfPage, looks);
  if (!told.size) {
    await pdfPage.render(canvas).promise;
    return;
  }
  // What it is told is kept with the document, for every page and every size it is drawn in. pdf.js takes it as the drawing
  // is asked for, so it is there for that long and no longer: the next picture may be of the same fields and show others.
  const { annotationStorage } = pdfjs;
  for (const [id, what] of told) annotationStorage.setValue(id, what);
  let drawing: RenderTask;
  try {
    drawing = pdfPage.render({ ...canvas, annotationMode: AnnotationMode.ENABLE_STORAGE });
  } finally {
    for (const id of told.keys()) annotationStorage.remove(id);
  }
  await drawing.promise;
};
