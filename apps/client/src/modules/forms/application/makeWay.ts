////////////////////////////////////////////////////////////////////////////////??CONTEXTS
import { openDocument, type MakeWay } from '../../document';
////////////////////////////////////////////////////////////////////////////////?USE-CASES
import { allNamesIn, learnNames, namesIn, usedNames } from './fieldNames';
import { useFieldTool } from './fieldTool';
//////////////////////////////////////////////////////////////////////////////////??DOMAIN
import { isField } from '../domain/fieldElement';
import { otherNames } from '../domain/names';
////////////////////////////////////////////////////////////////////////////////////////??

/**
 * Another file is about to be added. Fields of one name have one answer between them, so a field that was added here and
 * is called as one of that file is gets a free name, and what was typed in it goes with it. The file's own would show it
 * otherwise, and be written with it.
 */
export const makeWay: MakeWay = async ({ pdfjs }) => {
  void learnNames();
  // Its pages are not read yet, and may not be for a long time.
  const theirs = await (openDocument.get().elements.some(isField) ? allNamesIn(pdfjs) : namesIn(pdfjs));
  return s => {
    const names = otherNames(new Set(s.elements.filter(isField).map(({ name }) => name)), theirs, usedNames());
    if (!names.size) return s;
    const { group } = useFieldTool.getState();
    if (group !== null) useFieldTool.setState({ group: names.get(group) ?? group });
    return {
      ...s,
      elements: s.elements.map(el => (isField(el) ? { ...el, name: names.get(el.name) ?? el.name } : el)),
      formValues: Object.fromEntries(Object.entries(s.formValues).map(([name, answer]) => [names.get(name) ?? name, answer])),
    };
  };
};
