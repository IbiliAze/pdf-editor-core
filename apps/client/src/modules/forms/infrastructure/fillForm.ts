////////////////////////////////////////////////////////////////////////////////??PACKAGES
import {
  PDFCheckBox,
  PDFDict,
  PDFDropdown,
  PDFHexString,
  PDFName,
  PDFNull,
  PDFOptionList,
  PDFRadioGroup,
  PDFString,
  PDFTextField,
  rgb,
  type PDFDocument,
  type PDFField,
  type PDFFont,
  type PDFForm,
  type PDFObject,
  type PDFPage,
} from 'pdf-lib';
////////////////////////////////////////////////////////////////////////////////??CONTEXTS
import { removedFrom, shownChoice, wrapLines, type FormField, type FormValue } from '../../document';
import { drawDisplayText, FontNotLoaded, widthOf } from '../../export';
import type { ExportCtx, ExportOptions, ExportRun } from '../../workspace';
//////////////////////////////////////////////////////////////////////////////////??DOMAIN
import { isField } from '../domain/fieldElement';
import { asText, currentValue, isChosen, MULTILINE_LEAST, MULTILINE_SIZE, readable } from '../domain/fields';
////////////////////////////////////////////////////////////////////////////////////?INFRA
import { cannotFlatten, flatten } from './flatten';
import { fontFor } from './formFonts';
import { joinCopies } from './joinCopies';
import { formOf, leavingNothing } from './leftovers';
import { removeFields } from './removeFields';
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
  // What was typed in the fields that were added here goes into the file with them, and is nothing the file's own form knows.
  const added = new Set(run.state.elements.filter(isField).map(({ name }) => name));
  const asked = Object.keys(run.state.formValues).some(name => !added.has(name)) || Boolean(run.options.flattenForms);
  if (run.strategy === 'inplace') {
    const isJoined = joinCopies(run);
    removeFields(run);
    if (!asked) return;
    const form = readFormOf(run.out);
    if (form) {
      await leavingNothing(run.out, () => fillOwnForm(run, form, isJoined));
      return;
    }
  }
  for (const page of run.pages) {
    const { id } = page.modelPage;
    const isCleaned = run.cleaned.pageIds.has(id);
    if (run.pictured.has(id) || (!asked && !isCleaned)) continue;
    const removed = removedFrom(page.modelPage, run.state.parts);
    for (const field of run.state.formFields[id] ?? []) {
      if (field.isOff || removed.includes(field.name)) continue;
      if (isCleaned && run.cleaned.filled.has(`${id}\n${field.name}`)) continue;
      await drawField(page, field, currentValue(field, run.state.formValues));
    }
  }
};

const readFormOf = (doc: PDFDocument): PDFForm | null => {
  try {
    return formOf(doc);
  } catch {
    return null;
  }
};

/** `isJoined` says that pages are there twice, and that their boxes were joined to the fields. */
const fillOwnForm = async ({ out, state, options, pages }: ExportRun, form: PDFForm, isJoined: boolean): Promise<void> => {
  // Those that this file shows. Nobody misses an answer in it that is on a page of another one, or that nobody sees.
  const fields = pages.flatMap(({ modelPage }) => {
    const removed = removedFrom(modelPage, state.parts);
    return (state.formFields[modelPage.id] ?? []).filter(({ name, isOff }) => !isOff && !removed.includes(name));
  });
  const [unwritten, undrawn, chosen]: [string[], string[], Chosen] = [[], [], new Map()];
  for (const [name, value] of Object.entries(state.formValues)) {
    try {
      setField(form, fields, name, value, chosen);
    } catch (error) {
      // It is missing, or of another kind than the page said. The other answers are worth having without it.
      console.warn(`Could not fill the form field "${name}"`, error);
      unwritten.push(name);
    }
  }
  const [page] = pages;
  for (const field of form.getFields()) {
    try {
      if (isUpToDate(field)) continue;
      settleAppearance(form, field);
      const text = field instanceof PDFTextField ? (field.getText() ?? '') : '';
      const font = await fontFor(page, text || optionsIn(field));
      if (field instanceof PDFTextField) fitMultiline(field, text, font);
      field.defaultUpdateAppearances(font);
    } catch (error) {
      const isAnswered = field.getName() in state.formValues;
      // Made part of the page, it would be lost with its field.
      if (options.flattenForms && error instanceof FontNotLoaded) throw error;
      if (options.flattenForms && isAnswered) throw cannotFlatten(field.getName());
      // Its answer is in the file all the same, and most readers draw it themselves.
      console.warn(`Could not draw the form field "${field.getName()}"`, error);
      if (!isAnswered) continue;
      undrawn.push(field.getName());
      dropLooks(field);
    }
  }
  for (const [{ acroField }, { value, options: own }] of chosen) {
    acroField.dict.set(PDFName.of('V'), PDFHexString.fromText(value));
    acroField.dict.set(PDFName.of('Opt'), own);
  }
  tellMissing(options, unwritten, undrawn);
  // Were it to fail, so would the download: somebody who asked for it believes that nobody can change the answers.
  if (!options.flattenForms) return;
  flatten(out, form);
  if (isJoined) for (const { page: shown } of pages) dropLostBoxes(shown);
};

