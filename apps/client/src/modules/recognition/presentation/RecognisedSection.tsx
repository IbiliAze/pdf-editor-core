////////////////////////////////////////////////////////////////////////////////??PACKAGES
import { Button, Text } from '@mantine/core';
////////////////////////////////////////////////////////////////////////////////??CONTEXTS
import { useDocument } from '../../document';
import { editor, Section } from '../../workspace';
////////////////////////////////////////////////////////////////////////////////?USE-CASES
import { askToRecognise } from '../application/pages';
import { forgetRecognised, useRecognition } from '../application/recognise';
//////////////////////////////////////////////////////////////////////////////////??DOMAIN
import { recognisedOn } from '../domain/recognised';
import { aboutPage, isPoor } from '../domain/words';
//////////////////////////////////////////////////////////////////////////////////??STYLES
import classes from './RecognisedSection.module.css';
////////////////////////////////////////////////////////////////////////////////////////??

/** What was recognised, page by page, with how sure that is. */
export default function RecognisedSection() {
  const pages = useDocument(s => s.pages);
  const parts = useDocument(s => s.parts);
  const isBusy = useRecognition(s => s.underway !== null);
  const read = pages.flatMap((page, index) => {
    const found = recognisedOn(page, parts);
    return found ? [{ page, number: index + 1, found }] : [];
  });

  return (
    <div className={classes.apart}>
      <Section title="Recognised text">
        {read.length === 0 ? (
          <Text size="xs" c="var(--pdf-text-2)">
            A scan is a picture of its words. The editor can read them, so that you can find, select and redact them.
          </Text>
        ) : (
          <>
            <Text size="xs" c="var(--pdf-text-2)">
              What was missed or misread is not found by Find or Redact. Look through these pages yourself.
            </Text>
            <ul className={classes.pages} aria-label="Pages that were read">
              {read.map(({ page, number, found }) => (
                <li key={page.id} className={classes.page}>
                  <Button size="compact-xs" variant="subtle" color="gray" aria-label={`Show page ${number}`} onClick={() => editor.get().showPage(page.id)}>
                    Page {number}
                  </Button>
                  <span>
                    {aboutPage(found)}
                    {isPoor(found) && ' Most of it may be wrong. Try another language.'}
                  </span>
                </li>
              ))}
            </ul>
          </>
        )}
        <div className={classes.actions}>
          <Button size="xs" variant="default" disabled={isBusy} onClick={askToRecognise}>
            {read.length ? 'Recognise more' : 'Recognise text'}
          </Button>
          {read.length > 0 && (
            <Button size="xs" variant="default" disabled={isBusy} onClick={() => forgetRecognised(read.map(({ page }) => page))}>
              Remove recognised text
            </Button>
          )}
        </div>
      </Section>
    </div>
  );
}
