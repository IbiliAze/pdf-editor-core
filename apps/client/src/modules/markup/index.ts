////////////////////////////////////////////////////////////////////////////////??CONTEXTS
import { nid, type Rect } from '../document';
//////////////////////////////////////////////////////////////////////////////////??DOMAIN
import { HIGHLIGHT_COLOR, type HighlightElement } from './domain/elements';
////////////////////////////////////////////////////////////////////////////////////////??

export { markup } from './contribution';
export { COMMENTS_PANEL, commentName, giveName, onNamed, saidNow, useCommentName } from './application/commenting';
export { commentOf, isSilent, withComment, worded, type Comment, type CommentState, type Thread } from './domain/comments';
export { textUnder } from './domain/lineMarks';
export { badgeSize, NOTE_COLOR, NOTE_SIZE } from './domain/elements';
export { NOBODY, pdfDate, writeThread } from './infrastructure/writeComments';
export { NameField } from './presentation/NameField';
export type { HighlightElement, ImageElement, LineMarkElement, LinkElement, NoteElement, PathElement, ShapeElement, TextElement, WhiteoutElement } from './domain/elements';

/** Marks an area as a highlighter would. */
export const highlightRect = (pageId: string, rect: Rect): HighlightElement => ({ id: nid(), type: 'highlight', pageId, ...rect, color: HIGHLIGHT_COLOR });
