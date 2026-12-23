////////////////////////////////////////////////////////////////////////////////??PACKAGES
import { PDFArray, PDFDict, PDFName, PDFStream, type PDFObject } from 'pdf-lib';
////////////////////////////////////////////////////////////////////////////////??CONTEXTS
import type { ExportCtx } from '../../workspace';
//////////////////////////////////////////////////////////////////////////////////??DOMAIN
import { isComment } from '../domain/fileComments';
////////////////////////////////////////////////////////////////////////////////////////??

const name = PDFName.of;

/** A comment of the original in the file that is being written. */
export interface Known {
  name: string;
  object: PDFObject;
  dict: PDFDict;
  kind: PDFObject | undefined;
  /** What it is said to. */
  parent?: Known;
  /** It says what has become of a comment: of which, however often somebody changed their mind. */
  isState: boolean;
  about?: Known;
  /** It is a part of the one that it is tied to, as the stroke is of words that are to be replaced. */
  isPart: boolean;
}

/** Each comes after the one that it is said to. Where they answer one another in a ring, the ring is open at one of them. */
const inOrder = (all: Iterable<Known>): Known[] => {
  const order: Known[] = [];
  const done = new Set<Known>();
  for (const comment of all) {
    const path = new Set<Known>();
    let next: Known | undefined = comment;
    while (next && !done.has(next)) {
      path.add(next);
      if (next.parent && path.has(next.parent)) next.parent = undefined;
      next = next.parent;
    }
    for (const member of [...path].reverse()) {
      done.add(member);
      order.push(member);
    }
  }
  return order;
};

/** The comments that came with a page, each after the one that it is said to. */
export const commentsOn = ({ annotations, out }: Pick<ExportCtx, 'annotations' | 'out'>): Known[] => {
  const known = new Map<PDFDict, Known>();
  for (const [called, object] of annotations) {
    const dict = out.context.lookup(object);
    if (!(dict instanceof PDFDict)) continue;
    const kind = dict.lookup(name('Subtype'));
    if (!isComment(kind instanceof PDFName ? kind.decodeText() : '')) continue;
    known.set(dict, { name: called, object, dict, kind, isState: dict.has(name('State')), isPart: dict.lookup(name('RT')) === name('Group') });
  }
  for (const comment of known.values()) {
    const answers = comment.dict.lookup(name('IRT'));
    if (answers instanceof PDFDict) comment.parent = known.get(answers);
  }
  const ordered = inOrder(known.values());
  for (const comment of ordered) if (comment.isState) comment.about = comment.parent?.isState ? comment.parent.about : comment.parent;
  return ordered;
};

/** The windows on a page by the comment that they say is theirs. It need not say the same of them. */
export const windowsOn = ({ page }: Pick<ExportCtx, 'page'>): Map<PDFObject, PDFDict[]> => {
  const windows = new Map<PDFObject, PDFDict[]>();
  const list = page.node.lookup(name('Annots'));
  for (let i = 0; list instanceof PDFArray && i < list.size(); i += 1) {
    const window = list.lookup(i);
    const parent = window instanceof PDFDict && window.lookup(name('Subtype')) === name('Popup') ? window.lookup(name('Parent')) : undefined;
    if (parent) windows.set(parent, [...(windows.get(parent) ?? []), window as PDFDict]);
  }
  return windows;
};

/** Whether a drawing may have letters in it. */
export const writesWords = (look: PDFObject | undefined, seen = new Set<PDFObject>()): boolean => {
  if (!look || seen.has(look)) return false;
  seen.add(look);
  if (look instanceof PDFStream) {
    const resources = look.dict.lookup(name('Resources'));
    // One that names none of its own has those of its page, which has letters.
    if (!(resources instanceof PDFDict)) return true;
    if (resources.has(name('Font'))) return true;
    const drawn = resources.lookup(name('XObject'));
    return drawn instanceof PDFDict && drawn.keys().some(key => writesWords(drawn.lookup(key), seen));
  }
  return look instanceof PDFDict && look.keys().some(key => writesWords(look.lookup(key), seen));
};
