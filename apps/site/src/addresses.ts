////////////////////////////////////////////////////////////////////////////////??PACKAGES
import { EMAIL_LINK_PATHS, LEGAL_PAGES, TASK_PATHS } from '@pdf-editor/contracts';
////////////////////////////////////////////////////////////////////////////////////////??

/**
 * The addresses of 0.x that are another one now. Every one that ever worked still leads where it did: links in emails and
 * bookmarks outlive a release. Next answers a trailing slash with a redirect by itself.
 */

/** What 0.x put in its emails. The query, which holds the token, is carried along by Next. */
const EMAIL_LINKS = [
  { source: '/verify', destination: EMAIL_LINK_PATHS.verify },
  { source: '/reset', destination: EMAIL_LINK_PATHS.reset },
];

const FILES = ['/', ...Object.values(TASK_PATHS), ...LEGAL_PAGES.map(({ path }) => path)].map(path => ({
  source: path === '/' ? '/index.html' : `${path}.html`,
  destination: path,
}));

export const REDIRECTS = [
  // Not for ever, because a browser remembers that kind, and this address has a token in it.
  ...EMAIL_LINKS.map(link => ({ ...link, permanent: false })),
  ...FILES.map(file => ({ ...file, permanent: true })),
];
