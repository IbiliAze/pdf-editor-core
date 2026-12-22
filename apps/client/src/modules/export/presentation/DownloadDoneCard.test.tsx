////////////////////////////////////////////////////////////////////////////////??PACKAGES
import { act, fireEvent, render, screen } from '@testing-library/react';
////////////////////////////////////////////////////////////////////////////////?USE-CASES
import { useDownloads } from '../application/download';
//////////////////////////////////////////////////////////////////////////////??COMPONENTS
import DownloadDoneCard from './DownloadDoneCard';
////////////////////////////////////////////////////////////////////////////////////////??

beforeEach(() => useDownloads.setState({ lastDownloadAt: null }));

describe('post-download card', () => {
  it('stays hidden until a download lands', () => {
    render(<DownloadDoneCard />);
    expect(screen.queryByText(/Your PDF is ready/)).not.toBeInTheDocument();
    act(() => useDownloads.setState({ lastDownloadAt: Date.now() }));
    expect(screen.getByText(/Your PDF is ready/)).toBeInTheDocument();
    const link = screen.getByRole('link', { name: 'See what we build' });
    expect(link).toHaveAttribute('target', '_blank');
    expect(link.getAttribute('href')).toContain('utm_campaign=post-download');
  });

  it('goes quiet for a fortnight once dismissed', () => {
    render(<DownloadDoneCard />);
    act(() => useDownloads.setState({ lastDownloadAt: 1 }));
    fireEvent.click(screen.getByRole('button', { name: 'Not now' }));
    expect(screen.queryByText(/Your PDF is ready/)).not.toBeInTheDocument();

    act(() => useDownloads.setState({ lastDownloadAt: 2 }));
    expect(screen.queryByText(/Your PDF is ready/)).not.toBeInTheDocument();

    localStorage.setItem('em-pdf-promo-dismissed', String(Date.now() - 15 * 86400_000));
    act(() => useDownloads.setState({ lastDownloadAt: 3 }));
    expect(screen.getByText(/Your PDF is ready/)).toBeInTheDocument();
  });
});
