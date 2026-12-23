//////////////////////////////////////////////////////////////////////////////////??DOMAIN
import type { Rect } from './geometry';
import type { Page, Rotation } from './page';
import type { DocumentParts } from './parts';
////////////////////////////////////////////////////////////////////////////////////////??

/** A box for a signature takes no answer here: another program signs it. */
export type FormFieldType = 'text' | 'checkbox' | 'radio' | 'combo' | 'list' | 'signature';

export interface FormField {
  id: string;
  pageId: string;
  /** fully qualified field name, matches pdf-lib's getField() */
  name: string;
  type: FormFieldType;
  rect: Rect;
  defaultValue: string | boolean | string[];
  options?: { value: string; label: string }[];
  /** the /AP on-state for this particular widget (checkbox / radio) */
  exportValue?: string;
  readOnly: boolean;
  multiline: boolean;
  maxLen?: number;
  required?: boolean;
  /**
   * it is not offered, because nobody sees it, as its layer is off or its box is hidden or has no area, or because it has
   * no name to be filled in by. What it says is in the file all the same, for whoever looks for it to take it out
   */
  isOff?: true;
  /** nobody sees it. One that is off for want of a name is seen */
  isHidden?: true;
  /** what the form says it is for. A name is often a number and a bracket, so this is what is read out where there is one */
  label?: string;
  /** what its answer is turned by on the page as it is shown, clockwise: a page that was turned here takes it along */
  angle?: Rotation;
  /** said in it while it is empty */
  hint?: string;
  /** the size and the colour of its type, when they are known */
  size?: number;
  color?: string;
  /** the element it is, when it was added here and the file does not have it yet */
  elementId?: number;
}

export type FormValue = string | boolean | string[];

/**
 * What the page shows for a choice of a dropdown or a list: its label, or what it stands for where it has none. The empty
 * choice is no choice, whatever an option for it says to do.
 */
export const shownChoice = (options: FormField['options'], choice: string): string =>
  choice && (options?.find(({ value }) => value === choice)?.label || choice);

declare module './parts' {
  interface DocumentParts {
    /** Fields of a file that were taken away here, by the id of the file and then by name. */
    removedFields?: Readonly<Record<string, readonly string[]>>;
  }
}

const NONE: readonly string[] = [];

/** The names of the fields that were taken away from the file a page is of. */
export const removedFrom = ({ source }: Pick<Page, 'source'>, { removedFields }: DocumentParts): readonly string[] =>
  (source.kind === 'pdf' ? removedFields?.[source.docId] : undefined) ?? NONE;
