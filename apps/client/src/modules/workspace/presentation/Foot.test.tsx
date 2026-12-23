////////////////////////////////////////////////////////////////////////////////??PACKAGES
import { screen, within } from '@testing-library/react';
import { REPORT_URL } from '@pdf-editor/contracts';
////////////////////////////////////////////////////////////////////////////////////??TEST
import { freshEditor } from '../../../test/editor';
import { renderApp } from '../../../test/harness';
////////////////////////////////////////////////////////////////////////////////?USE-CASES
import { editor } from '../application/editorStore';
//////////////////////////////////////////////////////////////////////////////??COMPONENTS
import Foot from './Foot';
import HelpDialog from './HelpDialog';
////////////////////////////////////////////////////////////////////////////////////////??

beforeEach(freshEditor);

describe('telling us about a problem or an idea', () => {
  it.each([
    ['open', false],
    ['folded', true],
  ])('has a button that leads to GitHub in a new tab, with the sidebar %s', (_, folded) => {
    renderApp(<Foot folded={folded} />);
    const button = screen.getByRole('link', { name: 'Report a problem or idea, opens GitHub in a new tab' });
    expect(button).toHaveAttribute('href', REPORT_URL);
    expect(button).toHaveAttribute('target', '_blank');
    expect(button).toHaveAttribute('rel', 'noopener noreferrer');
  });

  it('is in the help as well, which says that everybody can read it', () => {
    editor.set({ helpOpen: true });
    renderApp(<HelpDialog />);
    const help = within(screen.getByRole('dialog'));
    expect(help.getByRole('link', { name: 'on GitHub' })).toHaveAttribute('href', REPORT_URL);
    expect(help.getByText(/Everyone can read what is posted there/)).toBeInTheDocument();
  });
});
