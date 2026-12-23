////////////////////////////////////////////////////////////////////////////////??PACKAGES
import { Button, Textarea } from '@mantine/core';
import { useEffect, useRef, useState } from 'react';
////////////////////////////////////////////////////////////////////////////////?USE-CASES
import { type Draft } from '../application/comments';
import { dropDraft } from '../application/drafts';
//////////////////////////////////////////////////////////////////////////////////??STYLES
import classes from './comments.module.css';
////////////////////////////////////////////////////////////////////////////////////////??

const Stray = ({ draft, onDone }: { draft: Draft; onDone: () => void }) => {
  const [said, setSaid] = useState('');
  const copy = async (): Promise<void> => {
    try {
      await navigator.clipboard.writeText(draft.text);
      setSaid('Copied');
    } catch {
      setSaid('This browser did not allow it');
    }
  };
  return (
    <div className={classes.composer}>
      <Textarea readOnly autosize minRows={2} maxRows={10} aria-label="What you were writing" value={draft.text} />
      <div className={classes.buttons}>
        <Button size="xs" variant="default" onClick={() => void copy()}>
          Copy
        </Button>
        <Button
          size="xs"
          variant="default"
          onClick={() => {
            onDone();
            dropDraft(draft);
          }}
        >
          Throw away
        </Button>
        <span role="status" className={classes.none}>
          {said}
        </span>
      </div>
    </div>
  );
};

/** What somebody was writing when the comment that it was for went out of the document. Only they can say whether it is still of use. */
const StrayDrafts = ({ drafts, onDone }: { drafts: readonly Draft[]; onDone: () => void }) => {
  const root = useRef<HTMLElement>(null);
  const count = drafts.length;

  // It turns up at the head of the list, and somebody may be further down.
  useEffect(() => {
    if (count) root.current?.scrollIntoView({ block: 'nearest' });
  }, [count]);

  if (!count) return null;
  return (
    <section ref={root} aria-label="Not posted" className={classes.composer}>
      <h3 className={classes.page}>Not posted</h3>
      <p className={classes.none}>What you were writing here was for a comment that is no longer in the document. Copy it if you still need it.</p>
      {drafts.map(draft => (
        <Stray key={`${draft.key} ${draft.name ?? ''}`} draft={draft} onDone={onDone} />
      ))}
    </section>
  );
};

export default StrayDrafts;
