let lastNumber = 0;

/** The number of an element that is added: no other has it while the editor is open. */
export const nid = (): number => (lastNumber += 1);

let lastName = 0;

/** The id of a page, a file or a picture, with a word in front that says which. */
export const sid = (prefix: string): string => `${prefix}-${(lastName += 1)}`;
