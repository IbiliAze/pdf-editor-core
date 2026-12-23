////////////////////////////////////////////////////////////////////////////////??PACKAGES
import { act, screen } from '@testing-library/react';
////////////////////////////////////////////////////////////////////////////////////??TEST
import { renderApp } from '../test/harness';
////////////////////////////////////////////////////////////////////////////////////?HOOKS
import { useAppearance } from './useAppearance';
////////////////////////////////////////////////////////////////////////////////////?THEME
import { GLASS_KEY, SCHEME_KEY, setGlass } from '../theme/appearance';
////////////////////////////////////////////////////////////////////////////////////////??

let appearance: ReturnType<typeof useAppearance>;

const Probe = () => {
  appearance = useAppearance();
  return <p>{`${appearance.scheme} ${appearance.glass}`}</p>;
};

afterEach(() => act(() => setGlass('full')));

describe('how the editor looks in this browser', () => {
  it('is light in full glass until somebody chooses, and keeps nothing', () => {
    renderApp(<Probe />);

    expect(screen.getByText('light full')).toBeInTheDocument();
    expect(localStorage).toHaveLength(0);
  });

  it('follows the device only when asked to, and keeps that', () => {
    renderApp(<Probe />);
    act(() => appearance.setScheme('auto'));

    expect(screen.getByText('auto full')).toBeInTheDocument();
    expect(localStorage.getItem(SCHEME_KEY)).toBe('auto');
  });

  it('keeps a theme and a transparency, and shows both at once', () => {
    renderApp(<Probe />);
    act(() => appearance.setScheme('dark'));
    act(() => appearance.setGlass('off'));

    expect(screen.getByText('dark off')).toBeInTheDocument();
    expect(document.documentElement).toHaveAttribute('data-mantine-color-scheme', 'dark');
    expect(document.documentElement).toHaveAttribute('data-glass', 'off');
    expect(localStorage.getItem(SCHEME_KEY)).toBe('dark');
    expect(localStorage.getItem(GLASS_KEY)).toBe('off');
  });

  // The cookies page says a choice stays until it is changed back. Mantine alone would go on keeping the word.
  it('keeps nothing any more once both are changed back', () => {
    renderApp(<Probe />);
    act(() => appearance.setScheme('dark'));
    act(() => appearance.setGlass('reduced'));
    act(() => appearance.setScheme('light'));
    act(() => appearance.setGlass('full'));

    expect(screen.getByText('light full')).toBeInTheDocument();
    expect(localStorage).toHaveLength(0);
  });

  // Mantine's own keeper of the theme hears of a word that is written, and not of one that is taken away.
  it('follows another tab to a theme, and back', () => {
    renderApp(<Probe />);
    const elsewhere = (key: string | null, value: string | null) =>
      act(() => {
        if (value === null) localStorage.clear();
        else localStorage.setItem(SCHEME_KEY, value);
        window.dispatchEvent(new StorageEvent('storage', { key, newValue: value, storageArea: localStorage }));
      });
    elsewhere(SCHEME_KEY, 'dark');
    expect(screen.getByText('dark full')).toBeInTheDocument();
    expect(document.documentElement).toHaveAttribute('data-mantine-color-scheme', 'dark');

    elsewhere(SCHEME_KEY, null);
    expect(screen.getByText('light full')).toBeInTheDocument();
    expect(document.documentElement).toHaveAttribute('data-mantine-color-scheme', 'light');

    elsewhere(SCHEME_KEY, 'dark');
    elsewhere(null, null);
    expect(screen.getByText('light full')).toBeInTheDocument();
    elsewhere(SCHEME_KEY, 'sepia');
    expect(screen.getByText('light full')).toBeInTheDocument();
  });

  it('changes the theme for as long as the page lasts in a browser with no storage', () => {
    vi.spyOn(window, 'localStorage', 'get').mockImplementation(() => {
      throw new DOMException('blocked', 'SecurityError');
    });
    renderApp(<Probe />);
    act(() => appearance.setScheme('dark'));
    expect(screen.getByText('dark full')).toBeInTheDocument();
    act(() => appearance.setScheme('light'));
    expect(screen.getByText('light full')).toBeInTheDocument();
    vi.restoreAllMocks();
  });
});
