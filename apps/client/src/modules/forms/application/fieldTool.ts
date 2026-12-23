////////////////////////////////////////////////////////////////////////////////??PACKAGES
import { create } from 'zustand';
////////////////////////////////////////////////////////////////////////////////??CONTEXTS
import { nid, openDocument, rectsOverlap, windowOf, type FormValue, type Page, type Point, type Rect } from '../../document';
import { exportStateOf } from '../../export';
import { addElement, boxTool, editor, type PageInView, type ToolBehaviour } from '../../workspace';
////////////////////////////////////////////////////////////////////////////////?USE-CASES
import { learnNames, usedNames } from './fieldNames';
//////////////////////////////////////////////////////////////////////////////////??DOMAIN
import { heardFor, type Said } from '../domain/beside';
import { isField, isTicked, newField, type FieldElement, type FieldKind } from '../domain/fieldElement';
import { buttonsOf, freeName, freeOption, optionsOf, plainName } from '../domain/names';
////////////////////////////////////////////////////////////////////////////////////?INFRA
import { wordsSeen } from '../infrastructure/wordsSeen';
////////////////////////////////////////////////////////////////////////////////////////??

export const FIELD_TOOL = 'field';

interface FieldTool {
  /** What the next press on a page puts there. */
  kind: FieldKind;
  /** The group of radio buttons that the next one joins. */
  group: string | null;
}

export const useFieldTool = create<FieldTool>()(() => ({ kind: 'text', group: null }));

const fields = (): FieldElement[] => openDocument.get().elements.filter(isField);

/** The one field that is selected, when nothing else is. */
export const selectedField = (): FieldElement | null => {
  const { selectedIds } = editor.get();
  return (selectedIds.length === 1 ? fields().find(({ id }) => id === selectedIds[0]) : undefined) ?? null;
};

/** The group that the next radio button joins: the one of the button that is selected, or else the last one that was added to. */
export const groupInHand = (): string | null => {
  const selected = selectedField();
  if (selected?.kind === 'radio') return selected.name;
  const { group } = useFieldTool.getState();
  return group !== null && buttonsOf(fields(), group).length ? group : null;
};

export const chooseKind = (kind: FieldKind): void => useFieldTool.setState({ kind });

/** The next radio button begins another group. */
export const startGroup = (): void => {
  useFieldTool.setState({ group: null });
  editor.set({ selectedIds: [] });
};

/** What is smaller than this was a press, and gets the size that a field of its kind has. */
const DRAWN = 6;
/** Whoever draws a field for text as high as this has more than one line in mind. */
const SEVERAL_LINES = 44;

const within = (start: number, extent: number, from: number, room: number): number => Math.max(from, Math.min(start, from + room - extent));

/** The field in full: like the last of its kind, and named by those of these words that stand beside it. */
const made = (kind: FieldKind, page: Page, said: readonly Said[], boxFor: (size: { w: number; h: number }) => Rect): FieldElement => {
  const look = newField(
    kind,
    fields().findLast(field => field.kind === kind),
  );
  const box = boxFor(look);
  const { heard, name, label = '', option } = heardFor(kind, box, said);
  const taken = usedNames();
  const field: FieldElement = {
    ...look,
    ...box,
    id: nid(),
    pageId: page.id,
    name: name ? freeName(name, taken) : plainName(kind, taken),
    label,
    ...(heard.length && { heard }),
  };
  if (kind !== 'radio') return field;

  const group = groupInHand();
  const buttons = group === null ? [] : buttonsOf(fields(), group);
  const [first] = buttons;
  if (!first) return { ...field, option: option ?? 'Option 1' };
  // It is one of the group, whatever stands beside it. What the group is called may be words of the page the first is on.
  const { name: called, label: toldAs, required, readOnly } = first;
  const turn = openDocument.get().pages.find(({ id }) => id === first.pageId)?.rotation;
  const from = (first.heard ?? [])
    .filter(({ as }) => as !== 'option')
    .map(words => (words.pageId || first.pageId === page.id ? words : { ...words, pageId: first.pageId, turn }));
  return {
    ...field,
    name: called,
    label: toldAs,
    required,
    readOnly,
    option: freeOption(option ?? `Option ${buttons.length + 1}`, optionsOf(buttons)),
    heard: [...from, ...heard.filter(({ as }) => as === 'option')],
  };
};

const added = (el: FieldElement): void => {
  if (el.kind === 'radio') useFieldTool.setState({ group: el.name });
};

/** Between two that are put under one another. */
const APART = 6;

/** Puts a field in the middle of what is seen of a page, clear of the fields that are there, for somebody who cannot press the page. */
export const addField = (kind: FieldKind, { page, middle }: PageInView): void => {
  void learnNames();
  const window = windowOf(page);
  // It is moved from there, so the words that it happens to lie on are not what it is for.
  const el = made(kind, page, [], ({ w, h }) => {
    const box = { x: within(middle.x - w / 2, w, window.x, window.w), y: within(middle.y - h / 2, h, window.y, window.h), w, h };
    const others = fields().filter(({ pageId }) => pageId === page.id);
    const step = h + APART;
    while (box.y + step + h <= window.y + window.h && others.some(other => rectsOverlap(other, box))) box.y += step;
    return box;
  });
  addElement(el);
  added(el);
};

