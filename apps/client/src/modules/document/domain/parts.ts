/**
 * What a context keeps with the document besides its pages and what was added to them: its bookmarks, its details, the
 * words that were recognised in a picture. It is undone and redone with the rest, and it reaches the export. Each context
 * adds its own by declaration merging, as with `ElementMap`:
 *   declare module '../../document/domain/parts' { interface DocumentParts { outline?: Outline } }
 *
 * Plain data only, such as JSON can hold, because it is kept in the browser with the document. Every part is optional: a
 * document starts with none, and one that was kept by an older release may lack any.
 */
export interface DocumentParts {}
