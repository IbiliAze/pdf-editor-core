////////////////////////////////////////////////////////////////////////////////??CONTEXTS
import type { ImageAsset, Snapshot, SourceFile, StoredDocument } from '../../document/domain';
////////////////////////////////////////////////////////////////////////////////////////??

/** What a record of this release looks like. One of a later release has a higher number, and is left as it is. */
export const VERSION = 1;

/**
 * What became of the work in a document that is kept: there is none, because it is as it was opened; all of it is in a file
 * that was downloaded; or some of it is nowhere else.
 */
export type Work = 'none' | 'downloaded' | 'here';

/** A file that a kept document is made of, without its bytes, which lie by themselves. A locked one is never kept. */
export type KeptSource = Omit<SourceFile, 'bytes' | 'encrypted'>;
export type KeptAsset = Omit<ImageAsset, 'bytes' | 'url'>;

/** What is kept of a document beside its bytes and its snapshot: enough to list it by, and to put it together again. */
export interface KeptRecord {
  id: string;
  version: typeof VERSION;
  name: string;
  pageCount: number;
  /** Of the bytes of its files and pictures, all together. */
  bytes: number;
  savedAt: number;
  work: Work;
  /** The first page, small, as a `data:` address. Null until it was drawn, or when it could not be. */
  picture: string | null;
  sources: KeptSource[];
  assets: KeptAsset[];
  lastNid: number;
  /** What was being typed beside the pages and is not finished, by the context that it belongs to. Missing when there was nothing. */
  typed?: Readonly<Record<string, unknown>>;
}

const isObject = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null;

/** Whether something of it is nowhere else: changes that are in no file, or what somebody has not finished writing. */
export const isDear = ({ work, typed }: { work?: unknown; typed?: unknown }): boolean => work === 'here' || isObject(typed);

/** A line in the list of recent documents. */
export type RecentDocument = Pick<KeptRecord, 'id' | 'name' | 'pageCount' | 'savedAt' | 'work' | 'picture'> & {
  /** One of a later release, or a damaged one, can only be removed. */
  state: 'ready' | 'newer' | 'damaged';
};

const isText = (value: unknown): value is string => typeof value === 'string';
const isNumber = (value: unknown): value is number => typeof value === 'number' && Number.isFinite(value);
const areNamed = (value: unknown): boolean => Array.isArray(value) && value.every(item => isObject(item) && isText(item.id));

/** Whether this release can read it. What lies in the browser may have been written by another one, or be damaged. */
export const isRecord = (value: unknown): value is KeptRecord =>
  isObject(value) &&
  value.version === VERSION &&
  isText(value.id) &&
  isText(value.name) &&
  isNumber(value.pageCount) &&
  isNumber(value.bytes) &&
  isNumber(value.savedAt) &&
  areNamed(value.sources) &&
  areNamed(value.assets);

const isNewer = (value: unknown): boolean => isObject(value) && isNumber(value.version) && value.version > VERSION;

/** What the list says of a record, whatever is in it. A picture is only ever shown when it is one. */
export const recentOf = (id: string, value: unknown): RecentDocument => {
  const { name, pageCount, savedAt, work, typed, picture } = isObject(value) ? value : {};
  return {
    id,
    name: isText(name) && name ? name : 'Untitled',
    pageCount: isNumber(pageCount) ? pageCount : 0,
    savedAt: isNumber(savedAt) ? savedAt : 0,
    work: !isDear({ work, typed }) && (work === 'none' || work === 'downloaded') ? work : 'here',
    picture: isText(picture) && picture.startsWith('data:image/') ? picture : null,
    state: isRecord(value) ? 'ready' : isNewer(value) ? 'newer' : 'damaged',
  };
};

export const newestFirst = (a: RecentDocument, b: RecentDocument): number => b.savedAt - a.savedAt;

const isPage = (value: unknown): boolean => isObject(value) && isText(value.id) && isObject(value.source) && isNumber(value.width) && isNumber(value.height);
const isElement = (value: unknown): boolean => isObject(value) && isNumber(value.id) && isText(value.type) && isText(value.pageId);
const isMissingOr = (is: (value: unknown) => boolean, value: unknown): boolean => value === undefined || is(value);

/** Whether the editor can show it. What came with a later release may be missing, and what is there has to be right. */
const isSnapshot = (value: unknown): value is Partial<Snapshot> & Pick<Snapshot, 'pages'> =>
  isObject(value) &&
  Array.isArray(value.pages) &&
  value.pages.length > 0 &&
  value.pages.every(isPage) &&
  isMissingOr(elements => Array.isArray(elements) && elements.every(isElement), value.elements) &&
  [value.formValues, value.decorations, value.parts].every(part => isMissingOr(isObject, part));

/** Puts a document together from what was kept of it. Null when something is missing, because half of one is worse than none. */
export const documentFrom = (record: unknown, snapshot: unknown, bytesOf: (id: string) => unknown): StoredDocument | null => {
  if (!isRecord(record) || !isSnapshot(snapshot)) return null;
  const sources: SourceFile[] = [];
  const assets: Omit<ImageAsset, 'url'>[] = [];
  for (const source of record.sources) {
    const bytes = bytesOf(source.id);
    if (!(bytes instanceof ArrayBuffer)) return null;
    sources.push({ ...source, bytes, encrypted: false });
  }
  for (const asset of record.assets) {
    const bytes = bytesOf(asset.id);
    if (!(bytes instanceof ArrayBuffer)) return null;
    assets.push({ ...asset, bytes });
  }
  const known = new Set(sources.map(({ id }) => id));
  if (snapshot.pages.some(({ source }) => source.kind === 'pdf' && !known.has(source.docId))) return null;
  return { documentId: record.id, fileName: record.name, sources, assets, snapshot, lastNid: record.lastNid };
};
