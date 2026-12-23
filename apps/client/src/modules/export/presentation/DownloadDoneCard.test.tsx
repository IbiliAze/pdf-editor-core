////////////////////////////////////////////////////////////////////////////////??PACKAGES
import { act, fireEvent, screen } from '@testing-library/react';
////////////////////////////////////////////////////////////////////////////////////??TEST
import { renderApp } from '../../../test/harness';
////////////////////////////////////////////////////////////////////////////////?USE-CASES
import { useDownloads } from '../application/download';
//////////////////////////////////////////////////////////////////////////////??COMPONENTS
import DownloadDoneCard from './DownloadDoneCard';
////////////////////////////////////////////////////////////////////////////////////////??

beforeEach(() => useDownloads.setState({ lastDownloadAt: null }));

describe('post-download card', () => {
  it('stays hidden until a download lands', () => {
    renderApp(<DownloadDoneCard />);
    expect(screen.queryByText(/Your file is ready/)).not.toBeInTheDocument();
    act(() => useDownloads.setState({ lastDownloadAt: Date.now() }));
    expect(screen.getByText(/Your file is ready/)).toBeInTheDocument();
    const link = screen.getByRole('link', { name: 'See what we build' });
    expect(link).toHaveAttribute('target', '_blank');
    expect(link.getAttribute('href')).toContain('utm_campaign=post-download');
  });

  it('goes quiet for a fortnight once dismissed', () => {
    renderApp(<DownloadDoneCard />);
    act(() => useDownloads.setState({ lastDownloadAt: 1 }));
    fireEvent.click(screen.getByRole('button', { name: 'Not now' }));
    expect(screen.queryByText(/Your file is ready/)).not.toBeInTheDocument();

    act(() => useDownloads.setState({ lastDownloadAt: 2 }));
    expect(screen.queryByText(/Your file is ready/)).not.toBeInTheDocument();

    localStorage.setItem('em-pdf-promo-dismissed', String(Date.now() - 15 * 86400_000));
    act(() => useDownloads.setState({ lastDownloadAt: 3 }));
    expect(screen.getByText(/Your file is ready/)).toBeInTheDocument();
  });
});
