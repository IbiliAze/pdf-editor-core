////////////////////////////////////////////////////////////////////////////////////?INFRA
import { trustProxyHop } from './trust-proxy';
////////////////////////////////////////////////////////////////////////////////////////??

describe('trustProxyHop', () => {
  it.each(['10.0.1.5', '172.18.0.3', '192.168.1.20', '127.0.0.1', '::1', 'fd12:3456::1'])('trusts the first hop from %s', address => {
    expect(trustProxyHop(address, 0)).toBe(true);
  });

  it('trusts no hop past the first', () => {
    expect(trustProxyHop('10.0.1.5', 1)).toBe(false);
  });

  it.each(['8.8.8.8', '2001:4860:4860::8888', 'not an address'])('does not trust %s', address => {
    expect(trustProxyHop(address, 0)).toBe(false);
  });
});
