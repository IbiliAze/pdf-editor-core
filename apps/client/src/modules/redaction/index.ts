////////////////////////////////////////////////////////////////////////////////??CONTEXTS
import { nid, type Rect } from '../document';
//////////////////////////////////////////////////////////////////////////////////??DOMAIN
import type { RedactElement } from './domain/redactElement';
////////////////////////////////////////////////////////////////////////////////////////??

export { redaction } from './contribution';
export { redactedPageIds, type RedactElement } from './domain/redactElement';

/** Marks an area to be removed. */
export const redactRect = (pageId: string, rect: Rect): RedactElement => ({ id: nid(), type: 'redact', pageId, ...rect });
