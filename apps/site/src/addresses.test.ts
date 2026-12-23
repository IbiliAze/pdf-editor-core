////////////////////////////////////////////////////////////////////////////////??PACKAGES
import { EDITOR_PATH } from '@pdf-editor/contracts';
////////////////////////////////////////////////////////////////////////////////////??TEST
import { PATHS } from './test/pages';
////////////////////////////////////////////////////////////////////////////////////?UTILS
import nextConfig from '../next.config';
import { REDIRECTS } from './addresses';
////////////////////////////////////////////////////////////////////////////////////////??

const to = (source: string) => REDIRECTS.find(redirect => redirect.source === source);

it('has no server for pictures, because no page asks for one and each would be drawn again for everybody', () => {
  expect(nextConfig.images).toEqual({ unoptimized: true, maximumDiskCacheSize: 0 });
});

describe('the addresses of 0.x', () => {
  it('are answered by Next, which carries the query along', async () => {
    expect(await nextConfig.redirects?.()).toEqual(REDIRECTS);
  });

  it('take a link in an email to the editor, and for this once only: a browser would remember it with its token', () => {
    expect(to('/verify')).toEqual({ source: '/verify', destination: `${EDITOR_PATH}/verify`, permanent: false });
    expect(to('/reset')).toEqual({ source: '/reset', destination: `${EDITOR_PATH}/reset`, permanent: false });
  });

  it('take a file’s name to the page it was, for good', () => {
    for (const path of PATHS.filter(path => path !== '/changelog')) {
      expect(to(path === '/' ? '/index.html' : `${path}.html`)).toEqual(expect.objectContaining({ destination: path, permanent: true }));
    }
  });

  it('are none of the pages there are, and none is named twice', () => {
    const sources = REDIRECTS.map(({ source }) => source);
    expect(sources.filter(source => PATHS.includes(source))).toEqual([]);
    expect(new Set(sources).size).toBe(sources.length);
  });
});
