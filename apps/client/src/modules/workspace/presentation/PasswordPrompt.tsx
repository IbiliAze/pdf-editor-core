////////////////////////////////////////////////////////////////////////////////??PACKAGES
import { useState } from 'react';
////////////////////////////////////////////////////////////////////////////////?USE-CASES
import { editor, useEditor } from '../application/editorStore';
//////////////////////////////////////////////////////////////////////////////??COMPONENTS
import Modal from '../../../components/Modal';
////////////////////////////////////////////////////////////////////////////////////////??

/** Asks for the password of a protected file before it can be opened. */
export default function PasswordPrompt() {
  const locked = useEditor(s => s.locked);
  const [password, setPassword] = useState('');
  if (!locked) return null;
  const onCancel = () => editor.set({ locked: null });
  const onSubmit = (typed: string) => {
    setPassword('');
    void locked.open(typed);
  };

  return (
    <Modal
      title="This PDF is protected"
      onClose={onCancel}
      footer={
        <>
          <button className="btn" onClick={onCancel}>
            Cancel
          </button>
          <button className="btn primary" disabled={!password} onClick={() => onSubmit(password)}>
            Open
          </button>
        </>
      }
    >
      <form
        className="auth-form"
        onSubmit={e => {
          e.preventDefault();
          if (password) onSubmit(password);
        }}
      >
        <p className="modal-lead">
          <strong>{locked.file.name}</strong> needs a password to open. It is used here in your browser only and is never sent anywhere.
        </p>
        <label>
          Password
          <input type="password" autoFocus value={password} onChange={e => setPassword(e.target.value)} />
        </label>
        {locked.wrongPassword && <p className="auth-error">That password did not work.</p>}
      </form>
    </Modal>
  );
}
