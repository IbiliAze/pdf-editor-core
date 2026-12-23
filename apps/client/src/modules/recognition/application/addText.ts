////////////////////////////////////////////////////////////////////////////////??CONTEXTS
import type { DocumentParts, Page, PageText } from '../../document';
//////////////////////////////////////////////////////////////////////////////////??DOMAIN
import { recognisedOn, textOf, type RecognisedPage } from '../domain/recognised';
////////////////////////////////////////////////////////////////////////////////////////??

/** What the recognised part of a page's text was made from. It is made once, and not again each time something else changes. */
const madeFrom = new WeakMap<PageText, RecognisedPage>();

/** Puts what was recognised on a page behind its own text, in place of what was put there before. */
export const addRecognised = (text: PageText, page: Page, parts: DocumentParts): PageText => {
  const read = recognisedOn(page, parts);
  if (madeFrom.get(text) === read) return text;
  const own = text.lines.filter(line => !line.recognised);
  const ownIds = new Set(own.map(({ id }) => id));
  const kept: PageText = { lines: own, blocks: text.blocks.filter(({ lineIds }) => lineIds.every(id => ownIds.has(id))) };
  if (!read) return kept;
  const { lines, blocks } = textOf(page, read);
  const both: PageText = { lines: [...kept.lines, ...lines], blocks: [...kept.blocks, ...blocks] };
  madeFrom.set(both, read);
  return both;
};
