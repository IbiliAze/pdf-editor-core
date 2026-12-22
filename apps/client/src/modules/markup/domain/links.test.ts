//////////////////////////////////////////////////////////////////////////////////??DOMAIN
import { normalizeUrl } from './links';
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
