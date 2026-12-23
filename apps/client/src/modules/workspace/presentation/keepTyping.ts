////////////////////////////////////////////////////////////////////////////////??PACKAGES
import type { FocusEvent } from 'react';
////////////////////////////////////////////////////////////////////////////////?USE-CASES
import { commitSession } from '../application/elements';
////////////////////////////////////////////////////////////////////////////////////////??

/**
 * Text that is being typed is kept as soon as the focus leaves it. But its font, its size and its colour are changed
 * from beside the document, and a press there must not end the typing. What changes it is marked, and the focus may go
 * to and fro between it and the text.
 */
const STYLING = 'data-styles-typing';
const TYPING = 'data-typing';

const isIn = (to: EventTarget | null, attribute: string): boolean => to instanceof Element && to.closest(`[${attribute}]`) !== null;

/** For the field that is typed in. */
export const typingField = { [TYPING]: true };

/** Whether the focus went from the text to what changes how it looks. */
export const goesToStyling = ({ relatedTarget }: FocusEvent): boolean => isIn(relatedTarget, STYLING);

/** For what changes the text being typed. When the focus goes on from there to anything else, the typing ends. */
export const stylesTyping = {
  [STYLING]: true,
  onBlur: ({ relatedTarget }: FocusEvent): void => {
    if (!isIn(relatedTarget, STYLING) && !isIn(relatedTarget, TYPING)) commitSession();
  },
};
