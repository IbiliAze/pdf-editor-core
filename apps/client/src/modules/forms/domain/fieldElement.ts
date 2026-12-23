////////////////////////////////////////////////////////////////////////////////??CONTEXTS
import { addRotation, normRect, type ElementBase, type FormField, type Point, type Rect, type Rotation } from '../../document/domain';
////////////////////////////////////////////////////////////////////////////////////////??

export type FieldKind = 'text' | 'checkbox' | 'radio' | 'dropdown' | 'date' | 'signature';

/** Words that a field took from the page it stands on, and where they stood. Once somebody types their own, it is forgotten. */
export interface Heard {
  as: 'name' | 'label' | 'option';
  at: Rect;
  words?: string;
  /** Somebody had added them or changed them, so they stand wherever that is now. */
  isAdded?: true;
  /** The page they stand on, when that is another one: the buttons of a group may be on several. */
  pageId?: string;
  /** How that page was turned when they were where `at` says. The field does not turn with it. */
  turn?: Rotation;
}

/** A field that is added to a page, and is a field of a form in the file. */
export interface FieldElement extends ElementBase, Rect {
  type: 'field';
  kind: FieldKind;
  /** What the form calls it. The buttons of a radio group have one name between them. */
  name: string;
  /** What a screen reader says for it. Empty where the name says enough. */
  label: string;
  required: boolean;
  readOnly: boolean;
  /** What it holds before anybody has filled it in: words, or whether it is on. */
  start: string | boolean;
  color: string;
  /** A thin line around it. A form that has boxes printed on it needs none. */
  frame: boolean;
  /** Of the type. It goes by the height of the field when it is not given. */
  size?: number;
  multiline?: boolean;
  /** How many characters it takes. As many as somebody likes when it is not given. */
  maxLen?: number;
  /** Of a dropdown. */
  options?: string[];
  /** What this button of a radio group stands for. */
  option?: string;
  /** How a date is to be written. It is said in the field and to a screen reader, and nothing checks it. */
  format?: string;
  /** How far it was turned with its page since it was put there. */
  turn?: Rotation;
  heard?: readonly Heard[];
}

declare module '../../document/domain/elements' {
  interface ElementMap {
    field: FieldElement;
  }
}

/** `short` stands under an icon, and `one` within a sentence. */
export const FIELD_KINDS: readonly { kind: FieldKind; label: string; short: string; one: string }[] = [
  { kind: 'text', label: 'Text field', short: 'Text', one: 'text field' },
  { kind: 'checkbox', label: 'Tick box', short: 'Tick box', one: 'tick box' },
  { kind: 'radio', label: 'Radio button', short: 'Radio', one: 'radio button' },
  { kind: 'dropdown', label: 'Dropdown', short: 'Dropdown', one: 'dropdown' },
  { kind: 'date', label: 'Date field', short: 'Date', one: 'date field' },
  { kind: 'signature', label: 'Signature box', short: 'Signature', one: 'signature box' },
];

export const labelOfKind = (kind: FieldKind): string => FIELD_KINDS.find(known => known.kind === kind)?.label ?? '';

export const isField = (el: { type: string }): el is FieldElement => el.type === 'field';

export const isTicked = ({ kind }: Pick<FieldElement, 'kind'>): boolean => kind === 'checkbox' || kind === 'radio';

/** What a field that is pressed into place measures, in points. */
const SIZES: Record<FieldKind, { w: number; h: number }> = {
  text: { w: 180, h: 22 },
  checkbox: { w: 14, h: 14 },
  radio: { w: 14, h: 14 },
  dropdown: { w: 160, h: 22 },
  date: { w: 100, h: 22 },
  signature: { w: 200, h: 50 },
};

const INK = '#111827';
/** The line around a field, on the desk and in the file, and how thick it is in points. */
export const FRAME_COLOR = '#6b7280';
export const FRAME_WIDTH = 0.75;

export const DATE_FORMATS = ['DD/MM/YYYY', 'MM/DD/YYYY', 'YYYY-MM-DD', 'DD.MM.YYYY'] as const;

const isSideways = (turn: Rotation | undefined): boolean => turn === 90 || turn === 270;

