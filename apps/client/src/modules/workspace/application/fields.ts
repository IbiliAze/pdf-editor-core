////////////////////////////////////////////////////////////////////////////////??CONTEXTS
import { readAmong, removedFrom, type DocumentParts, type EditorElement, type FormField, type Page } from '../../document';
////////////////////////////////////////////////////////////////////////////////?USE-CASES
import { kindOf } from './registry';
////////////////////////////////////////////////////////////////////////////////////////??

/** Whether something that was added is a field to be filled in. */
export const isFormField = (el: EditorElement): boolean => Boolean(kindOf(el)?.formField?.(el));

interface Fields {
  formFields: Record<string, FormField[]>;
  parts: DocumentParts;
  elements: readonly EditorElement[];
}

/**
 * The fields of a page: those of its file that are still there, with the ones that were added here among them, in the order
 * they are gone through. Nobody sees some of them (`isOff`): what shows fields leaves them out, and what looks for words does
 * not.
 */
export const fieldsOn = (page: Page, { formFields, parts, elements }: Fields): FormField[] => {
  const removed = removedFrom(page, parts);
  const own = (formFields[page.id] ?? []).filter(({ name }) => !removed.includes(name));
  const added = elements.flatMap(el => (el.pageId === page.id ? (kindOf(el)?.formField?.(el) ?? []) : []));
  return added.length ? readAmong(own, added) : own;
};
