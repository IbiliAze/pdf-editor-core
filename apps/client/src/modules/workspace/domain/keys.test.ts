//////////////////////////////////////////////////////////////////////////////////??DOMAIN
import { isPress } from './keys';
////////////////////////////////////////////////////////////////////////////////////////??

const press = (key: string, held: Partial<Record<'metaKey' | 'ctrlKey' | 'shiftKey', boolean>> = {}) => ({
  key,
  metaKey: false,
  ctrlKey: false,
  shiftKey: false,
  ...held,
});

describe('isPress', () => {
  it('takes Cmd and Ctrl for the same', () => {
    expect(isPress('mod+z', press('z', { metaKey: true }))).toBe(true);
    expect(isPress('mod+z', press('z', { ctrlKey: true }))).toBe(true);
    expect(isPress('mod+z', press('z'))).toBe(false);
    expect(isPress('delete', press('Delete', { ctrlKey: true }))).toBe(false);
  });

  it('tells a letter with Shift from one without', () => {
    expect(isPress('mod+shift+z', press('Z', { metaKey: true, shiftKey: true }))).toBe(true);
    expect(isPress('mod+z', press('Z', { metaKey: true, shiftKey: true }))).toBe(false);
    expect(isPress('shift+arrowup', press('ArrowUp', { shiftKey: true }))).toBe(true);
    expect(isPress('arrowup', press('ArrowUp', { shiftKey: true }))).toBe(false);
  });

  it('does not mind Shift with a sign, which some keyboards need for it', () => {
    expect(isPress('mod++', press('+', { metaKey: true, shiftKey: true }))).toBe(true);
    expect(isPress('mod++', press('+', { metaKey: true }))).toBe(true);
    expect(isPress('mod+-', press('-', { metaKey: true }))).toBe(true);
  });
});
