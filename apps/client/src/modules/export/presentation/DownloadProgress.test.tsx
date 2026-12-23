////////////////////////////////////////////////////////////////////////////////??PACKAGES
import { act, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
////////////////////////////////////////////////////////////////////////////////////??TEST
import { freshEditor } from '../../../test/editor';
import { renderApp } from '../../../test/harness';
////////////////////////////////////////////////////////////////////////////////?USE-CASES
import { useDownloads } from '../application/download';
//////////////////////////////////////////////////////////////////////////////??COMPONENTS
import DownloadProgress from './DownloadProgress';
////////////////////////////////////////////////////////////////////////////////////////??

beforeEach(freshEditor);

describe('a download that takes long', () => {
  it('shows how far it is for as long as it goes on', () => {
    renderApp(<DownloadProgress />);
    expect(screen.queryByText('Preparing your download')).not.toBeInTheDocument();
    act(() => useDownloads.setState({ underway: { message: 'Page 3 of 12', done: 0.25, stop: vi.fn() } }));
    expect(screen.getByRole('progressbar', { name: 'Preparing your download' })).toHaveAttribute('aria-valuenow', '25');
    expect(screen.getByRole('status')).toHaveTextContent('Page 3 of 12');
    act(() => useDownloads.setState({ underway: null }));
    expect(screen.queryByRole('progressbar')).not.toBeInTheDocument();
  });

  it('can be ended, and says that it will', async () => {
    const stop = vi.fn();
    renderApp(<DownloadProgress />);
    act(() => useDownloads.setState({ underway: { message: 'Page 3 of 12', done: 0.25, stop } }));
    await userEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(stop).toHaveBeenCalledOnce();
    expect(screen.getByRole('status')).toHaveTextContent('Stopping…');
    expect(screen.getByRole('button', { name: 'Cancel' })).toBeDisabled();
  });
});
