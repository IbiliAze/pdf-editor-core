////////////////////////////////////////////////////////////////////////////////??PACKAGES
import { Button, Progress } from '@mantine/core';
import { useId, useState } from 'react';
////////////////////////////////////////////////////////////////////////////////??CONTEXTS
import { useEditor } from '../../workspace';
////////////////////////////////////////////////////////////////////////////////?USE-CASES
import { useDownloads, type Underway } from '../application/download';
//////////////////////////////////////////////////////////////////////////////////??STYLES
import glass from '../../../theme/glass.module.css';
import classes from './DownloadDoneCard.module.css';
////////////////////////////////////////////////////////////////////////////////////////??

const Card = ({ underway: { message, done, stop } }: { underway: Underway }) => {
  const isBeside = useEditor(s => s.panel !== null);
  const [isStopping, setStopping] = useState(false);
  const id = useId();
  return (
    <section aria-labelledby={id} className={`${classes.card} ${glass.raised}`} data-beside={isBeside || undefined} data-always>
      <strong id={id}>Preparing your download</strong>
      <p role="status" className={classes.words}>
        {isStopping ? 'Stopping…' : message}
      </p>
      <Progress.Root size="sm" mb={12} mr={6}>
        <Progress.Section value={done * 100} aria-labelledby={id} />
      </Progress.Root>
      <Button
        size="xs"
        variant="default"
        disabled={isStopping}
        onClick={() => {
          setStopping(true);
          stop();
        }}
      >
        Cancel
      </Button>
    </section>
  );
};

/** How far a download is that takes long, with a way to end it. The document can be worked on meanwhile. */
export default function DownloadProgress() {
  const underway = useDownloads(s => s.underway);
  return underway && <Card underway={underway} />;
}
