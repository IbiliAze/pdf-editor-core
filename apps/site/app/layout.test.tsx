////////////////////////////////////////////////////////////////////////////////??PACKAGES
import { NEUTRALS } from '@pdf-editor/tokens';
////////////////////////////////////////////////////////////////////////////////////??TEST
import { NOWHERE, openPage } from '../src/test/pages';
////////////////////////////////////////////////////////////////////////////////////?UTILS
import { appearanceScript } from '../src/appearance';
import { metadata, viewport } from './layout';
////////////////////////////////////////////////////////////////////////////////////////??

describe('the root layout', () => {
  let page: Document;
  beforeAll(async () => {
    page = await openPage(NOWHERE);
  });

  it('says the page is in British English, and starts it with a way past the header', () => {
    expect(page.documentElement.lang).toBe('en-GB');
    const [first] = page.body.children;
    expect(first?.textContent).toBe('Skip to content');
    expect(page.querySelector(first?.getAttribute('href') ?? '')).toBe(page.querySelector('main'));
  });

  it('puts the design’s variables and the kept theme in the head, so that no page is painted without them', () => {
    expect(page.head.querySelector('style')?.textContent).toContain(`--pdf-ground:${NEUTRALS.light.ground};`);
    expect(page.head.querySelector('script')?.textContent).toBe(appearanceScript);
    // The browser waits for a script that says nothing of when it may run.
    expect(page.head.querySelector('script')?.attributes).toHaveLength(0);
  });

  it('sets the family’s typeface on the page, from a file of its own', () => {
    expect(page.documentElement.className).toBe('font--font-eight-mile-sans');
  });

  it('gives addresses from the product’s own, and the browser’s bar the page’s ground', () => {
    expect(String(metadata.metadataBase)).toBe('https://pdf-editor.eightmile.co.uk/');
    expect(metadata.icons).toEqual({ icon: '/eight-mile-pdf-favicon.png', apple: '/eight-mile-pdf-logo.png' });
    expect(viewport.themeColor).toBe(NEUTRALS.light.ground);
  });
});
