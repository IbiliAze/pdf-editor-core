////////////////////////////////////////////////////////////////////////////////??CONTEXTS
import { openDocument, type DocumentParts, type Page, type PageText } from '../../document';
import { pageInView } from '../../workspace';
////////////////////////////////////////////////////////////////////////////////?USE-CASES
import { useRecognition } from './recognise';
//////////////////////////////////////////////////////////////////////////////////??DOMAIN
import { recognisedOn, sourcePageOf } from '../domain/recognised';
////////////////////////////////////////////////////////////////////////////////////////??

/** The pages of a file that have no text and were not read for any. Only pages that the editor has looked at count. */
export const withoutText = (pages: readonly Page[], pageText: Readonly<Record<string, PageText>>, parts: DocumentParts): Page[] =>
  pages.filter(page => sourcePageOf(page) && pageText[page.id]?.lines.length === 0 && !recognisedOn(page, parts));

/** Whether there is a page that could be read now. */
export const canRecognise = (): boolean => !useRecognition.getState().underway && openDocument.get().pages.some(sourcePageOf);

/** Asks which pages, and in what language. */
export const askToRecognise = (): void => {
  const seen = pageInView();
  if (seen && canRecognise()) useRecognition.setState({ asking: { pageId: seen.page.id } });
};
