////////////////////////////////////////////////////////////////////////////////??PACKAGES
import { Checkbox, Text, TextInput } from '@mantine/core';
import { useRef } from 'react';
////////////////////////////////////////////////////////////////////////////////??CONTEXTS
import { Section } from '../../workspace';
////////////////////////////////////////////////////////////////////////////////?USE-CASES
import { removeDetails, typeDetail, useDetails, type DetailsInView } from '../application/details';
//////////////////////////////////////////////////////////////////////////////////??DOMAIN
import { dateInWords } from '../domain/dates';
import { aboutHidden, type Field } from '../domain/details';
//////////////////////////////////////////////////////////////////////////////////??STYLES
import classes from './DetailsSection.module.css';
////////////////////////////////////////////////////////////////////////////////////////??

const FIELDS: { field: Field; label: string; description?: string }[] = [
  { field: 'title', label: 'Title' },
  { field: 'author', label: 'Author' },
  { field: 'subject', label: 'Subject' },
  { field: 'keywords', label: 'Keywords', description: 'With commas between them.' },
];

const rowsOf = ({ madeWith, madeAt, changedAt, others }: DetailsInView['details']): [string, string][] => [
  ...(madeWith.length ? [['Made with', madeWith.join(', ')] as [string, string]] : []),
  ...(madeAt ? [['Made', dateInWords(madeAt)] as [string, string]] : []),
  ...(changedAt ? [['Changed', dateInWords(changedAt)] as [string, string]] : []),
  ...others,
];

/** What the document says of itself, what is hidden in it, and whether any of that is in the download. */
const DetailsSection = () => {
  const { details, hidden, written, isClean, isOriginal } = useDetails();
  const typing = useRef<Field | null>(null);
  const rows = rowsOf(details);
  const lines = hidden && aboutHidden(hidden);

  return (
    <div className={classes.apart}>
      <Section title="Details">
        {FIELDS.map(({ field, label, description }) => (
          <TextInput
            key={field}
            size="xs"
            label={label}
            description={description}
            disabled={isClean}
            value={isClean ? '' : written[field]}
            onChange={event => {
              typeDetail(field, event.currentTarget.value, typing.current !== field);
              typing.current = field;
            }}
            onBlur={() => {
              typing.current = null;
            }}
          />
        ))}
        {rows.length > 0 && (
          <dl className={classes.rows}>
            {rows.map(([name, value]) => (
              <div key={name}>
                <dt>{name}</dt>
                <dd>{value}</dd>
              </div>
            ))}
          </dl>
        )}
        <Text size="xs" c="var(--pdf-text-2)">
          {!lines && 'Looking for what else is in the file…'}
          {lines?.length === 0 && 'Nothing else was found in the file.'}
          {lines && lines.length > 0 && 'Also in the file, and not seen on its pages:'}
        </Text>
        {lines && lines.length > 0 && (
          <ul className={classes.hidden} aria-label="Hidden in the file">
            {lines.map(line => (
              <li key={line}>{line}</li>
            ))}
          </ul>
        )}
        <Checkbox
          label="Remove all details when downloading"
          description={`All of this${hidden?.layers.length ? ', except the layers,' : ''} is left out of the PDF you download. Attached files go too. It then says only that Eight Mile PDF wrote it.`}
          checked={isClean}
          onChange={event => removeDetails(event.currentTarget.checked)}
        />
        {!isOriginal && !isClean && (
          <Text size="xs" c="var(--pdf-text-2)">
            Your download is written as a new file. It says what you type here, and not what the original said of itself.
          </Text>
        )}
      </Section>
    </div>
  );
};

export default DetailsSection;
