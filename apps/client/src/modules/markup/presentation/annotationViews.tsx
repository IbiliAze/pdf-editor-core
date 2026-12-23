////////////////////////////////////////////////////////////////////////////////??PACKAGES
import { IconEdit } from '@eightmile/icons/static';
import { useEffect } from 'react';
////////////////////////////////////////////////////////////////////////////////??CONTEXTS
import { useDocument } from '../../document';
import { editor, type RenderCtx } from '../../workspace';
////////////////////////////////////////////////////////////////////////////////?USE-CASES
import { startWriting, useCommenting } from '../application/commenting';
//////////////////////////////////////////////////////////////////////////////////??DOMAIN
import { NOTE_SIZE, type LinkElement, type NoteElement } from '../domain/elements';
//////////////////////////////////////////////////////////////////////////////////??STYLES
import classes from './markup.module.css';
//////////////////////////////////////////////////////////////////////////////??COMPONENTS
import { CommentTools } from './CommentPaper';
////////////////////////////////////////////////////////////////////////////////////////??

export function NoteView({ el, ctx }: { el: NoteElement; ctx: RenderCtx }) {
  const isEmpty = !el.text;

  // One that says nothing yet is there to be written.
  useEffect(() => {
    if (isEmpty && useCommenting.getState().writing === null) startWriting(el.id);
    // Only as it is put down, and not when its words are taken out again.
  }, []);

  return (
    <>
      <div
        className={classes.note}
        data-selected={ctx.selected || undefined}
        style={{
          left: el.x * ctx.zoom,
          top: el.y * ctx.zoom,
          width: NOTE_SIZE * ctx.zoom,
          height: NOTE_SIZE * ctx.zoom,
          background: el.color,
        }}
        title={el.text || 'Empty note'}
        onPointerDown={e => {
          if (ctx.tool !== 'edittext') return ctx.on.pointerDown(e, el);
          // With the tool that the editor starts with, a note is looked at, and the text under it is not meant.
          e.stopPropagation();
          editor.set({ selectedIds: [el.id] });
        }}
        onDoubleClick={e => {
          e.stopPropagation();
          startWriting(el.id);
        }}
      >
        <IconEdit size="68%" className={classes.noteMark} aria-hidden />
      </div>
      <CommentTools el={el} ctx={ctx} box={{ x: el.x, y: el.y, w: NOTE_SIZE, h: NOTE_SIZE }} isNote />
    </>
  );
}

export function LinkView({ el, ctx }: { el: LinkElement; ctx: RenderCtx }) {
  const target = el.target;
  const pageNumber = useDocument(s => (target.kind === 'page' ? s.pages.findIndex(p => p.id === target.pageId) + 1 : 0));
  const isLost = target.kind === 'page' && !pageNumber;
  const label = target.kind === 'url' ? target.url : `page ${pageNumber}`;
  return (
    <div
      className={classes.link}
      data-selected={ctx.selected || undefined}
      style={{
        left: el.x * ctx.zoom,
        top: el.y * ctx.zoom,
        width: el.w * ctx.zoom,
        height: el.h * ctx.zoom,
      }}
      title={isLost ? 'The page this led to was deleted. Double-click to choose another.' : `Links to ${label}`}
      onPointerDown={e => ctx.on.pointerDown(e, el)}
      onDoubleClick={e => ctx.on.doubleClick(e, el)}
    />
  );
}
