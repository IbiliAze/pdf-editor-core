////////////////////////////////////////////////////////////////////////////////??PACKAGES
import { Alert, Text, TextInput } from '@mantine/core';
////////////////////////////////////////////////////////////////////////////////??CONTEXTS
import { useDocument, type BatesNumbers } from '../../document';
//////////////////////////////////////////////////////////////////////////////////??DOMAIN
import { batesRun, DIGITS, HIGHEST_FIRST, sharesPlaceWith, type BatesRun } from '../domain/bates';
//////////////////////////////////////////////////////////////////////////////??COMPONENTS
import NumberField, { tenths } from '../../../components/NumberField';
import { ColourField, PagesField, Row, WhereField, type Editing } from './Decoration';
////////////////////////////////////////////////////////////////////////////////////////??

const saidOf = (run: BatesRun | null): string => {
  if (!run) return 'No page gets a number. Look at the pages above.';
  if (run.pages === 1) return `One page: ${run.first}.`;
  return `${run.pages} pages: ${run.first} to ${run.last}.${run.outgrown ? ' The last ones have more digits than you chose.' : ''}`;
};

const listed = new Intl.ListFormat('en-GB', { type: 'conjunction' });

/** A number that runs through a bundle, and what will be written with it as it is set now. */
const BatesFields = ({ value, change }: Editing<BatesNumbers>) => {
  const decorations = useDocument(s => s.decorations);
  const total = useDocument(s => s.pages.length);
  const others = sharesPlaceWith(decorations, total);

  return (
    <>
      <Text size="xs" c="var(--pdf-text-2)">
        One number that runs through a bundle of documents. A page keeps its number when you split the document.
      </Text>
      <Row>
        <TextInput size="xs" label="Before it" value={value.prefix} onChange={event => change({ prefix: event.currentTarget.value })} />
        <TextInput size="xs" label="After it" value={value.suffix} onChange={event => change({ suffix: event.currentTarget.value })} />
      </Row>
      <Row>
        <NumberField label="First number" min={0} max={HIGHEST_FIRST} value={value.first} onNumber={first => change({ first })} />
        <NumberField label="Digits" {...DIGITS} value={value.digits} onNumber={digits => change({ digits })} />
      </Row>
      <WhereField value={value.position} onWhere={position => change({ position })} />
      <Row>
        <NumberField label="Size" {...tenths} min={5} max={48} value={value.size} onNumber={size => change({ size })} />
        <ColourField value={value.color} onColour={color => change({ color })} />
      </Row>
      <PagesField value={value.pages} onPages={pages => change({ pages })} />
      <Text size="xs" role="status">
        {saidOf(batesRun(value, total))}
      </Text>
      {others.length > 0 && (
        <Alert color="warning">
          <Text size="xs">{`In the same place: ${listed.format(others)}. Choose another for one of them.`}</Text>
        </Alert>
      )}
    </>
  );
};

export default BatesFields;
