////////////////////////////////////////////////////////////////////////////////??PACKAGES
import { PDFNull, PDFRef, PDFTextField, rgb, StandardFonts, type PDFDocument, type PDFFont, type PDFForm, type PDFRadioGroup } from 'pdf-lib';
////////////////////////////////////////////////////////////////////////////////??CONTEXTS
import { wrapLines, type FormField, type FormValue } from '../../document';
import { drawDisplayText, widthOf } from '../../export';
import type { ExportCtx, ExportRun } from '../../workspace';
//////////////////////////////////////////////////////////////////////////////////??DOMAIN
import { asText, currentValue, isChosen, MULTILINE_LEAST, MULTILINE_SIZE } from '../domain/fields';
////////////////////////////////////////////////////////////////////////////////////////??

/**
 * Writes the answers into the file.
 *
 * With the original file kept, its own form is filled, so it stays a form. A new file has no form, because copying pages
 * leaves the document's catalogue behind, so there the answers are drawn on the page, as flattening would. A page that was
 * cut loose from its file has lost its fields, so every value that is not in the page itself already is drawn, typed or
 * not. One that is a picture shows its answers in it.
 */
export const fillForm = async (run: ExportRun): Promise<void> => {
  const asked = Object.keys(run.state.formValues).length > 0 || Boolean(run.options.flattenForms);
  if (run.strategy === 'inplace') {
    if (!asked) return;
    const form = formOf(run.out);
    if (form) {
      await fillOwnForm(run, form);
      return;
    }
  }
  for (const page of run.pages) {
    const { id } = page.modelPage;
    const isCleaned = run.cleaned.pageIds.has(id);
    if (run.pictured.has(id) || (!asked && !isCleaned)) continue;
    for (const field of run.state.formFields[id] ?? []) {
      if (isCleaned && run.cleaned.filled.has(`${id}\n${field.name}`)) continue;
      await drawField(page, field, currentValue(field, run.state.formValues));
    }
  }
};

const formOf = (doc: PDFDocument): PDFForm | null => {
  try {
    return doc.getForm();
  } catch {
    return null;
  }
};

const helvetica = (page: ExportCtx): Promise<PDFFont> => page.once('font:form', () => page.out.embedFont(StandardFonts.Helvetica));

/** Helvetica, as forms are set, unless it has no way to write some of the text. */
const fontFor = async (page: ExportCtx, text: string): Promise<PDFFont> => {
  const font = await helvetica(page);
  try {
    font.encodeText(text.replace(/\s/g, ' '));
    return font;
  } catch {
    return page.embedFont({ family: 'Arimo', bold: false, italic: false }, text);
  }
};

const fillOwnForm = async ({ out, state, options, pages }: ExportRun, form: PDFForm): Promise<void> => {
  // In the order of the pages, because the buttons of a radio group are matched to its options by their place.
  const fields = state.pages.flatMap(page => state.formFields[page.id] ?? []);
  for (const [name, value] of Object.entries(state.formValues)) {
    try {
      setField(form, fields, name, value);
    } catch (error) {
      // It is missing, or of another kind than the page said. The other answers are worth having without it.
      console.warn(`Could not fill the form field "${name}"`, error);
    }
  }
  const [page] = pages;
  for (const field of form.getFields()) {
    try {
      if (!field.needsAppearancesUpdate()) continue;
      const text = field instanceof PDFTextField ? (field.getText() ?? '') : '';
      const font = await fontFor(page, text || asText(state.formValues[field.getName()] ?? ''));
      if (field instanceof PDFTextField) fitMultiline(field, text, font);
      field.defaultUpdateAppearances(font);
    } catch (error) {
      // Its answer is in the file all the same, and most readers draw it themselves.
      console.warn(`Could not draw the form field "${field.getName()}"`, error);
    }
  }
  if (!options.flattenForms) return;
  try {
    form.flatten({ updateFieldAppearances: false });
    fillObjectGaps(out);
  } catch (error) {
    console.warn('Could not flatten the form', error);
  }
};

const setField = (form: PDFForm, fields: FormField[], name: string, value: FormValue): void => {
  const field = fields.find(candidate => candidate.name === name);
  if (!field) return;
  if (field.type === 'text') form.getTextField(name).setText(asText(value));
  else if (field.type === 'combo') form.getDropdown(name).select(asText(value));
  else if (field.type === 'list') form.getOptionList(name).select(asText(value));
  else if (field.type === 'checkbox') {
    if (isChosen(field, value)) form.getCheckBox(name).check();
    else form.getCheckBox(name).uncheck();
  } else {
    const group = form.getRadioGroup(name);
    const chosen = asText(value);
    if (chosen) selectRadio(group, fields, name, chosen);
    else group.clear();
  }
};

/**
 * Chooses a radio button. pdf.js knows it by the name of its on-state, which in many documents is only its number, and
 * pdf-lib by the label in `/Opt`. Both list the buttons in the same order, so its place is what tells which it is.
 */
const selectRadio = (group: PDFRadioGroup, fields: FormField[], name: string, chosen: string): void => {
  const at = fields.filter(field => field.name === name && field.type === 'radio').findIndex(field => field.exportValue === chosen);
  try {
    group.select(group.getOptions()[at] ?? chosen);
  } catch {
    // The name of the on-state may be the option after all.
    group.select(chosen);
  }
};

