////////////////////////////////////////////////////////////////////////////////??CONTEXTS
import type { FormField, FormValue } from '../../document/domain';
////////////////////////////////////////////////////////////////////////////////////////??

/**
 * How large an answer of several lines is set when the form leaves the size open, as Acrobat does it. It shrinks to fit
 * the box, and never below the least.
 */
export const MULTILINE_SIZE = 12;
export const MULTILINE_LEAST = 4;

/** What a field shows: what was typed, or else what the document had. */
export const currentValue = (field: FormField, values: Record<string, FormValue>): FormValue =>
  field.name in values ? values[field.name] : field.defaultValue;

/**
 * Whether this box or button is the one that is on. The buttons of a radio group share a name, so what is kept for them
 * is which one was chosen; what the document had is kept for each by itself.
 */
export const isChosen = (field: FormField, value: FormValue): boolean => value === true || (value !== '' && value === field.exportValue);

export const asText = (value: FormValue): string => (Array.isArray(value) ? (value[0] ?? '') : typeof value === 'boolean' ? (value ? 'Yes' : '') : value);
