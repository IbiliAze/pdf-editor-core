////////////////////////////////////////////////////////////////////////////////??PACKAGES
import { existsSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import type { Metadata } from 'next';
import { LEGAL_PAGES, SITE_ORIGIN, TASK_PATHS } from '@pdf-editor/contracts';
////////////////////////////////////////////////////////////////////////////////////??TEST
import { copyProblems } from '../src/test/copy';
import { PATHS } from '../src/test/pages';
////////////////////////////////////////////////////////////////////////////////////?UTILS
import { TASK_LANDINGS } from '../src/content/landings';
import { absoluteUrl, FAVICON_PATH, LOGO_PATH } from '../src/site';
import { generateMetadata, generateStaticParams } from './[task]/page';
import sitemap from './sitemap';
////////////////////////////////////////////////////////////////////////////////////////??

const isTask = (path: string): boolean => TASK_LANDINGS.some(landing => landing.path === path);

/** A route group's folder is not part of the address, so a page is looked for in the group as well. */
const metadataOf = async (path: string): Promise<Metadata> => {
  if (isTask(path)) return generateMetadata({ params: Promise.resolve({ task: path.slice(1) }) });
  const file = [join(__dirname, path, 'page.tsx'), join(__dirname, '(legal)', path, 'page.tsx')].find(existsSync);
  if (!file) throw new Error(`${path} has no page.tsx`);
  return ((await import(/* @vite-ignore */ file)) as { metadata: Metadata }).metadata;
};

describe('the pages', () => {
  it('are all in the list that the rules for every page read, and in the sitemap', () => {
    const folders = readdirSync(__dirname, { recursive: true, encoding: 'utf8' })
      .filter(name => name.endsWith('page.tsx'))
      .map(name => `/${name.replace(/\(\w+\)\//, '').replace(/\/?page\.tsx$/, '')}`);
    const paths = folders.flatMap(path => (path === '/[task]' ? Object.values(TASK_PATHS) : [path]));
    expect([...PATHS].sort()).toEqual([...paths].sort());
    expect(
      sitemap()
        .map(({ url }) => url)
        .sort(),
    ).toEqual(PATHS.map(absoluteUrl).sort());
    for (const { path } of LEGAL_PAGES) expect(PATHS).toContain(path);
  });

  it('are made for each task when the site is built, and for nothing else', async () => {
    expect(generateStaticParams().map(({ task }) => `/${task}`)).toEqual(Object.values(TASK_PATHS));
    await expect(generateMetadata({ params: Promise.resolve({ task: 'nothing' }) })).rejects.toThrow(/NEXT_HTTP_ERROR_FALLBACK;404/);
  });
});

describe.each(PATHS)('the page at %s', path => {
  it('has a title, a description and its canonical address', async () => {
    const { title, description, alternates } = await metadataOf(path);
    expect(title).toBeTruthy();
    // Long enough to say what the page is, and short enough for a search engine to show whole.
    expect(description?.length).toBeGreaterThanOrEqual(40);
    expect(description?.length).toBeLessThanOrEqual(170);
    expect(alternates?.canonical).toBe(`${SITE_ORIGIN}${path}`);
    expect(copyProblems(`${String(title)} ${description}`)).toEqual([]);
  });
});

it('no two pages have a title or a description in common', async () => {
  const all = await Promise.all(PATHS.map(metadataOf));
  expect(new Set(all.map(({ title }) => title)).size).toBe(all.length);
  expect(new Set(all.map(({ description }) => description)).size).toBe(all.length);
});

it('a page that people share has a card, with a picture that is there', async () => {
  for (const path of ['/', ...Object.values(TASK_PATHS)]) {
    const { title, description, openGraph, twitter } = await metadataOf(path);
    expect(openGraph).toMatchObject({ type: 'website', siteName: 'Eight Mile PDF', title, description, url: `${SITE_ORIGIN}${path}` });
    expect(twitter).toMatchObject({ card: 'summary_large_image', title, description, images: [`${SITE_ORIGIN}/og-image.png`] });
  }
  for (const name of ['/og-image.png', LOGO_PATH, FAVICON_PATH]) expect(existsSync(join(__dirname, '../public', name)), name).toBe(true);
});
