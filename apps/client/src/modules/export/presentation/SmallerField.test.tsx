////////////////////////////////////////////////////////////////////////////////??PACKAGES
import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
////////////////////////////////////////////////////////////////////////////////////??TEST
import { renderApp } from '../../../test/harness';
//////////////////////////////////////////////////////////////////////////////??COMPONENTS
import SmallerField from './SmallerField';
////////////////////////////////////////////////////////////////////////////////////////??

describe('how small the file is to be', () => {
  it('is asked, and is not at first', async () => {
    const change = vi.fn();
    renderApp(<SmallerField options={{}} change={change} pageIds={[]} />);
    const field = screen.getByRole('combobox', { name: 'Make the file smaller' });
    expect(field).toHaveDisplayValue('No');
    expect(screen.queryByText(/scanned or redacted/)).not.toBeInTheDocument();
    await userEvent.selectOptions(field, 'Medium: good on a screen');
    expect(change).toHaveBeenCalledWith({ smaller: 'medium' });
  });

  it('can be taken back, and says what else is a picture', async () => {
    const change = vi.fn();
    renderApp(<SmallerField options={{ smaller: 'strong' }} change={change} pageIds={[]} />);
    const field = screen.getByRole('combobox', { name: 'Make the file smaller' });
    expect(field).toHaveDisplayValue('A lot: pictures get coarse');
    expect(field).toHaveAccessibleDescription(/scanned or redacted is a picture too/);
    await userEvent.selectOptions(field, 'No');
    expect(change).toHaveBeenCalledWith({ smaller: undefined });
  });
});
