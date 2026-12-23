////////////////////////////////////////////////////////////////////////////////??PACKAGES
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
////////////////////////////////////////////////////////////////////////////////////?UTILS
import { absoluteUrl } from '../src/site';
import sitemap from './sitemap';
////////////////////////////////////////////////////////////////////////////////////////??

const ROBOTS = readFileSync(join(__dirname, '../public/robots.txt'), 'utf8');

describe('what a search engine is told', () => {
  it('is that it may read every page, and where the list of them is', () => {
    expect(ROBOTS).toContain('User-agent: *');
    expect(ROBOTS).toContain(`Sitemap: ${absoluteUrl('/sitemap.xml')}`);
    const closed = [...ROBOTS.matchAll(/^Disallow: *(\S+)/gm)].map(([, path = '']) => path);
    for (const { url } of sitemap())
      expect(
        closed.filter(path => new URL(url).pathname.startsWith(path)),
        url,
      ).toEqual([]);
  });

  it('puts the home page first, then the tasks', () => {
    const order = [...sitemap()].sort((a, b) => (b.priority ?? 0) - (a.priority ?? 0)).map(({ url }) => new URL(url).pathname);
    expect(order.slice(0, 6)).toEqual(['/', '/edit-pdf-text', '/fill-pdf-form', '/sign-pdf', '/redact-pdf', '/merge-pdf']);
  });
});
