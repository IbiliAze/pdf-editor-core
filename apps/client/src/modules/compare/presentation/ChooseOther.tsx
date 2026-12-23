////////////////////////////////////////////////////////////////////////////////??PACKAGES
import { Alert, Button } from '@mantine/core';
import { IconFolder } from '@eightmile/icons/dynamic';
import { useRef, useState } from 'react';
////////////////////////////////////////////////////////////////////////////////??CONTEXTS
import { useDocument } from '../../document';
////////////////////////////////////////////////////////////////////////////////?USE-CASES
import { compareWith } from '../application/compare';
import { useComparison } from '../application/comparison';
//////////////////////////////////////////////////////////////////////////////////??STYLES
import classes from './ChooseOther.module.css';
////////////////////////////////////////////////////////////////////////////////////////??

/** Asks for the other PDF, and says what becomes of it. */
export default function ChooseOther() {
  const name = useDocument(s => s.fileName || 'The open document');
  const fault = useComparison(s => s.fault);
  const input = useRef<HTMLInputElement>(null);
  const [isOpening, setOpening] = useState(false);
  const [isOver, setOver] = useState(false);
  const take = async (file: File | null | undefined): Promise<void> => {
    if (!file) return;
    setOpening(true);
    await compareWith(file);
    setOpening(false);
  };

  return (
    <div
      className={classes.desk}
      onDragOver={() => setOver(true)}
      onDragLeave={() => setOver(false)}
      onDrop={event => {
        event.preventDefault();
        setOver(false);
        void take(event.dataTransfer.files[0]);
      }}
    >
      <div className={classes.drop} data-over={isOver || undefined}>
        <h2 className={classes.title}>Choose the PDF to compare with</h2>
        <p className={classes.lead}>
          <strong>{name}</strong> is compared as it is now, with all that you changed. Drop the other PDF here, or choose it.
        </p>
        {fault && (
          <Alert color="negative" role="alert">
            {fault}
          </Alert>
        )}
        <Button size="md" data-autofocus leftSection={<IconFolder size={20} aria-hidden />} loading={isOpening} onClick={() => input.current?.click()}>
          Choose a PDF
        </Button>
        <input
          ref={input}
          hidden
          type="file"
          accept="application/pdf,.pdf"
          aria-label="The PDF to compare with"
          onChange={event => {
            const { currentTarget } = event;
            void take(currentTarget.files?.[0]);
            // The same file can be chosen again.
            currentTarget.value = '';
          }}
        />
        <p className={classes.quiet}>
          The other PDF is only read here in your browser. It is never sent anywhere, it is not kept, and nothing of it is added to your document.
        </p>
      </div>
    </div>
  );
}
