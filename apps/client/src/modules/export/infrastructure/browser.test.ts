// @vitest-environment jsdom

////////////////////////////////////////////////////////////////////////////////////?INFRA
import { promoAllowed, promoSeen } from './promoStorage';
import { saveFile } from './saveFile';
////////////////////////////////////////////////////////////////////////////////////////??

describe('handing a file to the browser', () => {
  it('is a link that is followed and taken away again, after the browser has had time to read the file', () => {
    vi.useFakeTimers();
    Object.assign(URL, { createObjectURL: vi.fn(() => 'blob:here'), revokeObjectURL: vi.fn() });
    const clicked: string[] = [];
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (this: HTMLAnchorElement) {
      clicked.push(`${this.download} ${this.href}`);
    });
    saveFile(new Uint8Array([1]), 'letter.pdf', 'application/pdf');
    expect(clicked).toEqual(['letter.pdf blob:here']);
    expect(URL.revokeObjectURL).not.toHaveBeenCalled();
    vi.runAllTimers();
    expect(URL.revokeObjectURL).toHaveBeenCalledWith('blob:here');
    expect(document.querySelector('a')).toBeNull();
  });
});

describe('the card after a download', () => {
  const DAY = 86_400_000;

  it('is not shown for a fortnight after it was seen', () => {
    expect(promoAllowed(DAY)).toBe(true);
    promoSeen(DAY);
    expect(promoAllowed(DAY * 14)).toBe(false);
    expect(promoAllowed(DAY * 16)).toBe(true);
  });

  it('is shown when the browser keeps nothing', () => {
    const blocked = () => {
      throw new Error('blocked');
    };
    vi.stubGlobal('localStorage', { getItem: blocked, setItem: blocked, clear: () => undefined });
    promoSeen();
    expect(promoAllowed()).toBe(true);
  });
});
