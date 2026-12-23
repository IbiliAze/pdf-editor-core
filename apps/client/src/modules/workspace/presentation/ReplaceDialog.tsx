////////////////////////////////////////////////////////////////////////////////??PACKAGES
import { Button, Text } from '@mantine/core';
////////////////////////////////////////////////////////////////////////////////??CONTEXTS
import { useDocument } from '../../document';
////////////////////////////////////////////////////////////////////////////////?USE-CASES
import { useReplacing } from '../application/replacing';
import type { Unsaved } from '../application/unsaved';
//////////////////////////////////////////////////////////////////////////////??COMPONENTS
import Modal from '../../../components/Modal';
////////////////////////////////////////////////////////////////////////////////////////??

/** Not everything that is being typed goes along with a download: what it was for may be gone. So they are told to finish or copy it. */
const wordsOf = ({ hasChanges, typed }: Unsaved): string => {
  if (!typed.length) {
    return 'changes that are neither in a file nor kept in this browser. They are lost when another document is opened. To keep them, stay here and download it first.';
  }
  const all = [...(hasChanges ? ['changes'] : []), ...typed].join(' and ');
  return `${all}. None of that is in a file or kept in this browser, and it is lost when another document is opened. To keep it, stay here, finish or copy what you were writing, and download the document.`;
};

/** Asks before another document takes the place of work that would be lost by it. */
const ReplaceDialog = () => {
  const { go, lost } = useReplacing();
  const name = useDocument(s => s.fileName || 'This document');
  if (!go) return null;
  const close = () => useReplacing.setState({ go: null });

  return (
    <Modal
      title="Open another document?"
      onClose={close}
      footer={
        <>
          <Button variant="default" data-autofocus onClick={close}>
            Stay here
          </Button>
          <Button
            color="negative"
            onClick={() => {
              close();
              go();
            }}
          >
            {lost.typed.length ? 'Open and lose it' : 'Open and lose the changes'}
          </Button>
        </>
      }
    >
      <Text size="sm" c="dimmed">
        <strong>{name}</strong> has {wordsOf(lost)}
      </Text>
    </Modal>
  );
};

export default ReplaceDialog;
