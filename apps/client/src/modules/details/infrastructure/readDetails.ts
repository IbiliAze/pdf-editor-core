////////////////////////////////////////////////////////////////////////////////??PACKAGES
import { PDFDocument } from 'pdf-lib';
////////////////////////////////////////////////////////////////////////////////??CONTEXTS
import type { SourceDoc } from '../../document';
//////////////////////////////////////////////////////////////////////////////////??DOMAIN
import { NOTHING_HIDDEN, NOTHING_WRITTEN, type Hidden, type Written } from '../domain/details';
////////////////////////////////////////////////////////////////////////////////////?INFRA
import { findHidden } from './hidden';
////////////////////////////////////////////////////////////////////////////////////////??

/** What a file says of itself. */
export interface FileDetails {
  written: Written;
  /** The programs, first the one it was written in. */
  madeWith: string[];
  madeAt: string;
  changedAt: string;
  /** What a program wrote down besides, under names of its own. */
  others: [name: string, value: string][];
}

export const NO_DETAILS: FileDetails = { written: NOTHING_WRITTEN, madeWith: [], madeAt: '', changedAt: '', others: [] };

const wordsOf = (value: unknown): string =>
  Array.isArray(value) ? value.map(wordsOf).filter(Boolean).join(', ') : typeof value === 'string' ? value.trim() : '';

/** pdf.js reads every way there is to write such words. What the first copy lacks is taken from the second, as other programs do. */
const readFrom = async ({ pdfjs }: Pick<SourceDoc, 'pdfjs'>): Promise<FileDetails> => {
  const { info, metadata } = await pdfjs.getMetadata();
  const said = info as Record<string, unknown>;
  const either = (key: string, other: string): string => wordsOf(said[key]) || wordsOf(metadata?.get(other));
  const madeWith = [either('Creator', 'xmp:creatortool'), either('Producer', 'pdf:producer')].filter(Boolean);
  return {
    written: {
      title: either('Title', 'dc:title'),
      author: either('Author', 'dc:creator'),
      subject: either('Subject', 'dc:description'),
      keywords: either('Keywords', 'pdf:keywords'),
    },
    madeWith: [...new Set(madeWith)],
    madeAt: wordsOf(said.CreationDate),
    changedAt: wordsOf(said.ModDate),
    others: Object.entries((said.Custom as Record<string, unknown> | undefined) ?? {}).flatMap(([key, value]) =>
      wordsOf(value) ? [[key, wordsOf(value)] as [string, string]] : [],
    ),
  };
};

const known = new WeakMap<object, Promise<FileDetails>>();
const knownHidden = new WeakMap<object, Promise<Hidden>>();

const once = <T>(all: WeakMap<object, Promise<T>>, key: object, read: () => Promise<T>, none: T): Promise<T> => {
  const value = all.get(key) ?? read().catch(() => none);
  all.set(key, value);
  return value;
};

/** What this file says of itself. Nothing when it cannot be read, or is closed already. */
export const readDetails = (source: Pick<SourceDoc, 'pdfjs'> | undefined): Promise<FileDetails> =>
  source?.pdfjs ? once(known, source.pdfjs, () => readFrom(source), NO_DETAILS) : Promise.resolve(NO_DETAILS);

/** What is in this file and is not seen on its pages. All of the file is gone through for that. */
export const readHidden = (source: Pick<SourceDoc, 'bytes'>): Promise<Hidden> =>
  once(
    knownHidden,
    source.bytes,
    async () => findHidden(await PDFDocument.load(source.bytes, { ignoreEncryption: true, updateMetadata: false })),
    NOTHING_HIDDEN,
  );
