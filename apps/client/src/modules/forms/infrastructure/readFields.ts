////////////////////////////////////////////////////////////////////////////////??CONTEXTS
import { addRotation, normRect, type FormField, type FormFieldType, type PDFDocumentProxy, type PDFPageProxy, type PageViewport } from '../../document';
//////////////////////////////////////////////////////////////////////////////////??DOMAIN
import { LEAST_SIDE } from '../domain/fields';
////////////////////////////////////////////////////////////////////////////////////?INFRA
import { boxesOff } from './boxesOff';
////////////////////////////////////////////////////////////////////////////////////////??

interface PdfJsAnnotation {
  id: string;
  subtype?: string;
  fieldType?: string | null;
  fieldName?: string;
  rect: number[];
  fieldValue?: string | string[] | null;
  defaultFieldValue?: string | null;
  readOnly?: boolean;
  hidden?: boolean;
  multiLine?: boolean;
  maxLen?: number | null;
  checkBox?: boolean;
  radioButton?: boolean;
  pushButton?: boolean;
  combo?: boolean;
  exportValue?: string;
  buttonValue?: string;
  alternativeText?: string;
  required?: boolean;
  rotation?: number;
  options?: { exportValue: string; displayValue: string }[];
}

function typeOf(a: PdfJsAnnotation): FormFieldType | null {
  if (a.fieldType === 'Tx') return 'text';
  if (a.fieldType === 'Btn') {
    if (a.pushButton) return null;
    return a.radioButton ? 'radio' : 'checkbox';
  }
  if (a.fieldType === 'Ch') return a.combo ? 'combo' : 'list';
  return null;
}

/** Those that nobody sees, because their layer is off. When that cannot be found out, all of them are taken to be seen. */
const unseenAmong = async (fields: readonly FormField[], page: PDFPageProxy, doc: PDFDocumentProxy): Promise<ReadonlySet<string>> => {
  try {
    return await boxesOff(
      page,
      doc,
      fields.map(({ id, type }) => ({ id, answer: type === 'checkbox' || type === 'radio' || 'x' })),
    );
  } catch {
    return new Set();
  }
};

/**
 * Read the fields of a page that somebody could fill in, and those that nobody could, which say so. Geometry comes back in
 * the page's display space at the current rotation, the same space elements live in.
 */
export async function extractFormFields(page: PDFPageProxy, viewport: PageViewport, pageId: string, doc: PDFDocumentProxy): Promise<FormField[]> {
  let annotations: PdfJsAnnotation[];
  try {
    annotations = (await page.getAnnotations({ intent: 'display' })) as PdfJsAnnotation[];
  } catch {
    return [];
  }

  const fields: FormField[] = [];
  for (const a of annotations) {
    if (a.subtype !== 'Widget') continue;
    const type = typeOf(a);
    if (!type) continue;

    const [x1, y1, x2, y2] = viewport.convertToViewportRectangle(a.rect);
    const rect = normRect({ x: x1, y: y1, w: x2 - x1, h: y2 - y1 });
    // pdf.js calls one hidden as well that is for paper alone. One without a name is seen, but nothing can be typed under it.
    const isHidden = a.hidden || rect.w < LEAST_SIDE || rect.h < LEAST_SIDE;
    const isOff = isHidden || !a.fieldName;

    const on = a.exportValue ?? a.buttonValue ?? 'Yes';
    const checked = type === 'checkbox' || type === 'radio' ? a.fieldValue === on : false;

    fields.push({
      id: a.id,
      pageId,
      name: a.fieldName ?? '',
      type,
      rect,
      defaultValue:
        type === 'checkbox' || type === 'radio' ? checked : type === 'list' ? toArray(a.fieldValue) : String(a.fieldValue ?? a.defaultFieldValue ?? ''),
      options: a.options?.map(o => ({ value: o.exportValue, label: o.displayValue })),
      exportValue: type === 'checkbox' || type === 'radio' ? on : undefined,
      readOnly: !!a.readOnly,
      required: !!a.required,
      multiline: !!a.multiLine,
      // A name is often no more than a number in brackets. What the form says it is for is kept apart from it.
      label: a.alternativeText?.trim() || undefined,
      angle: addRotation(0, viewport.rotation - (a.rotation ?? 0)),
      // pdf.js reports 0 for "no limit"; passing that through as a maxlength
      // would make the field reject every keystroke.
      maxLen: a.maxLen && a.maxLen > 0 ? a.maxLen : undefined,
      ...(isOff && { isOff }),
      ...(isHidden && { isHidden }),
    });
  }
  const unseen = await unseenAmong(
    fields.filter(({ isHidden }) => !isHidden),
    page,
    doc,
  );
  return fields.map(field => (unseen.has(field.id) ? { ...field, isOff: true, isHidden: true } : field));
}

const toArray = (v: string | string[] | null | undefined): string[] => (Array.isArray(v) ? v : v ? [v] : []);
