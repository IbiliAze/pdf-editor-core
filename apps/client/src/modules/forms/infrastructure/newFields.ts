////////////////////////////////////////////////////////////////////////////////??PACKAGES
import {
  AnnotationFlags,
  PDFArray,
  PDFDict,
  PDFHexString,
  PDFName,
  PDFNumber,
  PDFString,
  type PDFDocument,
  type PDFForm,
  type PDFObject,
  type PDFRadioGroup,
  type PDFRef,
} from 'pdf-lib';
////////////////////////////////////////////////////////////////////////////////??CONTEXTS
import { applyMatrix, invert, normRect, readAmong, type FormValue, type Rect, type Rotation } from '../../document';
import { colorOf } from '../../export';
import type { ExportCtx, ExportRun, ExportState } from '../../workspace';
//////////////////////////////////////////////////////////////////////////////////??DOMAIN
import { FRAME_COLOR, FRAME_WIDTH, isField, toldOf, typeSizeOf, type FieldElement, type Heard } from '../domain/fieldElement';
import { asText } from '../domain/fields';
import { buttonsOf, freeName, plainName } from '../domain/names';
////////////////////////////////////////////////////////////////////////////////////?INFRA
import { dotPicture, emptyPicture, textPicture, tickPicture, type Look } from './fieldPictures';
import { flatten } from './flatten';
import { dingbats, fontFor, helvetica } from './formFonts';
import { formOf } from './leftovers';
import { isUnseen } from './wordsSeen';
////////////////////////////////////////////////////////////////////////////////////////??

interface Button {
  widget: PDFDict;
  onState: PDFName;
  isChosen: boolean;
  startsOn: boolean;
}

/** What is kept of the new fields of one file until all of them are in it. */
interface NewForm {
  form: PDFForm;
  /** The name each has in the file, by the one it has in the editor. */
  names: Map<string, string>;
  taken: Set<string>;
  groups: Map<string, { group: PDFRadioGroup; buttons: Button[] }>;
  placed: { page: ExportCtx; ref: PDFRef; rect: Rect }[];
  notes: Set<string>;
  hasSignature: boolean;
}

const forms = new WeakMap<PDFDocument, NewForm>();

/** The file's own form when it has one, and otherwise a new one. */
const newFormOf = (out: PDFDocument): NewForm => {
  const known = forms.get(out);
  if (known) return known;
  const form = formOf(out);
  const taken = new Set(form.getFields().map(field => field.getName()));
  const made: NewForm = { form, taken, names: new Map(), groups: new Map(), placed: [], notes: new Set(), hasSignature: false };
  forms.set(out, made);
  return made;
};

/** The field without any words that nobody sees on the page any more, or that are on one which is not in the file. */
const withoutUnseenWords = (el: FieldElement, { state, refForPage }: ExportCtx, takenByOthers: Iterable<string>): FieldElement => {
  const together = el.kind === 'radio' ? buttonsOf(state.elements, el.name) : [el];
  const isGone = (as: Heard['as'], one: FieldElement): boolean =>
    (one.heard ?? []).some(heard => heard.as === as && ((heard.pageId && !refForPage(heard.pageId)) || isUnseen(heard, one, state)));
  const isGoneFrom = (as: Heard['as']): boolean => together.some(one => isGone(as, one));
  return {
    ...el,
    name: isGoneFrom('name') ? plainName(el.kind, takenByOthers) : el.name,
    label: isGoneFrom('label') ? '' : el.label,
    ...(isGone('option', el) && { option: `Option ${together.findIndex(({ id }) => id === el.id) + 1}` }),
  };
};

const pageNumber = ({ pages }: ExportState, pageId: string): number => pages.findIndex(({ id }) => id === pageId) + 1;

