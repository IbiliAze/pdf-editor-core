////////////////////////////////////////////////////////////////////////////////??PACKAGES
import { screen } from '@testing-library/react';
import { renderToStaticMarkup } from 'react-dom/server';
////////////////////////////////////////////////////////////////////////////////////??TEST
import { createFakeApi } from '../src/test/fakeApi';
import { renderApp } from '../src/test/harness';
////////////////////////////////////////////////////////////////////////////////////?THEME
import { GLASS_ATTRIBUTE, GLASS_KEY, SCHEME_KEY, SIDEBAR_ATTRIBUTE, SIDEBAR_KEY } from '../src/theme/appearance';
import { NEUTRALS } from '../src/theme/tokens';
//////////////////////////////////////////////////////////////////////////////??COMPONENTS
import RootLayout, { metadata, viewport } from './layout';
import Page from './page';
import ResetRoute, { metadata as resetMetadata } from './reset/page';
import VerifyRoute, { metadata as verifyMetadata } from './verify/page';
////////////////////////////////////////////////////////////////////////////////////////??

/** All of the editor takes a while to load, and `EditorLoader.test.tsx` does so. */
vi.mock('../src/EditorApp', () => ({ default: () => <p>The editor</p> }));

/** The page as the server sends it. */
const sent = (): Document => new DOMParser().parseFromString(renderToStaticMarkup(<RootLayout>The page</RootLayout>), 'text/html');

describe('every page of the editor', () => {
  it('is in British English, in our own typeface, with its content in the body', () => {
    const { documentElement, body } = sent();
    expect(documentElement.lang).toBe('en-GB');
    expect(documentElement.className).toBe('font--font-eight-mile-sans');
    expect(body.textContent).toContain('The page');
  });

  it('shows the look somebody chose before anything is painted', () => {
    localStorage.setItem(SCHEME_KEY, 'dark');
    localStorage.setItem(GLASS_KEY, 'off');
    localStorage.setItem(SIDEBAR_KEY, 'rail');
    const root = document.documentElement;
    const scripts = [...sent().head.querySelectorAll('script')];
    for (const { textContent } of scripts) new Function(textContent)();
    expect(root).toHaveAttribute('data-mantine-color-scheme', 'dark');
    expect(root).toHaveAttribute(GLASS_ATTRIBUTE, 'off');
    expect(root).toHaveAttribute(SIDEBAR_ATTRIBUTE, 'rail');
    for (const name of ['data-mantine-color-scheme', GLASS_ATTRIBUTE, SIDEBAR_ATTRIBUTE]) root.removeAttribute(name);
  });

  it('opens light, and colours the bars of a phone to match', () => {
    const root = document.documentElement;
    for (const { textContent } of sent().head.querySelectorAll('script')) new Function(textContent)();
    expect(root).toHaveAttribute('data-mantine-color-scheme', 'light');
    root.removeAttribute('data-mantine-color-scheme');
    expect(viewport).toMatchObject({ width: 'device-width', viewportFit: 'cover', themeColor: NEUTRALS.light.ground });
  });

  it('is left to the site to be found by a search', () => {
    expect(metadata.robots).toEqual({ index: false });
  });
});

describe('the pages', () => {
  it('has the editor at its root, and says so while that loads', async () => {
    renderApp(<Page />);
    expect(screen.getByRole('status')).toHaveTextContent('Opening the editor…');
    expect(await screen.findByText('The editor')).toBeInTheDocument();
    expect(screen.queryByRole('status')).not.toBeInTheDocument();
  });

  it('has one for each link in an email, named after what it is for', () => {
    const api = createFakeApi().install();
    const { unmount } = renderApp(<VerifyRoute />);
    expect(screen.getByRole('heading', { name: 'That link did not work' })).toBeInTheDocument();
    unmount();
    renderApp(<ResetRoute />);
    expect(screen.getByRole('heading', { name: 'Choose a new password' })).toBeInTheDocument();
    expect([verifyMetadata.title, resetMetadata.title]).toEqual(['Confirm your email | Eight Mile PDF', 'Choose a new password | Eight Mile PDF']);
    expect(api.requests()).toEqual([]);
  });
});
