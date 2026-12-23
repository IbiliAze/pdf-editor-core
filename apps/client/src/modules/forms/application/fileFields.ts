////////////////////////////////////////////////////////////////////////////////??PACKAGES
import { create } from 'zustand';
////////////////////////////////////////////////////////////////////////////////??CONTEXTS
import { openDocument, removedFrom, type FormField } from '../../document';
////////////////////////////////////////////////////////////////////////////////?USE-CASES
import { isElsewhere } from './fieldNames';
//////////////////////////////////////////////////////////////////////////////////??DOMAIN
import { isTicked, type FieldElement } from '../domain/fieldElement';
////////////////////////////////////////////////////////////////////////////////////////??

/** The field of the file that somebody is in, or was in last, for as long as nothing else is selected. */
export const useHeldField = create<{ held: FormField | null }>()(() => ({ held: null }));

export const holdField = (held: FormField | null): void => useHeldField.setState({ held });

const docOf = ({ pageId }: FormField): string | null => {
  const source = openDocument.get().pages.find(({ id }) => id === pageId)?.source;
  return source?.kind === 'pdf' ? source.docId : null;
};

/** The field that is held, as long as it is there. */
export const heldField = (): FormField | null => {
  const { held } = useHeldField.getState();
  const { pages, parts } = openDocument.get();
  const page = held && pages.find(({ id }) => id === held.pageId);
  return page && !removedFrom(page, parts).includes(held.name) ? held : null;
};

/** Takes a field that came with the file out of it, wherever it stands, and what was typed in it, unless a field of another file has that for its answer as well. */
export const removeFromFile = (field: FormField): void => {
  const docId = docOf(field);
  if (docId === null) return;
  openDocument.get().commit(s => {
    const removed = s.parts.removedFields ?? {};
    const { [field.name]: _answer, ...others } = s.formValues;
    const formValues = isElsewhere(field.name, docId) ? s.formValues : others;
    return { ...s, formValues, parts: { ...s.parts, removedFields: { ...removed, [docId]: [...(removed[docId] ?? []), field.name] } } };
  });
};

const inputOf = ({ id }: Pick<FieldElement, 'id'>): HTMLElement | null => document.querySelector<HTMLElement>(`[data-field="field-${id}"]`);

/** A double click on a field that was added: the cursor goes into it, a box is ticked, and one to be signed says what can be set. */
export const fillIn = (el: FieldElement): void => {
  const input = inputOf(el);
  input?.focus();
  if (isTicked(el) || el.kind === 'signature') input?.click();
};
