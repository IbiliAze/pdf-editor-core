////////////////////////////////////////////////////////////////////////////////??CONTEXTS
import { annotationNames, refIn, rgbToHex, type PDFDocumentProxy } from '../../document';
//////////////////////////////////////////////////////////////////////////////////??DOMAIN
import { readDate } from '../domain/dates';
import { isComment, stateIn, type FileComment, type FilePageComments } from '../domain/fileComments';
////////////////////////////////////////////////////////////////////////////////////////??

/** What pdf.js tells of an annotation. Whoever made the file wrote what is in it, so nothing is taken for granted. */
interface Annotation {
  id: string;
  subtype?: string;
  rect: number[];
  quadPoints?: ArrayLike<number> | null;
  color?: ArrayLike<number> | null;
  titleObj?: { str: string };
  contentsObj?: { str: string };
  richText?: { str: string } | null;
  creationDate?: string | null;
  modificationDate?: string | null;
  inReplyTo?: string | null;
  replyType?: string;
  state?: unknown;
  stateModel?: unknown;
  annotationFlags?: number;
  hasAppearance?: boolean;
}

/** Of `F` (ISO 32000-1, table 165): hidden, and not to be seen on a screen. */
const UNSEEN = 2 | 32;

/** pdf.js hands these on as they are in the file: a name, or the bytes of a string. */
const wordOf = (value: unknown): string => {
  if (typeof value === 'object' && value && 'name' in value) return String(value.name);
  if (typeof value !== 'string') return '';
  if (!value.startsWith('\xfe\xff')) return value;
  return new TextDecoder('utf-16be').decode(Uint8Array.from(value.slice(2), byte => byte.charCodeAt(0)));
};

const boxOf = (points: readonly number[]): [number, number, number, number] => {
  const xs = points.filter((_, i) => i % 2 === 0);
  const ys = points.filter((_, i) => i % 2 === 1);
  return [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)];
};

/** Four corners each. What is over is none. */
const areasOf = (points: ArrayLike<number>): [number, number, number, number][] => {
  const all = Array.from(points);
  return Array.from({ length: Math.floor(all.length / 8) }, (_, i) => boxOf(all.slice(i * 8, i * 8 + 8)));
};

const commentIn = (one: Annotation, name: string): FileComment => {
  const { subtype = '', rect, quadPoints, color, inReplyTo, annotationFlags = 0 } = one;
  const isState = one.state !== undefined && one.state !== null;
  const state = isState && ['', 'Review'].includes(wordOf(one.stateModel)) ? stateIn(wordOf(one.state)) : undefined;
  const areas = quadPoints && areasOf(quadPoints);
  return {
    name,
    subtype,
    author: one.titleObj?.str.trim() ?? '',
    text: (one.contentsObj?.str || one.richText?.str) ?? '',
    at: readDate(one.creationDate),
    changed: readDate(one.modificationDate),
    ...(inReplyTo ? { answers: inReplyTo } : {}),
    ...(inReplyTo && one.replyType === 'Group' ? { isPart: true } : {}),
    ...(state ? { state } : {}),
    ...(isState && !state ? { isOther: true } : {}),
    rect: boxOf(rect),
    ...(areas?.length ? { areas } : {}),
    ...(color?.length === 3 ? { color: rgbToHex({ r: color[0], g: color[1], b: color[2] }) } : {}),
    ...(annotationFlags & UNSEEN ? { isHidden: true } : {}),
    ...(one.hasAppearance ? { hasLook: true } : {}),
  };
};

/** The comments on one page of a file, in the order the file lists them. */
export const readComments = async (pdfjs: PDFDocumentProxy, pageIndex: number): Promise<FilePageComments> => {
  const page = await pdfjs.getPage(pageIndex + 1);
  const all = (await page.getAnnotations({ intent: 'any' })) as Annotation[];
  const names = annotationNames(all.map(({ id, subtype = '', contentsObj }) => ({ ref: refIn(id), subtype, words: contentsObj?.str ?? '' })));
  const [x1, y1, x2, y2] = page.view;
  // One that the page lists twice is still one.
  const comments = new Map<string, FileComment>();
  for (const [i, one] of all.entries()) if (names[i] && isComment(one.subtype ?? '')) comments.set(names[i], commentIn(one, names[i]));
  return {
    comments: [...comments.values()],
    view: [x1, y1, x2, y2],
    unit: page.userUnit,
  };
};
