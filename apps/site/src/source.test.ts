////////////////////////////////////////////////////////////////////////////////??PACKAGES
import { SIGNUP_SOURCE_MAX_CHARS } from '@pdf-editor/contracts';
////////////////////////////////////////////////////////////////////////////////////??TEST
import { signUpSource } from '../../client/src/modules/account/infrastructure/sourceStorage';
import { sourceOf as editorsSourceOf } from '../../client/src/modules/account/domain/source';
////////////////////////////////////////////////////////////////////////////////////?UTILS
import { captureSource, sourceOf } from './source';
////////////////////////////////////////////////////////////////////////////////////////??

const MAX = SIGNUP_SOURCE_MAX_CHARS;
const HOST = 'pdf-editor.eightmile.co.uk';

const arrive = (query: string, referrer = '') => {
  window.history.replaceState(null, '', `/${query}`);
  Object.defineProperty(document, 'referrer', { configurable: true, value: referrer });
};

afterEach(() => {
  arrive('');
});

describe('where a visitor came from', () => {
  it.each([
    ['', '', null],
    ['?utm_source=news&utm_campaign=spring&token=secret', '', 'source:news|campaign:spring'],
    ['', 'https://www.example.com/a/page?with=query', 'ref:www.example.com'],
    ['?utm_medium=email', 'https://example.com/', 'medium:email|ref:example.com'],
    ['', `https://${HOST}/sign-pdf`, null],
    ['', 'not an address', null],
    [`?utm_source=${'x'.repeat(MAX * 2)}`, '', `source:${'x'.repeat(MAX)}`.slice(0, MAX)],
  ])('is said by “%s” from “%s”, in the editor’s own words', (search, referrer, source) => {
    expect(sourceOf(search, referrer, HOST, MAX)).toBe(source);
    expect(editorsSourceOf(search, referrer, HOST)).toBe(source);
  });

  it('is kept where the editor looks for it, and the first answer stays', () => {
    arrive('?utm_source=news');
    captureSource(MAX);
    expect(signUpSource()).toBe('source:news');
    arrive('?utm_source=other');
    captureSource(MAX);
    expect(signUpSource()).toBe('source:news');
  });

  it('is not known when there is nothing to say, or nowhere to keep it', () => {
    captureSource(MAX);
    expect(window.sessionStorage).toHaveLength(0);
    arrive('?utm_source=news');
    vi.stubGlobal('sessionStorage', undefined);
    expect(() => captureSource(MAX)).not.toThrow();
  });
});
