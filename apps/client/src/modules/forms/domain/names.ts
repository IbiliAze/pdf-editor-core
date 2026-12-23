//////////////////////////////////////////////////////////////////////////////////??DOMAIN
import { isField, type FieldElement, type FieldKind } from './fieldElement';
////////////////////////////////////////////////////////////////////////////////////////??

/** A full stop in a name parts a group from what is in it, so `a.b` is the field `b` of the group `a`, and there can be no field `a` beside it. */
const clash = (a: string, b: string): boolean => a === b || a.startsWith(`${b}.`) || b.startsWith(`${a}.`);

export const isFree = (name: string, taken: Iterable<string>): boolean => {
  for (const other of taken) if (clash(name, other)) return false;
  return true;
};

const LONGEST = 100;

/** What is wrong with a name that somebody typed, and what to do about it. Null when it will do. */
export const nameProblem = (name: string, taken: Iterable<string>): string | null => {
  if (!name.trim()) return 'Give the field a name.';
  if (name.length > LONGEST) return `Use at most ${LONGEST} characters.`;
  if (name.split('.').some(part => !part.trim())) return 'A full stop parts a group from its fields. Put words on both sides of it.';
  for (const other of taken) {
    if (other === name) return 'Another field has this name. Choose another one.';
    if (clash(other, name)) return `This does not go together with the field “${other}”. Choose another name.`;
  }
  return null;
};

/** These words, or with the next number behind them that is free. "Line 4" goes on with "Line 5". */
const numbered = (wanted: string, isTaken: (words: string) => boolean): string => {
  if (!isTaken(wanted)) return wanted;
  const [, stem, number = '1'] = /^(.*?)(?: (\d{1,6}))?$/s.exec(wanted) ?? ['', wanted];
  for (let n = Number(number) + 1; ; n += 1) if (!isTaken(`${stem} ${n}`)) return `${stem} ${n}`;
};

/** This name, or one like it when another field has it. */
export const freeName = (wanted: string, taken: Iterable<string>): string => {
  const others = [...taken];
  const isTaken = (name: string): boolean => !isFree(name, others);
  // Where a field stands in the way of a group, no number at the end helps: it is the group that has to be another one.
  const inTheWay = others.find(other => wanted.startsWith(`${other}.`));
  if (inTheWay === undefined) return numbered(wanted, isTaken);
  return `${numbered(inTheWay, isTaken)}${wanted.slice(inTheWay.length)}`;
};

/** What each of these is to be called where others come that have such names already. Those that nobody else has are not in it. */
export const otherNames = (own: Iterable<string>, theirs: readonly string[], taken: Iterable<string>): Map<string, string> => {
  const all = new Set([...taken, ...theirs]);
  const names = new Map<string, string>();
  for (const name of own) {
    if (isFree(name, theirs)) continue;
    const free = freeName(name, all);
    all.add(free);
    names.set(name, free);
  }
  return names;
};

const PLAIN: Record<FieldKind, string> = { text: 'Text', checkbox: 'Tick box', radio: 'Choice', dropdown: 'Dropdown', date: 'Date', signature: 'Signature' };

/** A name that says no more than what kind of field it is. */
export const plainName = (kind: FieldKind, taken: Iterable<string>): string => freeName(`${PLAIN[kind]} 1`, taken);

/** Words of a page as a name: a full stop would make a group of them. */
export const nameFrom = (words: string): string => words.replace(/\./g, ' ').replace(/\s+/g, ' ').trim().slice(0, LONGEST).trim();

/** What one more button of a group stands for. */
export const freeOption = (wanted: string, taken: readonly string[]): string => numbered(wanted, option => taken.includes(option));

export const buttonsOf = (elements: readonly { type: string }[], name: string): FieldElement[] =>
  elements.filter(isField).filter(field => field.kind === 'radio' && field.name === name);

export const optionsOf = (buttons: readonly FieldElement[]): string[] => buttons.map(({ option = '' }) => option);

/** What is wrong with what a button of a group stands for. */
export const optionProblem = (option: string, others: readonly string[]): string | null => {
  if (!option.trim()) return 'Say what this button stands for.';
  return others.includes(option) ? 'Another button of this group stands for that.' : null;
};

/**
 * Copies of fields get names of their own, or what is typed in one would be in the other. A radio button that is copied
 * stays in its group and stands for something new; when all of a group are copied, they are another group.
 */
export const renamedCopies = (copies: readonly FieldElement[], there: readonly { type: string }[], alsoTaken: Iterable<string>): FieldElement[] => {
  const fields = there.filter(isField);
  const taken = new Set([...alsoTaken, ...fields.map(({ name }) => name)]);
  const groups = new Map<string, string>();
  const options = new Map<string, string[]>();
  const named = (name: string): string => {
    const free = freeName(name, taken);
    taken.add(free);
    return free;
  };
  return copies.map(copy => {
    if (copy.kind !== 'radio') return { ...copy, name: named(copy.name) };
    const group = buttonsOf(fields, copy.name);
    const isWhole = copies.filter(({ kind, name }) => kind === 'radio' && name === copy.name).length === group.length;
    if (isWhole) {
      const name = groups.get(copy.name) ?? named(copy.name);
      groups.set(copy.name, name);
      return { ...copy, name };
    }
    const known = options.get(copy.name) ?? optionsOf(group);
    const option = freeOption(copy.option ?? '', known);
    options.set(copy.name, [...known, option]);
    return { ...copy, option, start: false };
  });
};