const inWords = (names: readonly string[]): string => {
  const quoted = names.map(name => `“${name}”`);
  return [quoted.slice(0, -1).join(', '), ...quoted.slice(-1)].filter(Boolean).join(' and ');
};

/** The page shows these answers, so somebody would count on them. */
const tellMissing = ({ tell }: ExportOptions, unwritten: readonly string[], undrawn: readonly string[]): void => {
  const say = (names: readonly string[], ofOne: string, ofSeveral: string): void => {
    if (names.length) tell?.(names.length === 1 ? `The answer in ${inWords(names)} ${ofOne}` : `The answers in ${inWords(names)} ${ofSeveral}`, true);
  };
  say(unwritten, 'could not be written, and is missing from the file.', 'could not be written, and are missing from the file.');
  say(
    undrawn,
    'is in the file but could not be drawn, so some readers do not show it.',
    'are in the file but could not be drawn, so some readers do not show them.',
  );
};

/** Takes the pictures of the earlier answer away. Those of a tick box are of each way it can be, and say how to choose one. */
const dropLooks = (field: PDFField): void => {
  if (field instanceof PDFCheckBox || field instanceof PDFRadioGroup) return;
  for (const { dict } of field.acroField.getWidgets()) dict.delete(PDFName.of('AP'));
};

/** pdf-lib leaves the boxes of a field in the list of their page, where there is nothing behind them any more. */
const dropLostBoxes = ({ node, doc }: PDFPage): void => {
  const boxes = node.Annots();
  for (let i = (boxes?.size() ?? 0) - 1; i >= 0; i -= 1) if (doc.context.lookup(boxes?.get(i)) === PDFNull) boxes?.remove(i);
};

const isUpToDate = (field: PDFField): boolean => {
  if (isDrawn(field)) return true;
  try {
    return !field.needsAppearancesUpdate();
  } catch {
    // pdf-lib stops at a box that says it has pictures and names none.
    return false;
  }
};

/**
 * Whether a tick box or a group of buttons has every picture it needs. Many forms leave out the one for a box that is
 * empty, and readers then draw nothing. pdf-lib would draw all of them anew, over the box that is printed on the page.
 */
const isDrawn = (field: PDFField): boolean =>
  (field instanceof PDFCheckBox || field instanceof PDFRadioGroup) &&
  field.acroField.getWidgets().every(widget => {
    const pictures = widget.getAppearances()?.normal;
    const now = widget.getAppearanceState();
    return pictures instanceof PDFDict && now !== undefined && (now === PDFName.of('Off') || pictures.has(now));
  });

/**
 * What a field is set in may be said by itself, by the group it is in, or once for the whole form. pdf-lib looks no further
 * than the field, and takes a size of its own when that says nothing.
 */
