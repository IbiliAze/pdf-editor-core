////////////////////////////////////////////////////////////////////////////////??PACKAGES
import { Button, NativeSelect, Text, TextInput } from '@mantine/core';
import { useEffect, useState } from 'react';
////////////////////////////////////////////////////////////////////////////////??CONTEXTS
import { openDocument, parsePageRange, useDocument } from '../../document';
////////////////////////////////////////////////////////////////////////////////?USE-CASES
import { withoutText } from '../application/pages';
import { recognise, useRecognition } from '../application/recognise';
//////////////////////////////////////////////////////////////////////////////////??DOMAIN
import { LANGUAGES, megabytesFor, type Language } from '../domain/languages';
import { sourcePageOf } from '../domain/recognised';
import { counted } from '../domain/words';
//////////////////////////////////////////////////////////////////////////////??COMPONENTS
import Modal from '../../../components/Modal';
////////////////////////////////////////////////////////////////////////////////////////??

type Which = 'empty' | 'this' | 'some';

const OpenRecogniseDialog = ({ pageId, onClose }: { pageId: string; onClose: () => void }) => {
  const pages = useDocument(s => s.pages);
  const pageText = useDocument(s => s.pageText);
  const parts = useDocument(s => s.parts);
  const language = useRecognition(s => s.language);
  const [chosen, setChosen] = useState<Which | null>(null);
  const [range, setRange] = useState('all');

  // Which pages have no text is known once all of them were looked at.
  useEffect(() => void openDocument.get().ensureAllPageText(), []);
  const isKnown = pages.every(({ id }) => pageText[id]);
  const empty = withoutText(pages, pageText, parts);

  const number = pages.findIndex(({ id }) => id === pageId) + 1;
  const which = chosen ?? (isKnown && !empty.length ? 'this' : 'empty');
  const asked = {
    empty,
    this: pages.filter(({ id }) => id === pageId),
    some: parsePageRange(range, pages.length).map(index => pages[index]),
  }[which].filter(sourcePageOf);
  const hasOwnText = which !== 'empty' && asked.some(({ id }) => pageText[id]?.lines.some(line => !line.recognised));

  const says = (): string => {
    if (which === 'empty' && !isKnown) return 'Looking for pages without text…';
    if (which === 'empty' && !asked.length) return 'Every page has text of its own, or was read before. Choose the pages by number.';
    if (which === 'this' && !asked.length) return 'This page was added empty, so there is nothing on it to read.';
    // The field for the numbers says it.
    if (!asked.length) return '';
    const added = hasOwnText ? ' Where a page has text of its own, only words that are not in it are added.' : '';
    return `${counted(asked.length, 'page')}, a few seconds for each.${added}`;
  };

  return (
    <Modal
      title="Recognise text"
      onClose={onClose}
      footer={
        <>
          <Button variant="default" onClick={onClose}>
            Cancel
          </Button>
          <Button
            disabled={!asked.length || (which === 'empty' && !isKnown)}
            onClick={() => {
              onClose();
              void recognise(
                asked.map(({ id }) => id),
                language,
              );
            }}
          >
            Recognise
          </Button>
        </>
      }
    >
      <Text size="sm">
        Reads the words in a scan or a photo, so that you can find, select, copy and redact them. It happens in this browser: no page is sent anywhere.
      </Text>
      <NativeSelect
        label="Pages"
        data-autofocus
        data={[
          { value: 'empty', label: isKnown ? `Pages without text (${empty.length})` : 'Pages without text' },
          { value: 'this', label: `This page (${number})` },
          { value: 'some', label: 'Pages by number' },
        ]}
        value={which}
        onChange={event => setChosen(event.currentTarget.value as Which)}
      />
      {which === 'some' && (
        <TextInput
          label="Page numbers"
          description="Write all, or for example 1-3, 7."
          error={!asked.length && 'There is no page to read in that range. Check the numbers.'}
          value={range}
          onChange={event => setRange(event.currentTarget.value)}
        />
      )}
      <NativeSelect
        label="Language of the words"
        description={`The first time, about ${megabytesFor(language)} MB is loaded from this site.`}
        data={LANGUAGES.map(({ id, label }) => ({ value: id, label }))}
        value={language}
        onChange={event => useRecognition.setState({ language: event.currentTarget.value as Language })}
      />
      <Text size="sm" c="dimmed" role="status">
        {says()}
      </Text>
      <Text size="sm" c="dimmed">
        It will miss some words and misread others, most of all in handwriting and poor copies. Find and Redact do not find those.
      </Text>
    </Modal>
  );
};

const RecogniseDialog = () => {
  const asking = useRecognition(s => s.asking);
  return asking && <OpenRecogniseDialog pageId={asking.pageId} onClose={() => useRecognition.setState({ asking: null })} />;
};

export default RecogniseDialog;
