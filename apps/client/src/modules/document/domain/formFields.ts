//////////////////////////////////////////////////////////////////////////////////??DOMAIN
import type { Rect } from './geometry';
////////////////////////////////////////////////////////////////////////////////////////??

export type FormFieldType = 'text' | 'checkbox' | 'radio' | 'combo' | 'list';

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
}

export type FormValue = string | boolean | string[];