/** The name in the file. The file may have fields that nobody has seen here, on pages that were never looked at. */
const nameOf = (el: FieldElement, clean: FieldElement, state: ExportState, made: NewForm): string => {
  const known = made.names.get(el.name);
  if (known) return known;
  const name = freeName(clean.name, made.taken);
  made.names.set(el.name, name);
  made.taken.add(name);
  if (clean.name !== el.name)
    made.notes.add(`A field on page ${pageNumber(state, el.pageId)} had its name from words that nobody sees in the file, so it is called “${name}” there.`);
  else if (name !== el.name) made.notes.add(`The file has a field called “${el.name}” already, so the one you added is called “${name}”.`);
  return name;
};

const answerOf = ({ name, start }: FieldElement, { formValues }: ExportState): FormValue => (name in formValues ? formValues[name] : start);

/** pdf.js and pdf-lib write every number of a name out, so they are kept short. */
const short = (n: number): number => Math.round(n * 1000) / 1000;

const lookOf = (el: FieldElement, ctx: ExportCtx, width: number, height: number): Look => ({
  width,
  height,
  rotation: ((((ctx.totalRotation - (el.turn ?? 0)) % 360) + 360) % 360) as Rotation,
  frame: el.frame ? FRAME_WIDTH / ctx.unit : 0,
  color: el.color,
  unit: ctx.unit,
});

const partsOf = (hex: string): number[] => {
  const { red, green, blue } = colorOf(hex);
  return [red, green, blue].map(short);
};

const appearance = (font: string, size: number, color: string): PDFString => PDFString.of(`${partsOf(color).join(' ')} rg /${font} ${short(size)} Tf`);

const words = (text: string): PDFHexString => PDFHexString.fromText(text);

const setAll = (dict: PDFDict, entries: Record<string, PDFObject | undefined>): void => {
  for (const [key, value] of Object.entries(entries)) if (value) dict.set(PDFName.of(key), value);
};

/** The sign for being on, for a reader that draws it anew: a tick and a dot in the font of signs. */
const SIGNS: Partial<Record<FieldElement['kind'], string>> = { checkbox: '4', radio: 'l' };

const ON = PDFName.of('Yes');
const OFF = PDFName.of('Off');

