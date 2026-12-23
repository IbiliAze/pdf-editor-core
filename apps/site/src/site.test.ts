////////////////////////////////////////////////////////////////////////////////??PACKAGES
import { HANDOVER, TASK_PARAM } from '@pdf-editor/contracts';
////////////////////////////////////////////////////////////////////////////////////?UTILS
import { goTo } from './navigation';
import { serializeJsonLd } from './seo';
import { absoluteUrl, editorUrl, EIGHT_MILE_URL, isEditorPath } from './site';
////////////////////////////////////////////////////////////////////////////////////////??

describe('the way to the editor', () => {
  it('says what for, and whether a file waits for it', () => {
    expect(editorUrl()).toBe('/app');
    expect(editorUrl('redact')).toBe(`/app?${TASK_PARAM}=redact`);
    expect(editorUrl('sign', { withFile: true })).toBe(`/app?${TASK_PARAM}=sign&${HANDOVER.param}=1`);
    expect(editorUrl(undefined, { withFile: true })).toBe(`/app?${HANDOVER.param}=1`);
  });

  it('is told from the site’s own pages', () => {
    expect(['/app', '/app/verify', '/app?task=sign', '/app#x'].filter(href => !isEditorPath(href))).toEqual([]);
    expect(['/', '/apps', '/changelog', 'https://example.com/app'].filter(isEditorPath)).toEqual([]);
  });

  it('is followed in the same tab', () => {
    goTo('#here');
    expect(window.location.hash).toBe('#here');
    window.history.replaceState(null, '', '/');
  });
});

it('a page’s address is the product’s own, wherever this copy runs', () => {
  expect(absoluteUrl('/sign-pdf')).toBe('https://pdf-editor.eightmile.co.uk/sign-pdf');
});

// The figures on the other side go by these words, so they are written out.
it('the link to the studio carries the campaign it always has', () => {
  expect(EIGHT_MILE_URL).toBe('https://eightmile.co.uk/saas?utm_source=pdf-editor&utm_medium=app&utm_campaign=landing');
});

it('structured data cannot close its script early', () => {
  const data = { name: '</script><script>alert(1)</script>' };
  expect(serializeJsonLd(data)).not.toContain('<');
  expect(JSON.parse(serializeJsonLd(data))).toEqual(data);
});
