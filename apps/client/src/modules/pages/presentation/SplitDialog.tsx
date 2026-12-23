////////////////////////////////////////////////////////////////////////////////??PACKAGES
import { Button, Checkbox, Text, TextInput } from '@mantine/core';
import { useState } from 'react';
////////////////////////////////////////////////////////////////////////////////??CONTEXTS
import { parsePageRange, useDocument } from '../../document';
////////////////////////////////////////////////////////////////////////////////?USE-CASES
import { splitByRanges, useSplitting } from '../application/pageActions';
//////////////////////////////////////////////////////////////////////////////////??DOMAIN
import { splitRanges } from '../domain/split';
//////////////////////////////////////////////////////////////////////////////??COMPONENTS
import Modal from '../../../components/Modal';
////////////////////////////////////////////////////////////////////////////////////////??

const counted = (n: number, what: string): string => `${n} ${what}${n === 1 ? '' : 's'}`;

const OpenSplitDialog = ({ onClose }: { onClose: () => void }) => {
  const total = useDocument(s => s.pages.length);
  const [ranges, setRanges] = useState(`1-${total}`);
  const [separate, setSeparate] = useState(true);

  const files = splitRanges(ranges, separate).filter(range => parsePageRange(range, total).length);
  const matched = files.reduce((sum, range) => sum + parsePageRange(range, total).length, 0);

  return (
    <Modal
      title="Split into separate files"
      onClose={onClose}
      footer={
        <>
          <Button variant="default" onClick={onClose}>
            Cancel
          </Button>
          <Button
            disabled={!matched}
            onClick={() => {
              void splitByRanges(ranges, separate);
              onClose();
            }}
          >
            {files.length > 1 ? `Download ${files.length} files` : 'Download'}
          </Button>
        </>
      }
    >
      <TextInput
        label="Page ranges"
        data-autofocus
        description="Page numbers as they appear now, for example 1-3, 7, 10-."
        error={!matched && 'That range does not match any pages. Check the numbers.'}
        value={ranges}
        onChange={event => setRanges(event.currentTarget.value)}
      />
      <Checkbox label="One file per range" checked={separate} onChange={event => setSeparate(event.currentTarget.checked)} />
      {matched > 0 && (
        <Text size="sm" c="dimmed">
          {separate ? `${counted(files.length, 'file')}, ${counted(matched, 'page')} in total.` : `One file with ${counted(matched, 'page')}.`}
        </Text>
      )}
    </Modal>
  );
};

const SplitDialog = () => (useSplitting(s => s.open) ? <OpenSplitDialog onClose={() => useSplitting.setState({ open: false })} /> : null);

export default SplitDialog;
