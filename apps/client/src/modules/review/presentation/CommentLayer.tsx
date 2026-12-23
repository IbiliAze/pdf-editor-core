////////////////////////////////////////////////////////////////////////////////??PACKAGES
import { IconEdit, IconMessage } from '@eightmile/icons/static';
import { useEffect, useMemo } from 'react';
////////////////////////////////////////////////////////////////////////////////??CONTEXTS
import { filePageOf, useDocument } from '../../document';
import { badgeSize, COMMENTS_PANEL, NOTE_COLOR, NOTE_SIZE, useCommentName } from '../../markup';
import { useEditor, type PageLayerProps } from '../../workspace';
////////////////////////////////////////////////////////////////////////////////?USE-CASES
import { readPageComments, showInList, useReview } from '../application/comments';
//////////////////////////////////////////////////////////////////////////////////??DOMAIN
import { fileConversations, isResolved, type Conversation } from '../domain/threads';
//////////////////////////////////////////////////////////////////////////////////??STYLES
import classes from './CommentLayer.module.css';
//////////////////////////////////////////////////////////////////////////////??COMPONENTS
import { whoSaid } from './words';
////////////////////////////////////////////////////////////////////////////////////////??

/** A page with more than these has them in the list. */
const MOST = 300;
/** What a press on the page is for with these in hand is to look at something, or to change it. */
const RESTING = new Set(['select', 'edittext']);

const lookOf = ({ kind, needsIcon, text, replies }: Conversation): 'note' | 'over' | 'badge' | null => {
  if (needsIcon) return 'note';
  if (kind === 'Note') return 'over';
  // A text box says what it says on the page, and a mark that nobody said anything about is a mark.
  return replies.length || (text.trim() && kind !== 'Text box') ? 'badge' : null;
};

/** The sign on the page for a comment that came with it. Whoever works with the keyboard finds all of them in the list. */
const Mark = ({ conversation, zoom, isIdle }: { conversation: Conversation; zoom: number; isIdle: boolean }) => {
  const look = lookOf(conversation);
  if (!look || conversation.isHidden) return null;
  const { box, text, key, color } = conversation;
  const place = {
    note: { left: box.x * zoom, top: box.y * zoom, width: NOTE_SIZE * zoom, height: NOTE_SIZE * zoom, background: color ?? NOTE_COLOR },
    over: { left: box.x * zoom, top: box.y * zoom, width: box.w * zoom, height: box.h * zoom },
    badge: { left: (box.x + box.w) * zoom, top: box.y * zoom, '--badge': `${badgeSize(zoom)}px` },
  }[look];
  return (
    <button
      type="button"
      tabIndex={-1}
      className={classes.mark}
      data-as={look}
      data-idle={isIdle || undefined}
      data-resolved={isResolved(conversation) || undefined}
      style={place}
      title={text.slice(0, 300)}
      aria-label={`Show the comment by ${whoSaid(conversation)}: ${text.slice(0, 80)}`}
      onPointerDown={event => event.stopPropagation()}
      onClick={() => showInList(key)}
    >
      {look === 'note' && <IconEdit size="68%" aria-hidden />}
      {look === 'badge' && <IconMessage size="62%" aria-hidden />}
    </button>
  );
};

/** The comments that came with a page, where they are on it. */
export default function CommentLayer({ page }: PageLayerProps) {
  const zoom = useEditor(s => s.zoom);
  const isIdle = useEditor(s => RESTING.has(s.tool));
  const showsList = useEditor(s => s.panel === COMMENTS_PANEL);
  const parts = useDocument(s => s.parts);
  const read = useReview(s => s.read[filePageOf(page)]);
  const chosen = useReview(s => s.chosen);
  const name = useCommentName();

  useEffect(() => {
    if (!read) void readPageComments(page);
  }, [page, read]);

  const conversations = useMemo(() => (read ? fileConversations(page, read, parts, name) : []), [page, read, parts, name]);
  const one = showsList ? conversations.find(({ key }) => key === chosen) : undefined;
  return (
    <>
      {conversations.slice(0, MOST).map(conversation => (
        <Mark key={conversation.key} conversation={conversation} zoom={zoom} isIdle={isIdle} />
      ))}
      {one?.areas.map(({ x, y, w, h }, i) => (
        <div key={i} className={classes.chosen} style={{ left: x * zoom, top: y * zoom, width: w * zoom, height: h * zoom }} />
      ))}
    </>
  );
}
