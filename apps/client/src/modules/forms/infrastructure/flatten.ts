////////////////////////////////////////////////////////////////////////////////??PACKAGES
import {
  AnnotationFlags,
  PDFCheckBox,
  PDFDict,
  PDFDropdown,
  PDFName,
  PDFNull,
  PDFOptionList,
  PDFRadioGroup,
  PDFRef,
  PDFStream,
  PDFTextField,
  type PDFDocument,
  type PDFField,
  type PDFForm,
  type PDFWidgetAnnotation,
} from 'pdf-lib';
////////////////////////////////////////////////////////////////////////////////??CONTEXTS
import { onLayerOf, unitOf } from '../../export';
//////////////////////////////////////////////////////////////////////////////////??DOMAIN
import { LEAST_SIDE } from '../domain/fields';
////////////////////////////////////////////////////////////////////////////////////////??

/** Somebody who asked for it believes that nobody can change the answers, and that all of them are there. */
export const cannotFlatten = (name: string): Error =>
  new Error(`The answer in “${name}” could not be drawn, so the form cannot be flattened. Download it without flattening.`);

/**
 * Turns the fields into part of their pages, as they look now. pdf-lib does it, but gives up on the whole form at the first
 * box that has no picture of its own for the way it is, and draws nothing for one whose pictures stand in an object of
 * their own. So every box is first given exactly the one picture that a reader would show.
 */
export const flatten = (out: PDFDocument, form: PDFForm): void => {
  const nothing = out.context.register(out.context.formXObject([]));
  const units = unitsOf(out);
  for (const field of form.getFields()) {
    for (const widget of field.acroField.getWidgets()) {
      const unit = units.get(widget.dict);
      const isShown = unit !== undefined && isSeen(widget, unit);
      const look = isShown ? lookOf(out, field, widget) : undefined;
      if (isShown && !look && hasAnswer(field)) throw cannotFlatten(field.getName());
      // A dictionary of its own, because boxes that look alike may share one.
      widget.setAppearances(out.context.obj({ N: look ? onLayerOf(widget.dict, look) : nothing }));
      // One that is on no page any more shows nowhere, and pdf-lib would look for its page.
      if (unit === undefined) widget.setP(out.getPage(0).ref);
    }
  }
  form.flatten({ updateFieldAppearances: false });
  fillObjectGaps(out);
};

/**
 * Whether a reader shows anything of a box on a page of which one unit is so many points. pdf-lib draws its picture as
 * large as it is, so one without an area would be seen from then on.
 */
const isSeen = (widget: PDFWidgetAnnotation, unit: number): boolean => {
  const { width, height } = widget.getRectangle();
  if (Math.abs(width) * unit < LEAST_SIDE || Math.abs(height) * unit < LEAST_SIDE) return false;
  return !widget.hasFlag(AnnotationFlags.Hidden) && !widget.hasFlag(AnnotationFlags.NoView);
};

/** What lies on the pages, each with how many points one unit of its page is. */
const unitsOf = (out: PDFDocument): Map<unknown, number> =>
  new Map(
    out.getPages().flatMap(page => {
      const annotations = page.node.Annots();
      const unit = unitOf(page);
      return annotations ? annotations.asArray().map((_, at): [unknown, number] => [annotations.lookup(at), unit]) : [];
    }),
  );

/** Whether there is an answer that would be lost with the field. A tick is not told here: a box without a picture for it shows none. */
const hasAnswer = (field: PDFField): boolean => {
  if (field instanceof PDFTextField) {
    const value = field.acroField.getValue();
    // Text with a look of its own may have its answer there alone, which pdf-lib does not read.
    return value ? value.decodeText() !== '' : field.acroField.dict.has(PDFName.of('RV'));
  }
  return (field instanceof PDFDropdown || field instanceof PDFOptionList) && field.getSelected().some(Boolean);
};

/** How a tick box or button is now. Where it does not say so itself, its field's value does, and otherwise it is empty. */
const stateOf = (field: PDFField, widget: PDFWidgetAnnotation, pictures: PDFDict): PDFName => {
  const said = widget.getAppearanceState();
  if (said) return said;
  const value = field instanceof PDFCheckBox || field instanceof PDFRadioGroup ? field.acroField.getValue() : undefined;
  return value instanceof PDFName && pictures.has(value) ? value : PDFName.of('Off');
};

/** The picture a reader shows for a field: its only one, or of a tick box's several the one for how it is now. */
const lookOf = ({ context }: PDFDocument, field: PDFField, widget: PDFWidgetAnnotation): PDFRef | undefined => {
  const NORMAL = PDFName.of('N');
  const looks = widget.AP();
  const normal = looks?.lookup(NORMAL);
  const look = normal instanceof PDFDict ? normal.get(stateOf(field, widget, normal)) : looks?.get(NORMAL);
  return look instanceof PDFRef && context.lookup(look) instanceof PDFStream ? look : undefined;
};

/**
 * Gives every number of a removed object an empty one again. Flattening removes the form's objects, and the table
 * pdf-lib then writes has gaps where they were, which strict readers refuse.
 */
const fillObjectGaps = ({ context }: PDFDocument): void => {
  const present = new Set(context.enumerateIndirectObjects().map(([ref]) => ref.objectNumber));
  for (let n = 1; n <= context.largestObjectNumber; n += 1) if (!present.has(n)) context.assign(PDFRef.of(n), PDFNull);
};
