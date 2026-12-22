// @vitest-environment jsdom

////////////////////////////////////////////////////////////////////////////////////?INFRA
import { loadSignatures, removeSignature, saveSignature } from './signatureStorage';
////////////////////////////////////////////////////////////////////////////////////////??

describe('the signatures kept in this browser', () => {
  it('are the last six, the newest first, each once', () => {
    for (const drawn of ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'c']) saveSignature(drawn);
    expect(loadSignatures()).toEqual(['c', 'g', 'f', 'e', 'd', 'b']);
  });

  it('can be taken away', () => {
    saveSignature('a');
    saveSignature('b');
    expect(removeSignature('a')).toEqual(['b']);
    expect(loadSignatures()).toEqual(['b']);
  });

  it('are none when what is stored is something else', () => {
    localStorage.setItem('em-pdf-signatures', '{"not": "a list"}');
    expect(loadSignatures()).toEqual([]);
    localStorage.setItem('em-pdf-signatures', '["a", 3]');
    expect(loadSignatures()).toEqual(['a']);
    localStorage.setItem('em-pdf-signatures', 'nonsense');
    expect(loadSignatures()).toEqual([]);
  });

  it('can still be used now when the browser keeps nothing', () => {
    vi.stubGlobal('localStorage', {
      getItem: () => null,
      setItem: () => {
        throw new Error('full');
      },
      clear: () => undefined,
    });
    expect(saveSignature('a')).toEqual(['a']);
    expect(removeSignature('a')).toEqual([]);
  });
});