/** What is drawn while the pointer is down: the kind alone, because its name depends on where it ends. */
const outline = (kind: FieldKind, page: Page, { x, y }: Point): FieldElement => ({ ...newField(kind), id: 0, pageId: page.id, name: '', x, y, w: 0, h: 0 });

let pressedOn: Page | null = null;

/**
 * Press to put a field down, or drag to give it a size. The tool stays in hand for the next one, and those that are there can
 * be moved with it, because a form is put together one field after the other.
 */
export const fieldTool: ToolBehaviour = {
  ...boxTool<FieldElement>({
    type: 'field',
    make: ({ page, point }) => {
      pressedOn = page;
      return outline(useFieldTool.getState().kind, page, point);
    },
    meant: () => true,
    finish: drawn => {
      const { kind } = drawn;
      const page = pressedOn ?? openDocument.get().pages[0];
      const isPress = Math.abs(drawn.w) < DRAWN || Math.abs(drawn.h) < DRAWN;
      const window = windowOf(page);
      const field = made(kind, page, wordsSeen(exportStateOf(), page), ({ w, h }) => {
        if (!isPress) return { x: Math.min(drawn.x, drawn.x + drawn.w), y: Math.min(drawn.y, drawn.y + drawn.h), w: Math.abs(drawn.w), h: Math.abs(drawn.h) };
        // A tick box goes where it was pressed. A line to write on begins there.
        const x = isTicked({ kind }) ? drawn.x - w / 2 : drawn.x;
        return { x: within(x, w, window.x, window.w), y: within(drawn.y - h / 2, h, window.y, window.h), w, h };
      });
      return kind === 'text' && !isPress && field.h >= SEVERAL_LINES ? { ...field, multiline: true } : field;
    },
    added,
    select: true,
  }),
  arranges: ['field'],
};

/** Changes a field as one step, and says so when that is what keeps typing in the panel one step: `isNew` begins it. */
export const changeField = (id: number, change: (el: FieldElement) => FieldElement, isNew = true): void => {
  const document = openDocument.get();
  if (isNew) document.pushHistory();
  document.setNow(s => ({ ...s, elements: s.elements.map(el => (el.id === id && isField(el) ? change(el) : el)) }));
};

/** Whatever was heard as this is no longer from the page once somebody typed it. */
const typed = ({ heard, ...el }: FieldElement, as: 'name' | 'label' | 'option', patch: Partial<FieldElement>): FieldElement => {
  const left = heard?.filter(words => words.as !== as);
  return { ...el, ...patch, ...(left?.length && { heard: left }) };
};

const together = (el: FieldElement, other: FieldElement): boolean =>
  el.id === other.id || (el.kind === 'radio' && other.kind === 'radio' && el.name === other.name);

/** The buttons of a group are called the same, and are required or locked together. */
export const changeGroup = (el: FieldElement, patch: Partial<Pick<FieldElement, 'name' | 'label' | 'required' | 'readOnly'>>, isNew = true): void => {
  const document = openDocument.get();
  if (isNew) document.pushHistory();
  document.setNow(s => {
    const elements = s.elements.map(other => {
      if (!isField(other) || !together(el, other)) return other;
      if (patch.name !== undefined) return typed(other, 'name', patch);
      return patch.label !== undefined ? typed(other, 'label', patch) : { ...other, ...patch };
    });
    if (patch.name === undefined || patch.name === el.name) return { ...s, elements };
    // What was typed in it goes with it, and nothing is left under the old name for the next one that is called so.
    const { [el.name]: answer, [patch.name]: _another, ...formValues } = s.formValues;
    return { ...s, elements, formValues: answer === undefined ? formValues : { ...formValues, [patch.name]: answer } };
  });
  if (patch.name !== undefined && useFieldTool.getState().group === el.name) useFieldTool.setState({ group: patch.name });
};

export const changeOption = (el: FieldElement, option: string, isNew = true): void => {
  const document = openDocument.get();
  if (isNew) document.pushHistory();
  document.setNow(s => ({
    ...s,
    elements: s.elements.map(other => (other.id === el.id && isField(other) ? typed(other, 'option', { option }) : other)),
    formValues: s.formValues[el.name] === el.option ? { ...s.formValues, [el.name]: option } : s.formValues,
  }));
};

/** What it holds before it is filled in. What was typed in it here gives way, or the change would not be seen. */
export const changeStart = (el: FieldElement, start: FieldElement['start'], isNew = true): void => {
  const document = openDocument.get();
  if (isNew) document.pushHistory();
  document.setNow(s => {
    const { [el.name]: _typed, ...formValues } = s.formValues;
    const elements = s.elements.map(other => {
      if (!isField(other)) return other;
      if (other.id === el.id) return { ...other, start };
      return start === true && together(el, other) ? { ...other, start: false } : other;
    });
    return { ...s, elements, formValues };
  });
};

const inOptions = (value: FormValue | undefined, options: readonly string[]): boolean => typeof value === 'string' && options.includes(value);

export const changeOptions = (el: FieldElement, options: string[], isNew = true): void => {
  const document = openDocument.get();
  if (isNew) document.pushHistory();
  document.setNow(s => {
    const { [el.name]: answer, ...others } = s.formValues;
    return {
      ...s,
      elements: s.elements.map(other =>
        other.id === el.id && isField(other) ? { ...other, options, start: inOptions(other.start, options) ? other.start : '' } : other,
      ),
      formValues: inOptions(answer, options) ? s.formValues : others,
    };
  });
};