/** Writes a field into the form of the file, and its box onto the page. What the whole form needs is done at the end. */
export const writeField = async (el: FieldElement, ctx: ExportCtx): Promise<void> => {
  const { out, page, state, unit } = ctx;
  const { context } = out;
  const made = newFormOf(out);
  const others = [...made.taken, ...state.elements.filter(isField).map(({ name }) => name)];
  const clean = withoutUnseenWords(el, ctx, others);
  const name = nameOf(el, clean, state, made);
  const answer = answerOf(el, state);
  const { x, y, width, height } = ctx.rectToPdf(el.x, el.y, el.w, el.h);
  const look = lookOf(el, ctx, width, height);
  const told = toldOf(clean);
  const sign = SIGNS[el.kind];

  const widget: Record<string, PDFObject | undefined> = {
    Type: PDFName.of('Annot'),
    Subtype: PDFName.of('Widget'),
    Rect: context.obj([x, y, x + width, y + height].map(short)),
    F: PDFNumber.of(AnnotationFlags.Print),
    P: page.ref,
    MK: context.obj({ ...(look.rotation && { R: look.rotation }), ...(look.frame && { BC: partsOf(FRAME_COLOR) }), ...(sign && { CA: PDFString.of(sign) }) }),
    BS: context.obj({ W: short(look.frame), S: 'S' }),
    TU: told ? words(told) : undefined,
  };
  const place = (ref: PDFRef): void => void made.placed.push({ page: ctx, ref, rect: { x: el.x, y: el.y, w: el.w, h: el.h } });

  if (el.kind === 'radio') {
    let entry = made.groups.get(el.name);
    if (!entry) {
      const group = made.form.createRadioGroup(name);
      if (clean.label) setAll(group.acroField.dict, { TU: words(clean.label) });
      entry = { group, buttons: [] };
      made.groups.set(el.name, entry);
    }
    const { group, buttons } = entry;
    if (el.required) group.enableRequired();
    if (el.readOnly) group.enableReadOnly();
    const dict = context.obj({}) as PDFDict;
    const ref = context.register(dict);
    setAll(dict, { ...widget, Parent: group.ref });
    const onState = group.acroField.addWidgetWithOpt(ref, words(clean.option ?? ''), false);
    dict.set(PDFName.of('AP'), context.obj({ N: { [onState.decodeText()]: dotPicture(out, look, true), Off: dotPicture(out, look, false) } }));
    buttons.push({ widget: dict, onState, isChosen: typeof answer === 'boolean' ? answer : answer === el.option, startsOn: el.start === true });
    place(ref);
    return;
  }

  // The field and its box are one object, as most forms have it.
  const field =
    el.kind === 'checkbox' ? made.form.createCheckBox(name) : el.kind === 'dropdown' ? made.form.createDropdown(name) : made.form.createTextField(name);
  const { dict } = field.acroField;
  dict.delete(PDFName.of('Kids'));
  setAll(dict, widget);
  if (el.required) field.enableRequired();
  if (el.readOnly) field.enableReadOnly();
  place(field.ref);

  if (el.kind === 'checkbox') {
    const isOn = answer === true;
    setAll(dict, {
      AP: context.obj({ N: { Yes: tickPicture(out, look, true), Off: tickPicture(out, look, false) } }),
      AS: isOn ? ON : OFF,
      V: isOn ? ON : OFF,
      DV: el.start === true ? ON : OFF,
      DA: appearance('ZaDb', 0, el.color),
    });
    return;
  }

  if (el.kind === 'signature') {
    // An empty one is a field that has no value. What a program signs it with is its own affair.
    dict.delete(PDFName.of('Ff'));
    setAll(dict, { FT: PDFName.of('Sig'), AP: context.obj({ N: emptyPicture(out, look) }) });
    if (el.required) field.enableRequired();
    if (el.readOnly) field.enableReadOnly();
    made.hasSignature = true;
    return;
  }

  const text = asText(answer);
  const start = asText(el.start);
  const size = typeSizeOf(el) / unit;
  const multiline = el.kind === 'text' && el.multiline === true;
  if ('setOptions' in field) field.setOptions(el.options ?? []);
  else if ('enableMultiline' in field) {
    if (multiline) field.enableMultiline();
    if (el.maxLen) field.setMaxLength(Math.max(el.maxLen, text.length));
  }
  setAll(dict, {
    AP: context.obj({ N: textPicture(out, look, text, { font: await fontFor(ctx, text), size, multiline }) }),
    DA: appearance('Helv', size, el.color),
    // One that was emptied here says so, or it would hold what it started with.
    V: text || start ? words(text) : undefined,
    DV: start ? words(start) : undefined,
  });
};

/** One button of a group is on, or none. */
const settleGroup = ({ group, buttons }: { group: PDFRadioGroup; buttons: Button[] }): void => {
  const chosen = buttons.find(({ isChosen }) => isChosen);
  const first = buttons.find(({ startsOn }) => startsOn);
  setAll(group.acroField.dict, { V: chosen?.onState ?? OFF, DV: first?.onState ?? OFF });
  for (const button of buttons) button.widget.set(PDFName.of('AS'), button === chosen ? button.onState : OFF);
};

/** The fonts that a reader sets the next answer in, by the names every form has for them. */
const lendFonts = async ({ form }: NewForm, page: ExportCtx): Promise<void> => {
  const { dict } = form.acroForm;
  const { context } = page.out;
  const child = (parent: PDFDict, key: string): PDFDict => {
    const there = parent.lookup(PDFName.of(key));
    if (there instanceof PDFDict) return there;
    const added = context.obj({}) as PDFDict;
    parent.set(PDFName.of(key), added);
    return added;
  };
  const fonts = child(child(dict, 'DR'), 'Font');
  for (const [key, font] of [
    ['Helv', await helvetica(page)],
    ['ZaDb', await dingbats(page)],
  ] as const)
    if (!fonts.lookup(PDFName.of(key))) fonts.set(PDFName.of(key), font.ref);
  if (!dict.has(PDFName.of('DA'))) dict.set(PDFName.of('DA'), PDFString.of('/Helv 0 Tf 0 g'));
};