const settleAppearance = (form: PDFForm, { acroField }: PDFField): void => {
  const DA = PDFName.of('DA');
  const said = acroField.getInheritableAttribute(DA) ?? form.acroForm.dict.lookup(DA);
  if (said instanceof PDFString || said instanceof PDFHexString) acroField.setDefaultAppearance(said.decodeText());
};

/** What is drawn of a list or a dropdown, and so has to be in the font. */
const optionsIn = (field: PDFField): string => {
  if (field instanceof PDFOptionList) return field.getOptions().join('');
  return field instanceof PDFDropdown ? field.getSelected().join('') : '';
};

/** What the form is to keep for a choice, where that is not what it shows, and what it says of its options. */
type Chosen = Map<PDFDropdown | PDFOptionList, { value: string; options: PDFObject }>;

/**
 * pdf-lib knows an option by what it is called, and draws it by that. So each is called what the page shows for it until
 * the field is drawn, and then the form gets its own words back, with what the choice stands for.
 */
const choose = (field: PDFDropdown | PDFOptionList, value: string, chosen: Chosen): void => {
  if (!value) {
    field.clear();
    return;
  }
  const { dict } = field.acroField;
  const options = field.acroField.getOptions().map(one => ({ value: one.value.decodeText(), label: (one.display ?? one.value).decodeText() }));
  const own = dict.get(PDFName.of('Opt'));
  const label = shownChoice(options, value);
  if (own && (label !== value || options.some(one => one.value && !one.label))) {
    chosen.set(field, { value, options: own });
    dict.set(PDFName.of('Opt'), dict.context.obj(options.map(one => PDFHexString.fromText(one.label || one.value))));
  }
  field.select(label);
};

const setField = (form: PDFForm, fields: FormField[], name: string, value: FormValue, chosen: Chosen): void => {
  const field = fields.find(candidate => candidate.name === name);
  if (!field) return;
  if (field.type === 'text') form.getTextField(name).setText(asText(value));
  else if (field.type === 'combo') choose(form.getDropdown(name), asText(value), chosen);
  else if (field.type === 'list') choose(form.getOptionList(name), asText(value), chosen);
  else if (field.type === 'checkbox') {
    if (isChosen(field, value)) form.getCheckBox(name).check();
    else form.getCheckBox(name).uncheck();
  } else {
    const group = form.getRadioGroup(name);
    const button = asText(value);
    if (!button) group.clear();
    else selectRadio(group, button);
  }
};

/** What a state is called, as text and as pdf.js reads it. pdf-lib gives the bytes of a name as they are. */
const calledAs = (state: PDFName): string => {
  const bytes = Uint8Array.from(state.asBytes());
  if (bytes[0] === 0xef && bytes[1] === 0xbb && bytes[2] === 0xbf) return new TextDecoder().decode(bytes);
  return PDFHexString.of([...bytes].map(byte => byte.toString(16).padStart(2, '0')).join('')).decodeText();
};

/**
 * Chooses a radio button by the name of its on-state, which is what pdf.js knows it by. pdf-lib would have the label in
 * `/Opt`, but two buttons may have the same one, and the place of a button on the pages is not always its place in there.
 */
const selectRadio = ({ acroField }: PDFRadioGroup, chosen: string): void => {
  const state = acroField.getOnValues().find(one => calledAs(one) === chosen);
  if (!state) throw new Error(`None of its buttons is called “${chosen}”.`);
  acroField.setValue(state);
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
  const size = sizes.reduce((least, one) => Math.min(least, one));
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
  const text = readable(field, value);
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
  const thickness = Math.max(0.8, Math.min(w, h) * 0.12) / page.unit;
  const at = (px: number, py: number) => {
    const [fx, fy] = page.toPdf(px, py);
    return { x: fx, y: fy };
  };
  const [start, corner, end] = [at(x + inset, y + h * 0.55), at(x + w * 0.42, y + h - inset), at(x + w - inset, y + inset)];
  const color = rgb(0.07, 0.09, 0.15);
  page.page.drawLine({ start, end: corner, thickness, color });
  page.page.drawLine({ start: corner, end, thickness, color });
};
