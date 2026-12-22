////////////////////////////////////////////////////////////////////////////////??CONTEXTS
import { nid, type Rect } from '../document';
//////////////////////////////////////////////////////////////////////////////////??DOMAIN
import { HIGHLIGHT_COLOR, type HighlightElement } from './domain/elements';
////////////////////////////////////////////////////////////////////////////////////////??

export { markup } from './contribution';
export type { HighlightElement, ImageElement, LinkElement, NoteElement, PathElement, ShapeElement, TextElement, WhiteoutElement } from './domain/elements';

/** Marks an area as a highlighter would. */
export const highlightRect = (pageId: string, rect: Rect): HighlightElement => ({ id: nid(), type: 'highlight', pageId, ...rect, color: HIGHLIGHT_COLOR });