/** Where a box is on the page as it is shown. */
const shownBox = (page: ExportCtx, widget: PDFDict): Rect | null => {
  const at = widget
    .lookupMaybe(PDFName.of('Rect'), PDFArray)
    ?.asArray()
    .map((_, i, all) => page.out.context.lookup(all[i]));
  if (at?.length !== 4 || !at.every(one => one instanceof PDFNumber)) return null;
  const [x1, y1, x2, y2] = at.map(one => (one as PDFNumber).asNumber());
  const [o, right, down] = [page.toPdf(0, 0), page.toPdf(1, 0), page.toPdf(0, 1)];
  const toShown = invert([right[0] - o[0], right[1] - o[1], down[0] - o[0], down[1] - o[1], o[0], o[1]]);
  const [a, b] = [applyMatrix(toShown, x1, y1), applyMatrix(toShown, x2, y2)];
  return normRect({ x: a[0], y: a[1], w: b[0] - a[0], h: b[1] - a[1] });
};

/** Puts the new boxes among those of the page where they are read, which is where the Tab key comes to them. The others stay in the order they had. */
const orderBoxes = (page: ExportCtx, added: readonly { ref: PDFRef; rect: Rect }[]): void => {
  const { node } = page.page;
  const { context } = page.out;
  const there = node.Annots()?.asArray() ?? [];
  const isBox = (dict: PDFObject | undefined): dict is PDFDict => dict instanceof PDFDict && dict.lookup(PDFName.of('Subtype')) === PDFName.of('Widget');
  const boxes = there.flatMap(ref => {
    const dict = context.lookup(ref);
    const rect = isBox(dict) ? shownBox(page, dict) : null;
    return rect ? [{ ref, rect }] : [];
  });
  const order = readAmong<{ ref: PDFObject; rect: Rect }>(boxes, added);
  const behind = new Map<PDFObject | null, PDFObject[]>();
  let last: PDFObject | null = null;
  for (const { ref } of order) {
    if (boxes.some(box => box.ref === ref)) last = ref;
    else behind.set(last, [...(behind.get(last) ?? []), ref]);
  }
  const first = boxes.at(0)?.ref;
  const inFront = behind.get(null) ?? [];
  // The comments and links between them keep their places.
  const all = there.flatMap(ref => [...(ref === first ? inFront : []), ref, ...(behind.get(ref) ?? [])]);
  if (!first) all.push(...inFront);
  // A list of its own: two pages of a file may share one.
  node.set(PDFName.of('Annots'), context.obj(all));
};

/** What the form as a whole needs once every field is in it. Runs also when there is none, and does nothing then. */
export const finishFields = async ({ out, options, pages }: ExportRun): Promise<void> => {
  const made = forms.get(out);
  if (!made || !made.placed.length) return;
  for (const group of made.groups.values()) settleGroup(group);
  for (const page of pages) {
    const added = made.placed.filter(one => one.page === page);
    if (added.length) orderBoxes(page, added);
  }
  for (const note of made.notes) options.tell?.(note);
  if (options.flattenForms) {
    flatten(out, made.form);
    return;
  }
  await lendFonts(made, pages[0]);
  const { dict } = made.form.acroForm;
  if (made.hasSignature) {
    const flags = dict.lookup(PDFName.of('SigFlags'));
    // The first bit says that there are fields for signatures. The second would say that one is signed.
    dict.set(PDFName.of('SigFlags'), PDFNumber.of((flags instanceof PDFNumber ? flags.asNumber() : 0) | 1));
  }
};