/** As large as the last one was before its page was turned, because the next one stands upright again. */
const sizeLike = (kind: FieldKind, last: FieldElement | undefined): { w: number; h: number } => {
  if (!last || last.multiline) return SIZES[kind];
  return isSideways(last.turn) ? { w: last.h, h: last.w } : { w: last.w, h: last.h };
};

/** Every field of a kind as it is at first, without its place and its name. The next one is made like the last of its kind. */
export const newField = (kind: FieldKind, last?: FieldElement): Omit<FieldElement, 'id' | 'pageId' | 'x' | 'y' | 'name'> => ({
  type: 'field',
  kind,
  label: '',
  required: false,
  readOnly: false,
  start: kind === 'checkbox' || kind === 'radio' ? false : '',
  color: last?.color ?? INK,
  frame: last?.frame ?? true,
  ...sizeLike(kind, last),
  ...(last?.size !== undefined && { size: last.size }),
  ...(kind === 'dropdown' && { options: ['Option 1', 'Option 2'] }),
  ...(kind === 'date' && { format: last?.format ?? DATE_FORMATS[0] }),
});

/** As large as the type of a line is when nobody has said, and the share of a field's height that it takes when that is little. */
const TYPE = 12;
const OF_HEIGHT = 0.62;
const LEAST = 4;

/** How high a field is to whoever reads it, however it is turned. */
const heightOf = ({ w, h, turn }: FieldElement): number => (isSideways(turn) ? w : h);

export const typeSizeOf = (el: FieldElement): number =>
  el.size ?? Math.max(LEAST, Math.round(Math.min(TYPE, el.multiline ? TYPE : heightOf(el) * OF_HEIGHT) * 10) / 10);

/** What it is for, as somebody hears it. */
export const saidOf = ({ kind, label, name, option, format }: FieldElement): string => {
  const said = label || name;
  if (kind === 'radio') return `${said}: ${option ?? ''}`;
  return kind === 'date' && format ? `${said} (${format})` : said;
};

/** What is said to a screen reader in the file. Nothing where that would only be the name again. */
export const toldOf = (el: FieldElement): string | undefined => (el.label || el.kind === 'radio' || (el.kind === 'date' && el.format) ? saidOf(el) : undefined);

const HINTS: Record<FieldKind, string> = { text: 'Text', checkbox: '', radio: '', dropdown: 'Dropdown', date: 'Date', signature: 'Signature' };

/** What it says of itself while it is empty. */
export const hintOf = ({ kind, format }: FieldElement): string => (kind === 'date' && format ? format : HINTS[kind]);

const TYPES: Record<FieldKind, FormField['type']> = {
  text: 'text',
  date: 'text',
  checkbox: 'checkbox',
  radio: 'radio',
  dropdown: 'combo',
  signature: 'signature',
};

/** The field as those know it that come with a file, so that whatever is done with those is done with it: filling it in, finding what is in it. */
export const asFormField = (el: FieldElement): FormField => {
  const { id, pageId, kind, name, x, y, w, h, start, options, option, readOnly, required, multiline = false, maxLen, turn, color } = el;
  return {
    id: `field-${id}`,
    elementId: id,
    pageId,
    name,
    type: TYPES[kind],
    rect: { x, y, w, h },
    defaultValue: start,
    readOnly,
    required,
    multiline,
    label: saidOf(el),
    hint: hintOf(el),
    size: typeSizeOf(el),
    color,
    ...(turn && { angle: turn }),
    ...(maxLen && { maxLen }),
    ...(options && { options: options.map(value => ({ value, label: value })) }),
    ...(kind === 'radio' && { exportValue: option ?? '' }),
    ...(kind === 'checkbox' && { exportValue: 'Yes' }),
  };
};

const turnedBox = ({ x, y, w, h }: Rect, turn: (p: Point) => Point): Rect => {
  const [a, b] = [turn({ x, y }), turn({ x: x + w, y: y + h })];
  return normRect({ x: a.x, y: a.y, w: b.x - a.x, h: b.y - a.y });
};

/** Its new coordinates when its page is turned: it is part of the page, and turns with it. */
export const turned = (el: FieldElement, turn: (p: Point) => Point, degrees: number): FieldElement => ({
  ...el,
  ...turnedBox(el, turn),
  turn: addRotation(el.turn ?? 0, degrees),
  ...(el.heard && { heard: el.heard.map(words => (words.pageId ? words : { ...words, at: turnedBox(words.at, turn) })) }),
});
