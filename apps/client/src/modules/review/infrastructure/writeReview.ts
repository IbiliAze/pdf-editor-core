////////////////////////////////////////////////////////////////////////////////??PACKAGES
import { PDFArray, PDFDict, PDFHexString, PDFName, PDFRef, PDFString, type PDFObject } from 'pdf-lib';
////////////////////////////////////////////////////////////////////////////////??CONTEXTS
import { filePageOf, removedCommentsOn } from '../../document';
import { sweep } from '../../export';
import { pdfDate, withComment, writeThread, type Thread } from '../../markup';
import type { ExportCtx, ExportOptions, ExportRun, ExportState } from '../../workspace';
//////////////////////////////////////////////////////////////////////////////////??DOMAIN
import { readDate } from '../domain/dates';
import { hasWords, isAnswered, type PageReview } from '../domain/review';
////////////////////////////////////////////////////////////////////////////////////?INFRA
import { commentsOn, windowsOn, writesWords, type Known } from './knownComments';
import { coveredComments, redactedPages } from './redacted';
import { forgetAll } from './structure';
////////////////////////////////////////////////////////////////////////////////////////??

/**
 * `all` leaves the comments of the original as they are. `own` leaves their words out, and keeps what was said here.
 * `none` leaves out both. A mark, such as a highlight, is part of how its page looks and stays in every case. A file that is
 * stuck on a page, or a recording, is what somebody said, and goes with the words.
 */
export type CommentsKept = 'all' | 'own' | 'none';

declare module '../../workspace/application/contracts' {
  interface ExportOptions {
    /** Which comments are in the file. When it is not given: all, or what was said here when something in the document is redacted. */
    comments?: CommentsKept;
  }
}

const name = PDFName.of;

/** What a mark looks like and where it is, and nothing that anybody said. */
const LOOK = new Set(
  [
    ...[
      'Type',
      'Subtype',
      'Rect',
      'F',
      'P',
      'AP',
      'AS',
      'C',
      'CA',
      'ca',
      'BM',
      'BS',
      'Border',
      'BE',
      'IC',
      'Name',
      'QuadPoints',
      'L',
      'LE',
      'LL',
      'LLE',
      'LLO',
    ],
    ...['Vertices', 'InkList', 'RD', 'Q', 'DA', 'CL', 'IT', 'Rotate', 'OC', 'StructParent', 'IRT', 'RT'],
  ].map(name),
);

/** What is not how the page looks, but a sign that something was said, or is attached. */
const SIGNS = new Set<PDFObject | undefined>(['Text', 'FileAttachment', 'Sound'].map(name));

const textOf = (object: PDFObject | undefined): string => (object instanceof PDFString || object instanceof PDFHexString ? object.decodeText() : '');

/** What has to be cleared up once all pages are done. */
interface Cleared {
  gone: Set<PDFRef>;
  /** Kept, with other words than before or with none. */
  changed: Set<PDFRef>;
  isDone: boolean;
  isMissing: boolean;
}

/** The comments that came with one page, as they are taken out, silenced, changed and answered. */
class PageOfComments {
  private readonly all: Known[];
  private readonly byName: Map<string, Known>;
  private readonly windows: Map<PDFObject, PDFDict[]>;
  private readonly removed: readonly string[];
  private readonly gone = new Set<Known>();
  /** Windows of comments that have no words any more. */
  private readonly lost = new Set<PDFDict>();
  private readonly review: PageReview;

  constructor(
    private readonly ctx: ExportCtx,
    private readonly mode: CommentsKept,
    private readonly cleared: Cleared,
    /** What was left behind when the page was cut loose from its file (`CleanedPages`). */
    private readonly dropped: ReadonlySet<string>,
  ) {
    this.all = commentsOn(ctx);
    this.windows = windowsOn(ctx);
    this.removed = removedCommentsOn(ctx.modelPage, ctx.state.parts);
    this.byName = new Map(this.all.map(comment => [comment.name, comment]));
    this.review = (mode !== 'none' && ctx.state.parts.review?.[filePageOf(ctx.modelPage)]) || {};
  }

  write(): void {
    const { texts = {}, threads = {} } = this.review;
    this.takeOut();
    if (this.mode !== 'all') this.silenceAll();
    this.clearList();
    for (const [called, { text, changed }] of Object.entries(texts)) this.reword(this.found(called), text, changed);
    for (const [called, thread] of Object.entries(threads)) if (hasWords(thread)) this.answer(this.found(called), thread);
  }

  /** The comment that something is to be written to. It is missed when it is not there, unless it was taken out here. */
  private found(called: string): Known | undefined {
    const comment = this.byName.get(called);
    if (!comment && !this.removed.includes(called)) this.cleared.isMissing = true;
    return comment && !this.gone.has(comment) ? comment : undefined;
  }

