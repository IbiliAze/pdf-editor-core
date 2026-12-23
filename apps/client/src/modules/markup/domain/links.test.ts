//////////////////////////////////////////////////////////////////////////////////??DOMAIN
import { asciiUrl, normalizeUrl } from './links';
////////////////////////////////////////////////////////////////////////////////////////??

describe('normalizeUrl', () => {
  it('leaves a full address alone', () => {
    expect(normalizeUrl('https://example.com/a')).toBe('https://example.com/a');
    expect(normalizeUrl('mailto:a@example.com')).toBe('mailto:a@example.com');
  });

  it('assumes https for a bare domain', () => {
    expect(normalizeUrl('example.com/handbook')).toBe('https://example.com/handbook');
    expect(normalizeUrl('//example.com')).toBe('https://example.com');
  });
});

describe('asciiUrl', () => {
  it('leaves an address in plain letters as it was given', () => {
    expect(asciiUrl('https://example.com/a_(b?q=100%25')).toBe('https://example.com/a_(b?q=100%25');
  });

  it('writes other letters as browsers send them', () => {
    expect(asciiUrl('https://żółw.example.com/ścieżka?q=ą')).toBe('https://xn--w-uga1v8h.example.com/%C5%9Bcie%C5%BCka?q=%C4%85');
  });

  it('writes the bytes of what no browser knows for an address, and leaves the rest', () => {
    expect(asciiUrl('https://ż ó/%20(\ud800')).toBe('https://%C5%BC %C3%B3/%20(%EF%BF%BD');
  });
});
