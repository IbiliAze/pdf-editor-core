////////////////////////////////////////////////////////////////////////////////??PACKAGES
import { Button, PasswordInput, Text } from '@mantine/core';
import { useId, useState } from 'react';
////////////////////////////////////////////////////////////////////////////////?USE-CASES
import { editor, useEditor } from '../application/editorStore';
//////////////////////////////////////////////////////////////////////////////??COMPONENTS
import Modal from '../../../components/Modal';
////////////////////////////////////////////////////////////////////////////////////////??

/** Asks for the password of a protected file before it can be opened. */
export default function PasswordPrompt() {
  const locked = useEditor(s => s.locked);
  const [password, setPassword] = useState('');
  const formId = useId();
  if (!locked) return null;
  const cancel = () => editor.set({ locked: null });

  return (
    <Modal
      title="This PDF is protected"
      onClose={cancel}
      footer={
        <>
          <Button variant="default" onClick={cancel}>
            Cancel
          </Button>
          <Button type="submit" form={formId} disabled={!password}>
            Open
          </Button>
        </>
      }
    >
      <Text size="sm" c="dimmed">
        <strong>{locked.file.name}</strong> needs a password to open. It is used here in your browser only and is never sent anywhere.
      </Text>
      <form
        id={formId}
        onSubmit={event => {
          event.preventDefault();
          if (!password) return;
          setPassword('');
          void locked.open(password);
        }}
      >
        <PasswordInput
          label="Password"
          data-autofocus
          autoComplete="off"
          value={password}
          error={locked.wrongPassword && 'That password did not work. Check it and try again.'}
          onChange={event => setPassword(event.currentTarget.value)}
        />
      </form>
    </Modal>
  );
}
