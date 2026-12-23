//////////////////////////////////////////////////////////////////////////////////??DOMAIN
import { removedFrom, type FormField, type FormValue } from './formFields';
import type { Page } from './page';
import type { DocumentParts } from './parts';
import { removedCommentsOn } from './removedComments';
////////////////////////////////////////////////////////////////////////////////////////??

/**
 * What a picture of a page is told of the fields of its form, by their names. A file draws its fields with the answers it
 * came with, so without this an answer would be seen twice where a field to fill in lies over it, and an old one where
 * another was typed.
 */
export interface FieldLooks {
  /** Not drawn: taken away, or shown over the picture. */
  hidden: readonly string[];
  /** Drawn with another answer than the file has. */
  answers: Readonly<Record<string, FormValue>>;
  /** Marks of comments that were taken out, by the id pdf.js gives them. They are not drawn either. */
  marks?: readonly string[];
}

interface Form {
  formFields: Record<string, FormField[]>;
  formValues: Record<string, FormValue>;
  parts: DocumentParts;
}

/** `overlaid` when the fields lie over the picture to be filled in. */
export const looksOf = (page: Page, { formFields, formValues, parts }: Form, overlaid: boolean): FieldLooks => {
  const removed = removedFrom(page, parts);
  // One that is not offered has nothing over it, and looks as its file draws it.
  const offered = (formFields[page.id] ?? []).filter(({ isOff }) => !isOff);
  const names = [...new Set(offered.map(({ name }) => name))].filter(name => !removed.includes(name));
  const taken = removedCommentsOn(page, parts);
  const marks = taken.length ? { marks: taken } : {};
  if (overlaid) return { hidden: [...removed, ...names], answers: {}, ...marks };
  return { hidden: removed, answers: Object.fromEntries(names.filter(name => name in formValues).map(name => [name, formValues[name]])), ...marks };
};
