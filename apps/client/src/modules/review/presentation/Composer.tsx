////////////////////////////////////////////////////////////////////////////////??PACKAGES
import { Button, Textarea } from '@mantine/core';
import { useEffect, useRef, type KeyboardEvent } from 'react';
////////////////////////////////////////////////////////////////////////////////??CONTEXTS
import { NameField, useCommentName } from '../../markup';
////////////////////////////////////////////////////////////////////////////////?USE-CASES
import { type Draft } from '../application/comments';
import { dropDraft, isNew, keepDraft, signDraft, typeDraft } from '../application/drafts';
//////////////////////////////////////////////////////////////////////////////////??DOMAIN
import type { Conversation } from '../domain/threads';
//////////////////////////////////////////////////////////////////////////////////??STYLES
import classes from './comments.module.css';
////////////////////////////////////////////////////////////////////////////////////////??

/** Where an answer is written in the list, or a comment changed. What was typed stays while somebody looks at something else. */
const Composer = ({ conversation, draft, onDone }: { conversation: Conversation; draft: Draft; onDone: () => void }) => {
  const root = useRef<HTMLDivElement>(null);
  const asksName = useCommentName() === null;
  const isAnswer = draft.name === undefined;

  // The focus brings the words into view, and the buttons under them would be left outside.
  useEffect(() => {
    root.current?.scrollIntoView({ block: 'nearest' });
  }, []);

  const save = () => {
    if (!draft.text.trim()) return;
    onDone();
    keepDraft(conversation, draft);
  };
  const leave = () => {
    onDone();
    dropDraft(draft);
  };
  const onKeyDown = (event: KeyboardEvent) => {
    if (event.nativeEvent.isComposing) return;
    if (event.key === 'Enter' && (event.metaKey || event.ctrlKey)) {
      event.preventDefault();
      save();
    }
    if (event.key !== 'Escape') return;
    // It would close the sheet on a phone as well, and what was typed is not thrown away by one key.
    event.stopPropagation();
    if (!isNew(conversation, draft)) leave();
  };

  return (
    <div ref={root} className={classes.composer}>
      <Textarea
        autosize
        minRows={2}
        maxRows={10}
        data-part="text"
        aria-label={isAnswer ? 'Reply' : 'Change the comment'}
        placeholder={isAnswer ? 'Write a reply…' : undefined}
        value={draft.text}
        onChange={event => typeDraft(draft, event.currentTarget.value)}
        onKeyDown={onKeyDown}
      />
      {asksName && <NameField defaultValue={draft.author} onChange={author => signDraft(draft, author)} onKeyDown={onKeyDown} />}
      <div className={classes.buttons}>
        <Button size="xs" disabled={!draft.text.trim()} onClick={save}>
          {isAnswer ? 'Reply' : 'Save'}
        </Button>
        <Button size="xs" variant="default" onClick={leave}>
          Cancel
        </Button>
      </div>
    </div>
  );
};

export default Composer;
