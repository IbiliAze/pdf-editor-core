////////////////////////////////////////////////////////////////////////////////??CONTEXTS
import { pdfjsLib, type PDFDocumentProxy, type PDFPageProxy } from '../../document';
////////////////////////////////////////////////////////////////////////////////////////??

/** The box of a field, and an answer that something is drawn for. */
interface Answered {
  id: string;
  answer: string | true;
}

/**
 * Which of these boxes are on a layer that is off. pdf.js does not say it of a box, but it draws each within its layer. It
 * draws nothing for one that is empty, so for this drawing, which nobody sees, every one has an answer. That leaves two it
 * cannot tell of: a tick box without a picture for being on, and a field for a password without any.
 */
export const boxesOff = async (page: PDFPageProxy, doc: PDFDocumentProxy, boxes: readonly Answered[]): Promise<ReadonlySet<string>> => {
  const off = new Set<string>();
  const layers = await doc.getOptionalContentConfig();
  if (!boxes.length || !layers.getGroups()) return off;

  const { annotationStorage } = doc;
  for (const { id, answer } of boxes) annotationStorage.setValue(id, { value: answer });
  const drawing = page.getOperatorList({ annotationMode: pdfjsLib.AnnotationMode.ENABLE_STORAGE });
  // They went with the request, and are for no other.
  for (const { id } of boxes) annotationStorage.remove(id);

  const { OPS } = pdfjsLib;
  const { fnArray, argsArray } = await drawing;
  /** Of the marked parts that one is in, whether each is shown. */
  const parts: boolean[] = [];
  for (const [i, operator] of fnArray.entries()) {
    const [first, layer] = (argsArray[i] ?? []) as [string, unknown];
    if (operator === OPS.beginMarkedContent) parts.push(true);
    else if (operator === OPS.beginMarkedContentProps) parts.push(first !== 'OC' || layers.isVisible(layer));
    else if (operator === OPS.endMarkedContent) parts.pop();
    else if (operator === OPS.beginAnnotation && parts.includes(false)) off.add(first);
  }
  return off;
};
