////////////////////////////////////////////////////////////////////////////////??PACKAGES
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
////////////////////////////////////////////////////////////////////////////////??CONTEXTS
import { editor } from '../modules/workspace';
import PasswordPrompt from '../modules/workspace/presentation/PasswordPrompt';
//////////////////////////////////////////////////////////////////////////////??COMPONENTS
import Modal from './Modal';
////////////////////////////////////////////////////////////////////////////////////////??

describe('a dialog', () => {
  it('leaves the focus where it is while somebody types in it', async () => {
    const Asking = () => {
      const [name, setName] = useState('');
      return (
        <Modal title="Name" onClose={() => setName('')}>
          <input aria-label="Name" value={name} onChange={event => setName(event.target.value)} />
        </Modal>
      );
    };
    render(<Asking />);
    expect(screen.getByLabelText('Name', { selector: 'input' })).toHaveFocus();
    await userEvent.keyboard('secret');
    expect(screen.getByLabelText('Name', { selector: 'input' })).toHaveValue('secret');
  });

  it('takes the focus itself when it has nothing to fill in, and closes with Escape', async () => {
    const onClose = vi.fn();
    render(
      <Modal title="Done" onClose={onClose}>
        Saved.
      </Modal>,
    );
    expect(screen.getByRole('button', { name: 'Close' })).toHaveFocus();
    await userEvent.keyboard('{Escape}');
    expect(onClose).toHaveBeenCalledOnce();
  });
});

describe('asking for the password of a protected file', () => {
  it('takes a whole password and opens with it', async () => {
    const open = vi.fn();
    editor.set({ locked: { file: new File([], 'wages.pdf'), wrongPassword: false, open } as never });
    render(<PasswordPrompt />);
    await userEvent.keyboard('open sesame{Enter}');
    expect(open).toHaveBeenCalledExactlyOnceWith('open sesame');
  });
});
