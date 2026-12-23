////////////////////////////////////////////////////////////////////////////////??CONTEXTS
import { shownChoice, type FormField, type FormValue } from '../../document/domain';
////////////////////////////////////////////////////////////////////////////////////////??

/**
 * How large an answer of several lines is set when the form leaves the size open, as Acrobat does it. It shrinks to fit
 * the box, and never below the least.
 */
export const MULTILINE_SIZE = 12;
export const MULTILINE_LEAST = 4;

/** A box that is less wide or high than this shows nothing to anybody. */
export const LEAST_SIDE = 1;

/** What a field shows: what was typed, or else what the document had. */
export const currentValue = (field: FormField, values: Record<string, FormValue>): FormValue =>
  field.name in values ? values[field.name] : field.defaultValue;

/**
 * Whether this box or button is the one that is on. The buttons of a radio group share a name, so what is kept for them
 * is which one was chosen; what the document had is kept for each by itself.
 */
export const isChosen = (field: FormField, value: FormValue): boolean => value === true || (value !== '' && value === field.exportValue);

export const asText = (value: FormValue): string => (Array.isArray(value) ? (value[0] ?? '') : typeof value === 'boolean' ? (value ? 'Yes' : '') : value);

/** An answer as somebody reads it: a choice as the page shows it, and every one of several. */
export const readable = ({ options }: Pick<FormField, 'options'>, value: FormValue): string =>
  typeof value === 'boolean'
    ? ''
    : [value]
        .flat()
        .flatMap(one => shownChoice(options, one) || [])
        .join(', ');

/**
 * What a screen reader says for a field: what the form says it is for, or else its name. The buttons of a group have one
 * name between them, and often one description, so each says what it stands for as well.
 */
export const saidOfField = (field: FormField, onPage: readonly FormField[]): string => {
  const said = field.label ?? field.name;
  if (field.elementId !== undefined || field.type !== 'radio' || !field.exportValue) return said;
  const isItsOwn = field.label !== undefined && !onPage.some(other => other !== field && other.name === field.name && other.label === field.label);
  return isItsOwn ? said : `${said}: ${field.exportValue}`;
};
