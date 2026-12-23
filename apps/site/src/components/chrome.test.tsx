////////////////////////////////////////////////////////////////////////////////??PACKAGES
import { fireEvent, render, screen } from '@testing-library/react';
import { usePathname } from 'next/navigation';
import { SIGNUP_SOURCE_MAX_CHARS } from '@pdf-editor/contracts';
////////////////////////////////////////////////////////////////////////////////////?UTILS
import { HEADER_LANDINGS } from '../content/landings';
//////////////////////////////////////////////////////////////////////////////??COMPONENTS
import Arrival from './Arrival';
import SiteHeader from './SiteHeader';
import ThemeToggle from './ThemeToggle';
////////////////////////////////////////////////////////////////////////////////////////??

vi.mock('next/navigation', () => ({ usePathname: vi.fn(() => '/') }));

beforeEach(() => vi.stubGlobal('matchMedia', () => ({ matches: false, addEventListener: () => undefined, removeEventListener: () => undefined })));

afterEach(() => {
  document.documentElement.removeAttribute('data-theme');
});

describe('the header', () => {
  it('leads home, to what most people come for and to the editor', () => {
    render(<SiteHeader />);
    expect(screen.getByRole('link', { name: 'Eight Mile PDF' })).toHaveAttribute('href', '/');
    expect(HEADER_LANDINGS.map(({ task }) => task)).toEqual(['edit-text', 'fill-form', 'sign', 'redact', 'merge']);
    for (const { path, label } of HEADER_LANDINGS) expect(screen.getByRole('link', { name: label })).toHaveAttribute('href', path);
    expect(screen.getByRole('link', { name: 'Open editor' })).toHaveAttribute('href', '/app');
  });

  it('marks the task whose page this is', () => {
    vi.mocked(usePathname).mockReturnValue('/redact-pdf');
    render(<SiteHeader />);
    expect(screen.getAllByRole('link').filter(link => link.hasAttribute('aria-current'))).toEqual([screen.getByRole('link', { name: 'Redact a PDF' })]);
  });
});

describe('the theme', () => {
  it('goes from light to dark to the device’s own and back, and says where it is', () => {
    render(<ThemeToggle />);
    const steps = ['Theme: Light. Switch to Dark.', 'Theme: Dark. Switch to System.', 'Theme: System. Switch to Light.', 'Theme: Light. Switch to Dark.'];
    for (const name of steps) fireEvent.click(screen.getByRole('button', { name }));
    expect(window.localStorage.getItem('em-pdf-theme')).toBe('dark');
  });

  it('is the one this browser keeps', () => {
    window.localStorage.setItem('em-pdf-theme', 'dark');
    render(<ThemeToggle />);
    expect(screen.getByRole('button', { name: 'Theme: Dark. Switch to System.' })).toBeInTheDocument();
    expect(document.documentElement).toHaveAttribute('data-theme', 'dark');
  });
});

it('an arrival is noted for the tab, and shows nothing', () => {
  window.history.replaceState(null, '', '/?utm_source=news');
  const { container } = render(<Arrival maxChars={SIGNUP_SOURCE_MAX_CHARS} />);
  expect(container).toBeEmptyDOMElement();
  expect(window.sessionStorage.getItem('em-pdf-source')).toBe('source:news');
  window.history.replaceState(null, '', '/');
});