  /** The comments that are to go. One that did not come along with its page is gone already. */
  private toRemove(): Set<Known | undefined> {
    for (const called of this.removed) {
      if (!this.byName.has(called) && !this.dropped.has(`${this.ctx.modelPage.id}\n${called}`)) this.cleared.isMissing = true;
    }
    return new Set(this.removed.map(called => this.byName.get(called)));
  }

  private windowsOf({ dict }: Known): PDFDict[] {
    const named = dict.lookup(name('Popup'));
    return [...(named instanceof PDFDict ? [named] : []), ...(this.windows.get(dict) ?? [])];
  }

  /** Takes out what was removed here, and with it what would say nothing by itself. */
  private takeOut(): void {
    const removed = this.toRemove();
    if (!removed.size) return;
    /** The nearest one that stays, going up from one that does not. */
    const stays = new Map<Known, Known | undefined>();
    for (const comment of this.all) {
      const { parent } = comment;
      const next = parent && (this.gone.has(parent) ? stays.get(parent) : parent);
      const isLost = parent !== undefined && this.gone.has(parent) && (!next || comment.isState || comment.isPart);
      if (removed.has(comment) || isLost) {
        this.gone.add(comment);
        stays.set(comment, next);
      } else if (next && next !== parent) {
        // What was answered to an answer that is gone is said to the one before that.
        comment.dict.set(name('IRT'), this.refOf(next));
        comment.parent = next;
      }
    }
  }

  /** Leaves out the words that came with the original. What somebody wrote here has something to hold on to all the same. */
  private silenceAll(): void {
    const { texts = {}, threads = {} } = this.review;
    const needed = new Set<Known>();
    for (const called of [...Object.keys(texts), ...Object.keys(threads).filter(key => hasWords(threads[key]))]) {
      for (let next = this.found(called); next && !needed.has(next); next = next.parent) needed.add(next);
    }
    for (const comment of this.all) {
      if (this.gone.has(comment)) continue;
      const isLook = !SIGNS.has(comment.kind) && (!comment.parent || comment.isPart);
      if (isLook || needed.has(comment)) this.silence(comment, comment.name in texts);
      else this.gone.add(comment);
      if (comment.parent && this.gone.has(comment.parent)) for (const key of ['IRT', 'RT']) comment.dict.delete(name(key));
    }
  }

  private silence(comment: Known, isOwn: boolean): void {
    const { dict, kind, object } = comment;
    for (const popup of this.windowsOf(comment)) this.lost.add(popup);
    // A text box without a look of its own is drawn from its words, which are words of the page.
    const isDrawnFrom = kind === name('FreeText') && !dict.has(name('AP'));
    for (const key of dict.keys()) {
      if (LOOK.has(key) || (isDrawnFrom && key === name('Contents')) || (isOwn && key === name('T'))) continue;
      dict.delete(key);
    }
    if (SIGNS.has(kind)) {
      // It is there only to be answered, as a note without words. Its own sign may spell out what it said.
      for (const key of ['AP', 'AS', 'Name']) dict.delete(name(key));
      dict.set(name('Subtype'), name('Text'));
    }
    this.isChanged(object);
  }

  private isChanged(object: PDFObject): void {
    this.cleared.isDone = true;
    if (object instanceof PDFRef) this.cleared.changed.add(object);
  }

  /** Takes what is gone off the page, with the windows that belong to it. */
  private clearList(): void {
    const list = this.ctx.page.node.Annots();
    if (!list || (!this.gone.size && !this.lost.size)) return;
    this.cleared.isDone = true;
    const dicts = new Set([...this.gone].map(({ dict }) => dict));
    for (let i = list.size() - 1; i >= 0; i -= 1) {
      const dict = list.lookup(i);
      if (!(dict instanceof PDFDict)) continue;
      const parent = dict.lookup(name('Subtype')) === name('Popup') ? dict.lookup(name('Parent')) : undefined;
      if (!dicts.has(dict) && !this.lost.has(dict) && !(parent instanceof PDFDict && dicts.has(parent))) continue;
      const object = list.get(i);
      if (object instanceof PDFRef) this.cleared.gone.add(object);
      list.remove(i);
    }
    // A window may be named by its comment alone, and by nothing else.
    for (const { dict, object } of this.gone) for (const one of [object, dict.get(name('Popup'))]) if (one instanceof PDFRef) this.cleared.gone.add(one);
  }

  private refOf(comment: Known): PDFRef {
    if (comment.object instanceof PDFRef) return comment.object;
    // Nothing can be said to what is no object of its own, so it becomes one, the same as it was.
    const ref = this.ctx.out.context.register(comment.dict);
    const list = this.ctx.page.node.Annots();
    const at = list?.asArray().indexOf(comment.object) ?? -1;
    if (at >= 0) list?.set(at, ref);
    comment.object = ref;
    return ref;
  }

