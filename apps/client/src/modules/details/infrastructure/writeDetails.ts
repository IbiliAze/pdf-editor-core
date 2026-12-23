////////////////////////////////////////////////////////////////////////////////??PACKAGES
import { PDFDict, PDFHexString, PDFName, type PDFDocument } from 'pdf-lib';
////////////////////////////////////////////////////////////////////////////////??CONTEXTS
import { sweep } from '../../export';
import type { ExportRun } from '../../workspace';
//////////////////////////////////////////////////////////////////////////////////??DOMAIN
import { FIELDS, isSameWritten, NOTHING_WRITTEN, writtenWith, type Field, type Written } from '../domain/details';
////////////////////////////////////////////////////////////////////////////////////?INFRA
import { takeOutHidden } from './hidden';
import { readDetails } from './readDetails';
////////////////////////////////////////////////////////////////////////////////////////??

const KEYS: Record<Field, string> = { title: 'Title', author: 'Author', subject: 'Subject', keywords: 'Keywords' };

const infoOf = ({ context }: PDFDocument): PDFDict => {
  const { Info } = context.trailerInfo;
  const known = context.lookup(Info);
  if (known instanceof PDFDict) return known;
  const info = context.obj({});
  context.trailerInfo.Info = context.register(info);
  return info;
};

/** What was drawn has to have its place among the file's objects before anything is taken out of them. */
const takeAway = async (out: PDFDocument): Promise<void> => {
  await out.flush();
  sweep(out);
};

/** Nothing of what the file said of itself is in it after this, and of what it was made from. */
const clean = async (out: PDFDocument): Promise<void> => {
  await out.flush();
  takeOutHidden(out);
  delete out.context.trailerInfo.Info;
  delete out.context.trailerInfo.ID;
  await takeAway(out);
};

const write = async (out: PDFDocument, written: Written): Promise<void> => {
  const info = infoOf(out);
  for (const field of FIELDS) {
    const key = PDFName.of(KEYS[field]);
    if (written[field]) info.set(key, PDFHexString.fromText(written[field]));
    else info.delete(key);
  }
  // Its second copy would still say what it said before, and there are programs that go by that one.
  out.catalog.delete(PDFName.of('Metadata'));
  await takeAway(out);
};

/** Writes the details as they were typed, or takes all of them out. A file whose details nobody touched is left as it is. */
export const writeDetails = async ({ out, state, strategy, pages, options }: ExportRun): Promise<void> => {
  const { details } = state.parts;
  if (!details) return;
  if (details.clean) {
    await clean(out);
    options.tell?.('All details of the document were removed.');
    return;
  }
  // A new file says nothing by itself.
  const [first] = pages;
  const source = strategy === 'inplace' && first.modelPage.source.kind === 'pdf' ? state.sources[first.modelPage.source.docId] : undefined;
  const original = source ? (await readDetails(source)).written : NOTHING_WRITTEN;
  const written = writtenWith(original, details);
  if (!isSameWritten(original, written)) await write(out, written);
};
