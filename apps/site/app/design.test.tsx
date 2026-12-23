////////////////////////////////////////////////////////////////////////////////??PACKAGES
import type { ComponentProps } from 'react';
import { REPORT_URL } from '@pdf-editor/contracts';
////////////////////////////////////////////////////////////////////////////////////??TEST
import { copyOf, copyProblems } from '../src/test/copy';
import { NOWHERE, openPage, PATHS, textOf } from '../src/test/pages';
////////////////////////////////////////////////////////////////////////////////////?UTILS
import { appearanceScript } from '../src/appearance';
import { COMPANY, ICO_COMPLAINTS_URL } from '../src/legal';
import { EIGHT_MILE_URL, isEditorPath } from '../src/site';
////////////////////////////////////////////////////////////////////////////////////////??

// Marks a link that goes through the site's own router, and when that fetches the page. The markup of the real one shows
// neither.
vi.mock('next/link', () => ({
  default: ({ children, prefetch, ...props }: ComponentProps<'a'> & { prefetch?: unknown }) => (
    <a {...props} data-router={prefetch === false ? 'when followed' : 'ahead'}>
      {children}
    </a>
  ),
}));

const every = (root: ParentNode, selector: string): Element[] => [...root.querySelectorAll(selector)];

/** Where a link may go, besides the pages of the site and the editor. */
const ELSEWHERE = new Set<string>([EIGHT_MILE_URL, REPORT_URL, ICO_COMPLAINTS_URL, `mailto:${COMPANY.email}`]);
const isKnown = (href: string): boolean => PATHS.includes(href) || isEditorPath(href) || ELSEWHERE.has(href);

