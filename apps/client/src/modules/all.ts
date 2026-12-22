////////////////////////////////////////////////////////////////////////////////??CONTEXTS
import { account } from './account';
import { decorations } from './decorations';
import { exporting } from './export';
import { forms } from './forms';
import { markup } from './markup';
import { pages } from './pages';
import { redaction } from './redaction';
import { search } from './search';
import { text } from './text';
import { workspace } from './workspace';
////////////////////////////////////////////////////////////////////////////////////////??

/** Everything the editor is made of. A context that is not in this list is not in the editor. */
export const CONTEXTS = [workspace, pages, text, markup, forms, redaction, decorations, search, exporting, account];
