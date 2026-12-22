////////////////////////////////////////////////////////////////////////////////////?INFRA
import { assertOwnOrigin } from './origin';
////////////////////////////////////////////////////////////////////////////////////////??

const OURS = 'https://pdf.test';

describe('assertOwnOrigin', () => {
  it.each([
    ['a write from our own page', 'POST', OURS],
    ['a write that no page made', 'POST', undefined],
    ['a read from anywhere', 'GET', 'https://evil.example'],
    ['a preflight from anywhere', 'OPTIONS', 'https://evil.example'],
  ])('lets %s through', (_what, method, origin) => {
    expect(() => assertOwnOrigin({ method, headers: { origin } }, OURS)).not.toThrow();
  });

  it.each(['https://evil.example', 'http://pdf.test', 'https://pdf.test:8443', 'https://pdf.test.evil.example', 'null', ''])('refuses a write from %j', origin => {
    expect(() => assertOwnOrigin({ method: 'POST', headers: { origin } }, OURS)).toThrow(expect.objectContaining({ reason: 'forbidden_origin' }));
  });
});
