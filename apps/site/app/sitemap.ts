////////////////////////////////////////////////////////////////////////////////??PACKAGES
import type { MetadataRoute } from 'next';
import { LEGAL_PAGES } from '@pdf-editor/contracts';
////////////////////////////////////////////////////////////////////////////////////?UTILS
import { LANDINGS } from '../src/content/landings';
import { absoluteUrl, CHANGELOG_PATH } from '../src/site';
////////////////////////////////////////////////////////////////////////////////////////??

/** Every page. None gives a date: only the legal pages keep one. */
const sitemap = (): MetadataRoute.Sitemap => [
  ...LANDINGS.map(({ path, task }) => ({ url: absoluteUrl(path), changeFrequency: 'monthly' as const, priority: task ? 0.8 : 1 })),
  { url: absoluteUrl(CHANGELOG_PATH), changeFrequency: 'monthly', priority: 0.5 },
  ...LEGAL_PAGES.map(({ path }) => ({ url: absoluteUrl(path), changeFrequency: 'yearly' as const, priority: 0.3 })),
];

export default sitemap;
