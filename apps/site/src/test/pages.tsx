////////////////////////////////////////////////////////////////////////////////??PACKAGES
import type { ReactElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
////////////////////////////////////////////////////////////////////////////////////?UTILS
import { TASK_LANDINGS } from '../content/landings';
//////////////////////////////////////////////////////////////////////////////??COMPONENTS
import CookiesPage from '../../app/(legal)/cookies/page';
import PrivacyPage from '../../app/(legal)/privacy/page';
import TermsPage from '../../app/(legal)/terms/page';
import TaskPage from '../../app/[task]/page';
import ChangelogPage from '../../app/changelog/page';
import RootLayout from '../../app/layout';
import NotFound from '../../app/not-found';
import HomePage from '../../app/page';
////////////////////////////////////////////////////////////////////////////////////////??

/**
 * The site's pages as a browser gets them: each inside the layout Next puts round it, written to HTML and parsed again. A
 * rule about every page reads these. `app/pages.test.ts` holds the list to the folders of `app` and to the sitemap.
 */
const PAGES: Record<string, () => ReactElement | Promise<ReactElement>> = {
  '/': () => <HomePage />,
  ...Object.fromEntries(TASK_LANDINGS.map(({ path }) => [path, () => TaskPage({ params: Promise.resolve({ task: path.slice(1) }) })])),
  '/changelog': () => <ChangelogPage />,
  '/privacy': () => <PrivacyPage />,
  '/terms': () => <TermsPage />,
  '/cookies': () => <CookiesPage />,
};

export const LEGAL_PATHS = ['/privacy', '/terms', '/cookies'];

export const PATHS = Object.keys(PAGES);

/** An address that is no page. */
export const NOWHERE = '/no-such-page';

export const openPage = async (path: string): Promise<Document> => {
  const page = path === NOWHERE ? <NotFound /> : await PAGES[path]?.();
  if (!page) throw new Error(`There is no page at ${path}`);
  return new DOMParser().parseFromString(`<!doctype html>${renderToStaticMarkup(<RootLayout>{page}</RootLayout>)}`, 'text/html');
};

/** An element's words with the white space folded, as a reader sees them. */
export const textOf = (element: Element): string => (element.textContent ?? '').replace(/\s+/g, ' ').trim();
