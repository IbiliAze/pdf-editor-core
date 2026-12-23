////////////////////////////////////////////////////////////////////////////////??CONTEXTS
import { account } from './account';
import { compare } from './compare';
import { convert } from './convert';
import { decorations } from './decorations';
import { details } from './details';
import { exporting } from './export';
import { forms } from './forms';
import { library } from './library';
import { markup } from './markup';
import { outline } from './outline';
import { pages } from './pages';
import { recognition } from './recognition';
import { redaction } from './redaction';
import { review } from './review';
import { search } from './search';
import { text } from './text';
import { workspace } from './workspace';
////////////////////////////////////////////////////////////////////////////////////////??

/** Everything the editor is made of. A context that is not in this list is not in the editor. */
export const CONTEXTS = [workspace, pages, outline, text, markup, review, forms, redaction, decorations, details, recognition, search, exporting, convert, compare, account, library];
