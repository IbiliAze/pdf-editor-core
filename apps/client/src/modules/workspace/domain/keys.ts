export interface KeyPress {
  key: string;
  metaKey: boolean;
  ctrlKey: boolean;
  shiftKey: boolean;
}

const partsOf = (keys: string): { held: string[]; key: string } => {
  const parts = keys.split(/\+(?=.)/);
  return { held: parts.slice(0, -1), key: parts[parts.length - 1] };
};

/** Whether a key press is `keys`, written as in `mod+shift+z`. `mod` is Cmd or Ctrl. */
export const isPress = (keys: string, press: KeyPress): boolean => {
  const { held, key } = partsOf(keys);
  if (press.key.toLowerCase() !== key || held.includes('mod') !== (press.metaKey || press.ctrlKey)) return false;
  // Which signs need Shift depends on the keyboard, so for those it is not looked at.
  return held.includes('shift') === press.shiftKey || (key.length === 1 && !/[a-z]/.test(key));
};

/** The two that are printed otherwise than they are pressed: the plus is on the key of the equals sign. */
const SIGNS: Record<string, string> = { '=': '+', '-': '−' };

const capital = (key: string): string => key.charAt(0).toUpperCase() + key.slice(1);

/** `keys` as they are printed on the keyboard, one by one and in the order that its maker writes them. */
export const keyCaps = (keys: string, isMac: boolean): string[] => {
  const { held, key } = partsOf(keys);
  const names: [string, string][] = isMac
    ? [['shift', '⇧'], ['mod', '⌘']] // prettier-ignore
    : [['mod', 'Ctrl'], ['shift', 'Shift']]; // prettier-ignore
  return [...names.flatMap(([name, cap]) => (held.includes(name) ? [cap] : [])), SIGNS[key] ?? capital(key)];
};

/** `keys` as `aria-keyshortcuts` takes them. */
export const ariaKeys = (keys: string, isMac: boolean): string => {
  const { held, key } = partsOf(keys);
  return [...held.map(name => (name === 'mod' ? (isMac ? 'Meta' : 'Control') : capital(name))), capital(key)].join('+');
};