const FONT_SIZE = /(\/\S+\s+)(\d*\.\d+|\d+)(\s+Tf)/g;

/** The size a field or one of its boxes says it is set in: 0 when it is left open, and undefined when nothing is said. */
const sizeIn = (appearance: string | undefined): number | undefined => {
  const last = [...(appearance ?? '').matchAll(FONT_SIZE)].at(-1);
  return last ? Number(last[2]) : undefined;
};

/**
 * Sees to it that an answer of several lines can be read. Where the form leaves the size open, pdf-lib takes the largest
 * that fits, so two words in a box for a letter would be set 60 points tall. Where it names a size, the answer may not fit
 * at it, and the last lines would be cut off. Both are set as Acrobat sets an open size.
 */
const fitMultiline = (field: PDFTextField, text: string, font: PDFFont): void => {
  if (!field.isMultiline()) return;
  const { acroField } = field;
  const fieldSize = sizeIn(acroField.getDefaultAppearance());
  const sizes = acroField.getWidgets().flatMap(widget => {
    const { width, height } = widget.getRectangle();
    const inset = ((widget.getBorderStyle()?.getWidth() ?? 0) + 1) * 2;
    const box = { width: width - inset, height: height - inset };
    const said = sizeIn(widget.getDefaultAppearance()) ?? fieldSize;
    return said && laidOut(text, font, said, box).fits ? [] : [largestThatFits(text, font, box).size];
  });
  if (!sizes.length) return;
  const size = Math.min(...sizes);
  // A box's own word goes before the field's, so it is changed as well where there is one.
  for (const widget of acroField.getWidgets()) {
    const own = widget.getDefaultAppearance();
    if (sizeIn(own) !== undefined) widget.setDefaultAppearance(withSize(own, size));
  }
  acroField.setDefaultAppearance(withSize(acroField.getDefaultAppearance(), size));
};

/** The same appearance at a size, in the form's usual font when it named none. */
const withSize = (appearance: string | undefined, size: number): string =>
  sizeIn(appearance) === undefined ? `${appearance ?? '0 g'} /Helv ${size} Tf` : (appearance ?? '').replace(FONT_SIZE, `$1${size}$3`);

const INK = '#111827';
const PAD = 2;

const drawField = async (page: ExportCtx, field: FormField, value: FormValue): Promise<void> => {
  if (field.type === 'checkbox' || field.type === 'radio') {
    if (isChosen(field, value)) drawTick(page, field);
    return;
  }
  const text = asText(value);
  if (!text) return;
  const font = await fontFor(page, text);
  const { x, y, w, h } = field.rect;
  const width = w - PAD * 2;
  if (!field.multiline) {
    const size = Math.min(12, h * 0.62);
    drawDisplayText(page, text, { x: x + PAD, y: y + (h - size * 1.2) / 2, width, size, font, color: INK });
    return;
  }
  const { size, wrapped } = largestThatFits(text, font, { width, height: h - PAD * 2 });
  drawDisplayText(page, wrapped, { x: x + PAD, y: y + PAD, width, size, lineHeight: size * LINE_HEIGHT, font, color: INK });
};

const LINE_HEIGHT = 1.2;

interface Box {
  width: number;
  height: number;
}

/** The text broken into lines at a size, and whether they are all inside the box. Not pdf-lib's own way, which takes seconds over a page of text. */
const laidOut = (text: string, font: PDFFont, size: number, { width, height }: Box): { size: number; wrapped: string; fits: boolean } => {
  const lines = wrapLines(text, width, line => widthOf(font, line, size));
  return { size, wrapped: lines.join('\n'), fits: lines.length * size * LINE_HEIGHT <= height };
};

const largestThatFits = (text: string, font: PDFFont, box: Box): { size: number; wrapped: string } => {
  for (let size = MULTILINE_SIZE; ; size -= 1) {
    const laid = laidOut(text, font, size, box);
    if (laid.fits || size <= MULTILINE_LEAST) return laid;
  }
};

/** A tick of two strokes, so that no font of symbols has to come along. */
const drawTick = (page: ExportCtx, field: FormField): void => {
  const { x, y, w, h } = field.rect;
  const inset = Math.min(w, h) * 0.22;
  const thickness = Math.max(0.8, Math.min(w, h) * 0.12);
  const at = (px: number, py: number) => {
    const [fx, fy] = page.toPdf(px, py);
    return { x: fx, y: fy };
  };
  const [start, corner, end] = [at(x + inset, y + h * 0.55), at(x + w * 0.42, y + h - inset), at(x + w - inset, y + inset)];
  const color = rgb(0.07, 0.09, 0.15);
  page.page.drawLine({ start, end: corner, thickness, color });
  page.page.drawLine({ start: corner, end, thickness, color });
};

/**
 * Gives every number of a removed object an empty one again. Flattening removes the form's objects, and the table
 * pdf-lib then writes has gaps where they were, which strict readers refuse.
 */
const fillObjectGaps = ({ context }: PDFDocument): void => {
  const present = new Set(context.enumerateIndirectObjects().map(([ref]) => ref.objectNumber));
  for (let n = 1; n <= context.largestObjectNumber; n += 1) if (!present.has(n)) context.assign(PDFRef.of(n), PDFNull);
};
