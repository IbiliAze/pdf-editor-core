////////////////////////////////////////////////////////////////////////////////////?INFRA
import { randomToken, sha256Hex } from './secrets';
////////////////////////////////////////////////////////////////////////////////////////??

describe('secrets', () => {
  it('makes a new URL-safe token of 256 bits each time', () => {
    const tokens = [randomToken(), randomToken()];
    expect(new Set(tokens).size).toBe(2);
    for (const token of tokens) expect(token).toMatch(/^[A-Za-z0-9_-]{43}$/);
  });

  it('hashes as everything else does, 0.x included, whose sessions are still good', () => {
    expect(sha256Hex('abc')).toBe('ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad');
  });
});
