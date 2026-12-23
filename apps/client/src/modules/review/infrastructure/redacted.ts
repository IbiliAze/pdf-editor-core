////////////////////////////////////////////////////////////////////////////////??CONTEXTS
import { splitRedacted } from '../../export';
import { commentOf } from '../../markup';
import { registry, type ExportState } from '../../workspace';
//////////////////////////////////////////////////////////////////////////////////??DOMAIN
import { hasWords } from '../domain/review';
////////////////////////////////////////////////////////////////////////////////////////??

type Shown = Pick<ExportState, 'pages' | 'elements'>;

/** The pages of the document that leave it as a picture, because something on them is redacted. */
export const redactedPages = ({ pages, elements }: Shown): ReadonlySet<string> =>
  new Set(
    registry().picturer?.pages(
      { elements },
      pages.map(({ id }) => id),
    ),
  );

/** What was said here about something that a later redaction lies over: the numbers of those elements. It goes with what is beneath. */
export const coveredComments = (state: Shown): ReadonlySet<number> => {
  const covered = new Set<number>();
  for (const pageId of redactedPages(state)) {
    // Where a comment is takes no text of the page to know.
    const onTop = new Set(splitRedacted({ elements: state.elements, linesById: {}, blocksById: {} }, pageId).onTop);
    for (const el of state.elements) if (el.pageId === pageId && hasWords(commentOf(el)) && !onTop.has(el)) covered.add(el.id);
  }
  return covered;
};
