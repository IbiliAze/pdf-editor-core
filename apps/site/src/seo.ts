////////////////////////////////////////////////////////////////////////////////??PACKAGES
import type { Metadata } from 'next';
import { EIGHTMILE_HOME } from '@pdf-editor/contracts';
////////////////////////////////////////////////////////////////////////////////////?TYPES
import type { Landing, Question } from './content/landings';
////////////////////////////////////////////////////////////////////////////////////?UTILS
import { absoluteUrl, HOME_PATH, SITE_NAME } from './site';
////////////////////////////////////////////////////////////////////////////////////////??

/** The picture a shared link is shown with. */
const CARD = { url: absoluteUrl('/og-image.png'), width: 1200, height: 630 };

/** The title, the description and the address of a page. */
export const pageMetadata = (path: string, title: string, description: string): Metadata => ({
  title,
  description,
  alternates: { canonical: absoluteUrl(path) },
});

/** The same for a page that people find and share, with the card a shared link is shown as. */
export const landingMetadata = ({ path, title, description }: Landing): Metadata => ({
  ...pageMetadata(path, title, description),
  openGraph: { type: 'website', siteName: SITE_NAME, title, description, url: absoluteUrl(path), images: [CARD] },
  twitter: { card: 'summary_large_image', title, description, images: [CARD.url] },
});

/** Structured data, made safe to put inside a `<script>`: no `<` reaches the page, so no tag can close early. */
export const serializeJsonLd = (data: object): string => JSON.stringify(data).replace(/</g, '\\u003c');

const applicationJsonLd = ({ path, description }: Landing) => ({
  '@context': 'https://schema.org',
  '@type': 'SoftwareApplication',
  name: SITE_NAME,
  url: absoluteUrl(path),
  applicationCategory: 'BusinessApplication',
  operatingSystem: 'Any',
  browserRequirements: 'Requires a modern browser',
  description,
  offers: { '@type': 'Offer', price: '0', priceCurrency: 'GBP' },
  publisher: { '@type': 'Organization', name: 'Eight Mile', url: EIGHTMILE_HOME },
});

const questionsJsonLd = (questions: readonly Question[]) => ({
  '@context': 'https://schema.org',
  '@type': 'FAQPage',
  mainEntity: questions.map(({ question, answer }) => ({ '@type': 'Question', name: question, acceptedAnswer: { '@type': 'Answer', text: answer } })),
});

const breadcrumbJsonLd = ({ path, label }: Landing) => ({
  '@context': 'https://schema.org',
  '@type': 'BreadcrumbList',
  itemListElement: [
    { '@type': 'ListItem', position: 1, name: SITE_NAME, item: absoluteUrl(HOME_PATH) },
    { '@type': 'ListItem', position: 2, name: label, item: absoluteUrl(path) },
  ],
});

/** What a search engine is told of a page beside its words: what the product is on the home page, where it stands on the others. */
export const landingJsonLd = (landing: Landing): object[] =>
  landing.path === HOME_PATH
    ? [applicationJsonLd(landing), questionsJsonLd(landing.questions)]
    : [questionsJsonLd(landing.questions), breadcrumbJsonLd(landing)];
