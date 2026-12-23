////////////////////////////////////////////////////////////////////////////////??PACKAGES
import { Button, Progress } from '@mantine/core';
import { useId } from 'react';
////////////////////////////////////////////////////////////////////////////////?USE-CASES
import { useRecognition } from '../application/recognise';
//////////////////////////////////////////////////////////////////////////////////??STYLES
import glass from '../../../theme/glass.module.css';
import classes from './ReadingCard.module.css';
////////////////////////////////////////////////////////////////////////////////////////??

/** How far the reading is, with a way to end it. The document can be worked on meanwhile. */
export default function ReadingCard() {
  const underway = useRecognition(s => s.underway);
  const id = useId();
  if (!underway) return null;
  const { page, nth, total, done, stop } = underway;
  return (
    <section aria-labelledby={id} className={`${classes.card} ${glass.raised}`}>
      <strong id={id}>Recognising text</strong>
      <p role="status" className={classes.words}>
        {page ? `Page ${page}${total > 1 ? `, ${nth} of ${total}` : ''}` : 'Getting ready…'}
      </p>
      <Progress.Root size="sm" mb={12} mr={6}>
        <Progress.Section value={done * 100} aria-labelledby={id} />
      </Progress.Root>
      <Button size="xs" variant="default" onClick={stop}>
        Cancel
      </Button>
    </section>
  );
}
