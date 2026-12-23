////////////////////////////////////////////////////////////////////////////////??PACKAGES
import { IconMessage } from '@eightmile/icons/static';
import { useEffect, useRef, useState, type CSSProperties, type KeyboardEvent } from 'react';
////////////////////////////////////////////////////////////////////////////////??CONTEXTS
import { openDocument, windowOf, type EditorElement, type Rect } from '../../document';
import { editor, runCommand, useEditor, type RenderCtx } from '../../workspace';
////////////////////////////////////////////////////////////////////////////////?USE-CASES
import { COMMENTS_PANEL, commentName, finishWriting, giveName, startWriting, useCommenting, writeComment } from '../application/commenting';
//////////////////////////////////////////////////////////////////////////////////??DOMAIN
import { commentOf, isSilent } from '../domain/comments';
import { badgeSize } from '../domain/elements';
//////////////////////////////////////////////////////////////////////////////////??STYLES
import glass from '../../../theme/glass.module.css';
import classes from './comments.module.css';
//////////////////////////////////////////////////////////////////////////////??COMPONENTS
import { NameField } from './NameField';
////////////////////////////////////////////////////////////////////////////////////////??

const PAPER = { w: 216, h: 104, withName: 216 };
const GAP = 8;
/** The button beside a mark: about how wide it is, and how high. */
const TAG = { w: 128, h: 32 };

interface Beside {
  ctx: Pick<RenderCtx, 'page' | 'zoom'>;
  /** What it stands beside, on the page as shown. */
  box: Rect;
}

const onDesk = ({ page, zoom }: Beside['ctx'], { x, y, w, h }: Rect) => {
  const seen = windowOf(page);
  return {
    left: x * zoom,
    right: (x + w) * zoom,
    top: y * zoom,
    bottom: (y + h) * zoom,
    page: { left: seen.x * zoom, right: (seen.x + seen.w) * zoom, top: seen.y * zoom, bottom: (seen.y + seen.h) * zoom },
  };
};

const within = (value: number, least: number, most: number): number => Math.max(least, Math.min(value, most));

/** To the right of what it is about, or to the left, or under it: where it is on the page, which is all that a phone shows. */
const placeOf = ({ ctx, box }: Beside, height: number): CSSProperties => {
  const { left, right, top, bottom, page } = onDesk(ctx, box);
  const lowest = page.bottom - height - GAP;
  const beside = within(top, page.top, Math.max(page.top, lowest));
  if (right + GAP + PAPER.w <= page.right) return { left: right + GAP, top: beside };
  if (left - GAP - PAPER.w >= page.left) return { left: left - GAP - PAPER.w, top: beside };
  const under = bottom + GAP;
  return {
    left: within(left, page.left, Math.max(page.left, page.right - PAPER.w)),
    top: under > lowest && top - GAP - height >= page.top ? top - GAP - height : under,
  };
};

/** Where the comment on a note or a mark is written. It is open for as long as the focus is in it. */
const Paper = ({ el, ctx, box }: Beside & { el: EditorElement }) => {
  const text = useRef<HTMLTextAreaElement>(null);
  const name = useRef<HTMLInputElement>(null);
  const isWritten = useRef(false);
  const [asksName] = useState(() => commentName() === null);
  const comment = commentOf(el);

  useEffect(() => {
    text.current?.focus({ preventScroll: true });
  }, []);

  const write = (value: string) => {
    if (!isWritten.current) openDocument.get().pushHistory();
    isWritten.current = true;
    writeComment(el.id, value);
  };
  const close = () => {
    // Whoever wrote nothing was not asked anything yet.
    if (asksName && isWritten.current && !isSilent(comment)) giveName(name.current?.value ?? '');
    finishWriting(el.id);
  };
  const onKeyDown = (event: KeyboardEvent) => {
    if (event.nativeEvent.isComposing) return;
    if (event.key === 'Escape' || (event.key === 'Enter' && (event.metaKey || event.ctrlKey || event.currentTarget === name.current))) close();
  };

  return (
    <div
      className={`${classes.paper} ${glass.raised}`}
      style={{ width: PAPER.w, ...placeOf({ ctx, box }, asksName ? PAPER.withName : PAPER.h) }}
      onPointerDown={event => event.stopPropagation()}
      onBlur={event => {
        if (!event.currentTarget.contains(event.relatedTarget)) close();
      }}
    >
      <textarea
        ref={text}
        aria-label="Comment"
        data-note-box
        value={comment?.text ?? ''}
        placeholder="Write a comment…"
        onChange={event => write(event.target.value)}
        onKeyDown={onKeyDown}
      />
      {asksName && <NameField field={name} onKeyDown={onKeyDown} />}
    </div>
  );
};

const showInPanel = (el: EditorElement): void => {
  editor.set({ selectedIds: [el.id] });
  runCommand('show-comment');
};

/** What a press on the page is for with these in hand is to look at something, or to change it. */
const RESTING = new Set(['select', 'edittext']);

/** What belongs to a note or a mark that is commented on: its paper while it is written, a button that leads to it, and a sign that it has one. */
export const CommentTools = ({ el, ctx, box, isNote = false }: Beside & { ctx: RenderCtx; el: EditorElement; isNote?: boolean }) => {
  const isWriting = useCommenting(s => s.writing === el.id);
  const isOffered = useCommenting(s => s.drawn?.id === el.id && s.drawn.tool === ctx.tool);
  const hasComment = !isSilent(commentOf(el));
  // The list goes to what is selected by itself.
  const isListed = useEditor(s => hasComment && s.panel === COMMENTS_PANEL);
  if (isWriting) return <Paper el={el} ctx={ctx} box={box} />;

  const { right, top, bottom, page } = onDesk(ctx, box);
  if ((ctx.selected && RESTING.has(ctx.tool) && !isListed) || isOffered) {
    const over = top - GAP - TAG.h;
    return (
      <button
        type="button"
        className={`${classes.tag} ${glass.raised}`}
        style={{ left: within(right, page.left + TAG.w, Math.max(page.right, page.left + TAG.w)), top: over < page.top ? bottom + GAP : over }}
        onPointerDown={event => event.stopPropagation()}
        onClick={() => (hasComment ? showInPanel(el) : startWriting(el.id))}
      >
        <IconMessage size={16} aria-hidden />
        {hasComment ? 'Show comment' : 'Comment'}
      </button>
    );
  }
  if (isNote || !hasComment) return null;
  return (
    <button
      type="button"
      // Whoever works with the keyboard finds all comments in the list.
      tabIndex={-1}
      className={classes.badge}
      style={{ left: right, top, '--badge': `${badgeSize(ctx.zoom)}px` } as CSSProperties}
      data-idle={RESTING.has(ctx.tool) || undefined}
      aria-label={`Show the comment: ${commentOf(el)?.text.slice(0, 80)}`}
      title={commentOf(el)?.text}
      onPointerDown={event => event.stopPropagation()}
      onClick={() => showInPanel(el)}
    >
      <IconMessage size="62%" aria-hidden />
    </button>
  );
};
