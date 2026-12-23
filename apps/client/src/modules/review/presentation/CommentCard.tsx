////////////////////////////////////////////////////////////////////////////////??PACKAGES
import { ActionIcon, Button, UnstyledButton } from '@mantine/core';
import { IconArrowBackUp, IconCheck, IconEdit, IconMessage, IconTrash } from '@eightmile/icons/dynamic';
import { memo, useState, type MouseEvent } from 'react';
////////////////////////////////////////////////////////////////////////////////??CONTEXTS
import { useDocument } from '../../document';
import { textUnder } from '../../markup';
////////////////////////////////////////////////////////////////////////////////?USE-CASES
import { goTo, judge, removeConversation, removeReply, type Draft } from '../application/comments';
import { beginDraft, isNew } from '../application/drafts';
//////////////////////////////////////////////////////////////////////////////////??DOMAIN
import { isResolved, type Conversation, type Remark } from '../domain/threads';
//////////////////////////////////////////////////////////////////////////////////??STYLES
import classes from './comments.module.css';
//////////////////////////////////////////////////////////////////////////////??COMPONENTS
import { whenSaid, whoSaid } from './words';
import Composer from './Composer';
////////////////////////////////////////////////////////////////////////////////////////??

/** What has the focus after a change, where the browser would lose it: a part of a card, by the key of its comment. */
export type Refocus = (key: string, part: string) => void;

/** So much of a comment is shown. A file may hold a book in one. */
const MOST_WORDS = { chosen: 20_000, others: 600 };
/** So many answers are shown at first, counted from the last. */
const LAST_ANSWERS = 20;

/** Always as text: whoever sent the file wrote it. */
const Said = ({ text, isWhole }: { text: string; isWhole: boolean }) => {
  const most = isWhole ? MOST_WORDS.chosen : MOST_WORDS.others;
  if (!text.trim()) return null;
  return (
    <p className={classes.words} data-short={!isWhole || undefined}>
      {text.length > most ? `${text.slice(0, most)}…` : text}
    </p>
  );
};

const STATE_WORDS = { Accepted: 'Accepted', Rejected: 'Rejected', Cancelled: 'Cancelled', Completed: 'Resolved' } as const;

const State = ({ conversation: { state, stateBy } }: { conversation: Conversation }) =>
  state === 'None' ? null : (
    <p className={classes.state}>
      <IconCheck size={14} aria-hidden />
      {STATE_WORDS[state]}
      {stateBy && ` by ${stateBy}`}
    </p>
  );

/** The words that were marked, as far as the page was read. */
const Marked = ({ conversation: { pageId, areas, kind } }: { conversation: Conversation }) => {
  const words = useDocument(s => (kind === 'Note' || kind === 'Text box' ? '' : textUnder(s.pageText[pageId], areas)));
  return words ? <p className={classes.marked}>{words}</p> : null;
};

interface ReplyProps {
  conversation: Conversation;
  reply: Remark;
  draft: Draft | undefined;
  isChosen: boolean;
  refocus: Refocus;
}

const Reply = ({ conversation, reply, draft, isChosen, refocus }: ReplyProps) => {
  const { key } = conversation;
  const who = whoSaid(reply);
  return (
    <li>
      <div className={classes.from}>
        <p>
          <strong>{who}</strong> <span className={classes.when}>{whenSaid(reply)}</span>
        </p>
        {isChosen && !draft && (
          <>
            {reply.isOwn && (
              <ActionIcon
                size={28}
                aria-label={`Edit the reply by ${who}`}
                title="Edit"
                onClick={() => {
                  refocus(key, 'text');
                  beginDraft({ key, name: reply.name, text: reply.text });
                }}
              >
                <IconEdit size={15} aria-hidden />
              </ActionIcon>
            )}
            <ActionIcon
              size={28}
              aria-label={`Remove the reply by ${who}`}
              title="Remove"
              onClick={() => {
                refocus(key, 'reply');
                removeReply(conversation, reply);
              }}
            >
              <IconTrash size={15} aria-hidden />
            </ActionIcon>
          </>
        )}
      </div>
      {draft ? <Composer conversation={conversation} draft={draft} onDone={() => refocus(key, 'reply')} /> : <Said text={reply.text} isWhole={isChosen} />}
    </li>
  );
};

