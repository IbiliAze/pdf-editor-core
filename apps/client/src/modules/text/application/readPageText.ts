////////////////////////////////////////////////////////////////////////////////??CONTEXTS
import type { PageReader } from '../../document';
//////////////////////////////////////////////////////////////////////////////////??DOMAIN
import { groupIntoBlocks } from '../domain/blocks';
import { projectLines } from '../domain/lines';
import type { RawItem } from '../domain/rawText';
////////////////////////////////////////////////////////////////////////////////////?INFRA
import { extractRawItems } from '../infrastructure/readText';
////////////////////////////////////////////////////////////////////////////////////////??

/** What pdf.js read, by source page: turning a page puts the same words in other places, and they need not be read again. */
const cache = new Map<string, RawItem[]>();

export const forgetText = (): void => cache.clear();

export const textReader: PageReader = {
  name: 'text',
  read: async (pdfPage, viewport, page, doc) => {
    const key = page.source.kind === 'pdf' ? `${page.source.docId}:${page.source.pageIndex}` : page.id;
    const raw = cache.get(key) ?? (await extractRawItems(pdfPage, doc));
    cache.set(key, raw);
    const lines = projectLines(raw, viewport, page.id);
    return { text: { lines, blocks: groupIntoBlocks(lines) } };
  },
};