/** What every page is held to. A page that is added is held to it as well. */
describe.each([...PATHS, NOWHERE])('the page at %s', path => {
  let page: Document;
  beforeAll(async () => {
    page = await openPage(path);
  });

  it('has one h1, first, and no heading that skips a level', () => {
    const levels = every(page, 'h1, h2, h3, h4, h5, h6').map(({ tagName }) => Number(tagName[1]));
    expect(levels.indexOf(1)).toBe(0);
    expect(levels.lastIndexOf(1)).toBe(0);
    expect(levels.filter((level, at) => level > (levels[at - 1] ?? 0) + 1)).toEqual([]);
  });

  it('has one main button at the most', () => {
    expect(every(page, 'main .primary').length).toBeLessThanOrEqual(1);
    // The header's is on every page, so it is the quiet one.
    expect(every(page, 'header .quiet').map(textOf)).toEqual(['Open editor']);
    expect(every(page, 'header .primary, footer .primary')).toEqual([]);
  });

  it('opens with the way past its header, and has one header, one main part and one footer', () => {
    expect(page.body.firstElementChild?.getAttribute('href')).toBe('#main');
    expect(['header', 'main', 'footer'].map(tag => every(page, tag).length)).toEqual([1, 1, 1]);
    expect(page.querySelector('main')?.id).toBe('main');
  });

  it('names each of its navigations, no two alike', () => {
    const names = every(page, 'nav').map(nav => nav.getAttribute('aria-label') ?? '');
    expect(names).toEqual(['Tasks', 'About this site']);
  });

  it('gives every picture its words, or says that there is nothing in it to miss', () => {
    expect(every(page, 'svg').filter(svg => svg.getAttribute('aria-hidden') !== 'true')).toEqual([]);
    // The product's mark is the one image: it stands beside the product's name.
    expect(every(page, 'img').map(image => [image.getAttribute('src'), image.getAttribute('alt')])).toEqual([['/eight-mile-pdf-logo.png', '']]);
  });

  it('uses an id once', () => {
    const ids = every(page, '[id]').map(({ id }) => id);
    expect(ids.filter((id, at) => ids.indexOf(id) !== at)).toEqual([]);
  });

  it('links only to what there is, each link with words of its own', () => {
    const links = every(page, 'a');
    const lost = links
      .map(link => link.getAttribute('href') ?? '')
      .filter(href => (href.startsWith('#') ? !page.getElementById(href.slice(1)) : !isKnown(href)));
    expect(lost).toEqual([]);
    expect(links.filter(link => !textOf(link))).toEqual([]);
  });

  // Eight Mile's own site is told where its visitor came from, as before. Nobody else is.
  it('opens another site in a tab of its own, and nothing of ours', () => {
    for (const link of every(page, 'a')) {
      const href = link.getAttribute('href') ?? '';
      const rel = href === EIGHT_MILE_URL ? 'noopener' : 'noopener noreferrer';
      expect([link.getAttribute('target'), link.getAttribute('rel')], link.outerHTML).toEqual(/^https?:/.test(href) ? ['_blank', rel] : [null, null]);
    }
  });

  // Fetched ahead, the pages behind the links of one page are some twenty requests, and nginx counts them all.
  it('goes to the editor with a plain link, and to its own pages through its router, which fetches none before it is followed', () => {
    for (const link of every(page, 'a[href^="/"]'))
      expect(link.getAttribute('data-router'), link.outerHTML).toBe(isEditorPath(link.getAttribute('href') ?? '') ? null : 'when followed');
  });

  it('offers a way to report a problem, and says first that it is GitHub, needs an account and is public', () => {
    const reports = every(page, `a[href="${REPORT_URL}"]`);
    expect(reports.length).toBeGreaterThan(0);
    for (const report of reports) {
      expect(textOf(report)).toBe('Report a problem or idea');
      expect(textOf(report.parentElement!)).toMatch(
        /It opens GitHub, where you need an account, and everyone can read what is posted there\. Leave out private details, and never attach a private PDF\.$/,
      );
    }
  });

  it('leaves the keyboard the order of the page', () => {
    expect(every(page, '[tabindex]')).toEqual([]);
  });

  it('holds only items in its lists, and no item outside one', () => {
    expect(every(page, 'ul > :not(li), ol > :not(li)')).toEqual([]);
    expect(every(page, 'li').filter(({ parentElement }) => !parentElement?.matches('ul, ol'))).toEqual([]);
  });

  it('labels every cell of a table with its column, for a phone, where the head is not shown', () => {
    for (const table of every(page, 'table')) {
      const heads = every(table, 'thead th').map(textOf);
      for (const row of every(table, 'tbody tr')) expect(every(row, 'td').map(cell => cell.getAttribute('data-label'))).toEqual(heads);
    }
  });

  // The pages promise that there are no analytics, and nginx's content security policy refuses another host's files.
  it('loads nothing from another host, and runs one script of its own: the one that sets the theme', () => {
    const loaded = every(page, '[src], [srcset], link[href]').flatMap(element =>
      ['src', 'srcset', 'href'].map(attribute => element.getAttribute(attribute) ?? '/'),
    );
    expect(loaded.filter(address => !/^\/(?!\/)/.test(address))).toEqual([]);
    expect(every(page, 'style').filter(({ textContent }) => /url\(|@import/.test(textContent ?? ''))).toEqual([]);
    expect(every(page, 'script:not([type="application/ld+json"])').map(({ textContent }) => textContent)).toEqual([appearanceScript]);
    expect(every(page, 'iframe, object, embed')).toEqual([]);
  });

  it('carries only structured data that parses, and that cannot close its script early', () => {
    for (const { textContent } of every(page, 'script[type="application/ld+json"]')) {
      expect(textContent).not.toContain('<');
      expect(JSON.parse(textContent ?? '')).toHaveProperty('@type');
    }
  });

  it('is written in the house style', () => {
    const copy = copyOf(page.body);
    expect(copy.length).toBeGreaterThan(100);
    expect(copyProblems(copy)).toEqual([]);
  });
});

describe('the check on the copy', () => {
  it.each([
    ['Saved!', 'an exclamation mark'],
    ['Done 🎉', 'an emoji'],
    ['Pick a color', 'color, for colour'],
    ['Organize your files', 'Organize'],
    ['We analyzed it', 'analyzed'],
  ])('finds what is wrong with “%s”', (text, problem) => {
    expect(copyProblems(text)).toEqual([problem]);
  });

  it('has nothing to say against British English', () => {
    expect(copyProblems("Resize a picture to the size you'd like, in the colour of your organisation; the prize is less to do.")).toEqual([]);
  });

  it('reads what a reader is told, and neither code nor names', () => {
    document.body.innerHTML =
      '<p class="color">Hi</p><img alt="A chart"><script>if (!x) {}</script><style>a {}</style><code>x!</code><nav aria-label="Legal"><a>Terms</a></nav>';
    expect(copyOf(document.body)).toBe('Hi A chart Legal Terms');
  });
});