const Actions = ({ conversation, refocus, next }: { conversation: Conversation; refocus: Refocus; next: string | undefined }) => {
  const { key, name, text, isOwn } = conversation;
  const resolved = isResolved(conversation);
  const write = (draft: Draft) => {
    refocus(key, 'text');
    beginDraft(draft);
  };
  return (
    <div role="group" aria-label="What to do with this comment" className={classes.actions}>
      <Button size="xs" variant="default" data-part="reply" onClick={() => write({ key, text: '' })}>
        Reply
      </Button>
      <Button
        size="xs"
        variant="default"
        data-part="resolve"
        leftSection={resolved ? <IconArrowBackUp size={15} aria-hidden /> : <IconCheck size={15} aria-hidden />}
        onClick={() => {
          refocus(key, 'resolve');
          judge(conversation, resolved ? 'None' : 'Completed');
        }}
      >
        {resolved ? 'Open again' : 'Resolve'}
      </Button>
      <span className={classes.rest} />
      {isOwn && (
        <ActionIcon size={30} aria-label="Edit the comment" title="Edit" onClick={() => write({ key, name, text })}>
          <IconEdit size={16} aria-hidden />
        </ActionIcon>
      )}
      <ActionIcon
        size={30}
        aria-label="Remove the comment and its replies"
        title="Remove"
        onClick={() => {
          refocus(next ?? '', 'go');
          removeConversation(conversation);
        }}
      >
        <IconTrash size={16} aria-hidden />
      </ActionIcon>
    </div>
  );
};

interface Props {
  conversation: Conversation;
  pageNumber: number;
  isChosen: boolean;
  /** A later redaction lies over what it is about, and takes it from the file. */
  isCovered: boolean;
  drafts: readonly Draft[];
  /** The one that takes the focus when this one is removed. */
  next: string | undefined;
  refocus: Refocus;
}

/** One comment with what was said to it. The one that was pressed shows all of it, and what can be done with it. */
const CommentCard = ({ conversation, pageNumber, isChosen, isCovered, drafts, next, refocus }: Props) => {
  const [showsAll, setShowsAll] = useState(false);
  const { key, kind, replies, name, text, isHidden } = conversation;
  const who = whoSaid(conversation);
  const draftOf = (of: string | undefined) => drafts.find(draft => draft.key === key && draft.name === of);
  const [editing, answering] = [draftOf(name), draftOf(undefined)];
  const isUnfinished = drafts.some(draft => draft.key === key && isNew(conversation, draft));
  // One with a box in it is always shown: a download posts what was typed there.
  const from = isChosen ? (showsAll ? 0 : replies.length - LAST_ANSWERS) : replies.length;
  const seen = replies.filter((reply, i) => i >= from || draftOf(reply.name));
  const hidden = replies.length - seen.length;

  /** All of the card can be pressed. Its button is there for the keyboard, and for whoever hears the page. */
  const onClick = (event: MouseEvent<HTMLElement>) => {
    if (!isChosen && !(event.target as HTMLElement).closest('button, textarea, input')) goTo(conversation);
  };

  return (
    <li className={classes.card} data-comment={key} data-chosen={isChosen || undefined} data-resolved={isResolved(conversation) || undefined} onClick={onClick}>
      <UnstyledButton
        className={classes.go}
        data-part="go"
        aria-current={isChosen || undefined}
        aria-label={`${kind} by ${who}, page ${pageNumber}, ${whenSaid(conversation)}`}
        onClick={() => goTo(conversation)}
      >
        <strong>{who}</strong>
        <span className={classes.when}>
          {kind} · {whenSaid(conversation)}
        </span>
      </UnstyledButton>
      <Marked conversation={conversation} />
      {editing ? <Composer conversation={conversation} draft={editing} onDone={() => refocus(key, 'reply')} /> : <Said text={text} isWhole={isChosen} />}
      {!text.trim() && !editing && <p className={classes.none}>No words</p>}
      {isHidden && <p className={classes.none}>Hidden on the page by whoever made the file</p>}
      {isCovered && <p className={classes.none}>A redaction lies over this, so it will not be in the download.</p>}
      <State conversation={conversation} />
      {isUnfinished && !isChosen && (
        <p className={classes.state}>
          <IconEdit size={14} aria-hidden />
          You have not finished writing here
        </p>
      )}
      {replies.length > 0 && !isChosen && (
        <p className={classes.count}>
          <IconMessage size={14} aria-hidden />
          {replies.length === 1 ? '1 reply' : `${replies.length} replies`}
        </p>
      )}
      {isChosen && hidden > 0 && (
        <Button size="compact-xs" variant="default" onClick={() => setShowsAll(true)}>
          Show {hidden} earlier {hidden === 1 ? 'reply' : 'replies'}
        </Button>
      )}
      {seen.length > 0 && (
        <ul className={classes.replies} aria-label="Replies">
          {seen.map(reply => (
            <Reply key={reply.name} conversation={conversation} reply={reply} draft={draftOf(reply.name)} isChosen={isChosen} refocus={refocus} />
          ))}
        </ul>
      )}
      {answering && <Composer conversation={conversation} draft={answering} onDone={() => refocus(key, 'reply')} />}
      {isChosen && !answering && !editing && <Actions conversation={conversation} refocus={refocus} next={next} />}
    </li>
  );
};

export default memo(CommentCard);
