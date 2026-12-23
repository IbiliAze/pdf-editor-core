////////////////////////////////////////////////////////////////////////////////??PACKAGES
import { useEffect, useRef } from 'react';
////////////////////////////////////////////////////////////////////////////////??CONTEXTS
import { cssFontFor, measureText, type Line, type TextBlock } from '../../document';
import { commitSession, goesToStyling, typingField } from '../../workspace';
////////////////////////////////////////////////////////////////////////////////?USE-CASES
import { cancelSession, updateSessionText } from '../application/sessions';
//////////////////////////////////////////////////////////////////////////////////??DOMAIN
import type { BlockSession, LineSession } from '../domain/edits';
//////////////////////////////////////////////////////////////////////////////////??STYLES
import classes from './text.module.css';
//////////////////////////////////////////////////////////////////////////////??COMPONENTS
import { frameBoxStyle } from './frame';
import { rowsOf } from './rows';
////////////////////////////////////////////////////////////////////////////////////////??

/** Inline input over a native run. Enter or blur commits, Escape cancels. */
export function LineEditor({ session, line, zoom }: { session: LineSession; line: Line; zoom: number }) {
  const ref = useRef<HTMLInputElement>(null);

  // Clicking into the middle of a run should leave the caret there, so a
  // single word can be changed without retyping the line.
  const caret = session.caret;
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    el.focus();
    if (caret == null) el.select();
    else el.setSelectionRange(caret, caret);
    // Only when it opens: after that the caret is the person's.
  }, []);

  const css = cssFontFor(session.font);
  const fontSize = session.size * zoom;
  const textW = measureText(session.text, fontSize, session.font);
  const boxW = Math.max(line.width + 6, (textW + 20) / zoom);
  const boxH = Math.max(line.height, session.size * 1.2) + 6;

  return (
    <input
      ref={ref}
      {...typingField}
      aria-label="Text of this line"
      className={classes.lineEditor}
      value={session.text}
      spellCheck={false}
      enterKeyHint="done"
      onChange={e => updateSessionText(e.target.value)}
      onBlur={event => {
        if (!goesToStyling(event)) commitSession();
      }}
      onPointerDown={e => e.stopPropagation()}
      onKeyDown={e => {
        if (e.key === 'Enter') {
          e.preventDefault();
          commitSession();
        } else if (e.key === 'Escape') {
          e.preventDefault();
          cancelSession();
        }
      }}
      style={{
        ...frameBoxStyle(line, line.x - 3, line.top - 3, zoom, boxW, boxH),
        padding: `0 ${3 * zoom}px`,
        fontSize,
        lineHeight: `${boxH * zoom}px`,
        ...css,
        color: session.color,
        background: session.bg,
      }}
    />
  );
}

/** Textarea over a paragraph. Cmd/Ctrl+Enter or blur commits. */
export function BlockEditor({ session, block, firstLine, zoom }: { session: BlockSession; block: TextBlock; firstLine: Line | undefined; zoom: number }) {
  const ref = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    // A paragraph is long enough that selecting it all would make one keypress
    // destroy the text, so the caret goes to the start instead.
    const el = ref.current;
    if (!el) return;
    el.focus();
    el.setSelectionRange(0, 0);
  }, []);

  const css = cssFontFor(session.font);
  const fontSize = session.size * zoom;
  const above = firstLine ? firstLine.baseline - firstLine.top : session.size * 0.8;
  const rows = Math.max(block.lineIds.length, rowsOf(session.text, block.width, session.size, session.font));
  const height = Math.max(block.height, rows * session.lineHeight) + session.lineHeight;

  return (
    <textarea
      ref={ref}
      {...typingField}
      aria-label="Text of this paragraph"
      className={classes.blockEditor}
      value={session.text}
      spellCheck={false}
      onChange={e => updateSessionText(e.target.value)}
      onBlur={event => {
        if (!goesToStyling(event)) commitSession();
      }}
      onPointerDown={e => e.stopPropagation()}
      onKeyDown={e => {
        if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) {
          e.preventDefault();
          commitSession();
        } else if (e.key === 'Escape') {
          e.preventDefault();
          cancelSession();
        }
      }}
      style={{
        ...frameBoxStyle(block, block.x - 3, block.top - 3 - (above - session.size * 0.8), zoom, block.width + 6, height),
        padding: `${3 * zoom}px`,
        fontSize,
        lineHeight: `${session.lineHeight * zoom}px`,
        textAlign: block.align,
        ...css,
        color: session.color,
        background: session.bg,
      }}
    />
  );
}
