// @vitest-environment jsdom

////////////////////////////////////////////////////////////////////////////////////?INFRA
import { captureSource, signUpSource } from './sourceStorage';
////////////////////////////////////////////////////////////////////////////////////////??

const arriveFrom = (search: string, referrer = ''): void => {
  window.history.replaceState(null, '', `/${search}`);
  vi.spyOn(document, 'referrer', 'get').mockReturnValue(referrer);
  captureSource();
};

describe('where a visitor came from', () => {
  it('keeps the campaign tags and the referring host', () => {
    arriveFrom('?utm_source=newsletter&utm_campaign=sept&x=1', 'https://eightmile.co.uk/blog');
    expect(signUpSource()).toBe('source:newsletter|campaign:sept|ref:eightmile.co.uk');
  });

  it('is unknown without any signal', () => {
    arriveFrom('');
    expect(signUpSource()).toBeUndefined();
  });

  it('keeps the first touch for the tab', () => {
    arriveFrom('?utm_campaign=first');
    arriveFrom('?utm_campaign=second');
    expect(signUpSource()).toBe('campaign:first');
  });

  it('ignores a referrer on our own host, and one that is no address', () => {
    arriveFrom('', `http://${window.location.hostname}/verify`);
    arriveFrom('', 'not an address');
    expect(signUpSource()).toBeUndefined();
  });

  it('is unknown when the browser keeps nothing, and that stops nobody', () => {
    const blocked = () => {
      throw new DOMException('Storage is blocked.', 'SecurityError');
    };
    const storage = Object.getPrototypeOf(sessionStorage) as Storage;
    vi.spyOn(storage, 'setItem').mockImplementation(blocked);
    vi.spyOn(storage, 'getItem').mockImplementation(blocked);
    expect(() => arriveFrom('?utm_campaign=sept')).not.toThrow();
    expect(signUpSource()).toBeUndefined();
  });
});
