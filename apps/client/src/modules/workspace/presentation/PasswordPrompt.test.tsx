////////////////////////////////////////////////////////////////////////////////??PACKAGES
import { act, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
////////////////////////////////////////////////////////////////////////////////////??TEST
import { freshEditor } from '../../../test/editor';
import { renderApp } from '../../../test/harness';
////////////////////////////////////////////////////////////////////////////////?USE-CASES
import { editor } from '../application/editorStore';
//////////////////////////////////////////////////////////////////////////////??COMPONENTS
import PasswordPrompt from './PasswordPrompt';
////////////////////////////////////////////////////////////////////////////////////////??

const file = new File(['%PDF'], 'payslip.pdf');
const field = () => screen.getByLabelText<HTMLInputElement>('Password');

beforeEach(freshEditor);

it('is not there while nothing is locked', () => {
  renderApp(<PasswordPrompt />);
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
});

it('opens a protected file with its password, and forgets what was typed', async () => {
  const open = vi.fn(async () => undefined);
  editor.set({ locked: { file, wrongPassword: false, open } });
  renderApp(<PasswordPrompt />);
  expect(screen.getByRole('dialog')).toHaveTextContent(
    'payslip.pdf needs a password to open. It is used here in your browser only and is never sent anywhere.',
  );
  expect(screen.getByRole('button', { name: 'Open' })).toBeDisabled();
  await userEvent.type(field(), '{Enter}');
  expect(open).not.toHaveBeenCalled();
  await userEvent.type(field(), 'hunter2{Enter}');
  expect(open).toHaveBeenCalledExactlyOnceWith('hunter2');
  expect(field().value).toBe('');
});

it('says that a password did not work, and can be given up', async () => {
  editor.set({ locked: { file, wrongPassword: false, open: vi.fn() } });
  renderApp(<PasswordPrompt />);
  expect(screen.queryByText('That password did not work. Check it and try again.')).not.toBeInTheDocument();
  act(() => editor.set({ locked: { file, wrongPassword: true, open: vi.fn() } }));
  expect(screen.getByText('That password did not work. Check it and try again.')).toBeInTheDocument();
  await userEvent.click(screen.getByRole('button', { name: 'Cancel' }));
  expect(editor.get().locked).toBeNull();
});