  /** Puts other words in place of what one wrote oneself, everywhere that it has them. */
  private reword(comment: Known | undefined, text: string, changed: number): void {
    if (!comment) return;
    const { dict, object } = comment;
    for (const said of [dict, ...this.windowsOf(comment)]) for (const key of ['Contents', 'RC']) said.delete(name(key));
    dict.set(name('Contents'), PDFHexString.fromText(text));
    dict.set(name('M'), PDFString.of(pdfDate(changed)));
    // A drawing of the words would show the old ones. Readers have one of their own for a mark without.
    if (writesWords(dict.lookup(name('AP')))) dict.delete(name('AP'));
    this.isChanged(object);
  }

  private answer(comment: Known | undefined, thread: Thread): void {
    if (!comment) return;
    const known = comment.dict.lookup(name('Rect'));
    // An answer is read in the list, so it is as good where the comment says nowhere where it is.
    const rect = known instanceof PDFArray ? known : (this.ctx.out.context.obj([0, 0, 0, 0]) as PDFArray);
    writeThread(this.ctx.page, { ref: this.refOf(comment), rect, last: this.lastStates(comment) }, thread);
  }

  /** What each person said last has become of a comment: that is what they answer when they change their mind. */
  private lastStates(comment: Known): Map<string, PDFRef> {
    const last = new Map<string, { ref: PDFRef; at: number }>();
    for (const other of this.all) {
      if (other.about !== comment || this.gone.has(other) || !(other.object instanceof PDFRef)) continue;
      const author = textOf(other.dict.lookup(name('T')));
      const at = readDate(textOf(other.dict.lookup(name('M')))) ?? 0;
      if (at >= (last.get(author)?.at ?? 0)) last.set(author, { ref: other.object, at });
    }
    return new Map([...last].map(([author, { ref }]) => [author, ref]));
  }
}

const MISSING =
  'A comment that you changed, answered or removed could not be found in the original, so the file does not have what you did to it. Look through the comments in the file before you share it.';
/** Tells of what was typed here and cannot be on a page that is a picture. */
const tellLost = ({ options: { tell }, pages, pictured, state }: ExportRun): void => {
  const lost = pages.filter(({ modelPage: { id } }) => pictured.has(id)).map(({ modelPage }) => modelPage);
  const isAnswerLost = lost.some(page => isAnswered(state.parts.review?.[filePageOf(page)], removedCommentsOn(page, state.parts)));
  const isCovered = coveredComments({ pages: lost, elements: state.elements }).size > 0;
  const what = [
    ...(isAnswerLost ? ['what you said to the comments that came with a redacted page'] : []),
    ...(isCovered ? ['what you wrote in a comment that lies under a redaction'] : []),
  ];
  if (what.length) tell?.(`Not in the file: ${what.join(', and ')}. To keep it, write it as a note beside the redaction.`, true);
};

/** Writes what was said here to the comments of the original, and takes out what was taken out. Whatever nobody touched is left as it is. */
export const writeReview = async (run: ExportRun): Promise<void> => {
  const { out, options, pages, pictured, forPicture, state, cleaned } = run;
  // The words of a comment may be the words that were redacted, wherever it is, and also when that page is not in the file.
  const mode = forPicture ? 'none' : (options.comments ?? (redactedPages(state).size ? 'own' : 'all'));
  if (mode !== 'none') tellLost(run);
  const cleared: Cleared = { gone: new Set(), changed: new Set(), isDone: false, isMissing: false };
  for (const ctx of pages) {
    if (pictured.has(ctx.modelPage.id)) continue;
    const isTouched = state.parts.review?.[filePageOf(ctx.modelPage)] || removedCommentsOn(ctx.modelPage, state.parts).length;
    if (isTouched || (mode !== 'all' && ctx.annotations.size)) new PageOfComments(ctx, mode, cleared, cleaned.dropped).write();
  }
  if (cleared.isMissing) options.tell?.(MISSING, true);
  if (!cleared.isDone) return;
  forgetAll(out.context, cleared.gone, cleared.changed);
  // What was drawn has to have its place among the file's objects before anything is taken out of them.
  await out.flush();
  sweep(out);
};

/** Leaves out what was said here: from a file that is to have no comments, and from the picture of a page, which cannot hold them. */
export const withoutComments = (state: ExportState, { comments }: ExportOptions, forPicture: boolean): ExportState => {
  if (comments !== 'none' && !forPicture) return state;
  return { ...state, elements: state.elements.flatMap(el => (el.type === 'note' ? [] : [withComment(el, undefined)])) };
};
