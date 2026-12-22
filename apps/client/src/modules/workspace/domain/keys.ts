export interface KeyPress {
  key: string;
  metaKey: boolean;
  ctrlKey: boolean;
  shiftKey: boolean;
}

/** Whether a key press is `keys`, written as in `mod+shift+z`. `mod` is Cmd or Ctrl. */
export const isPress = (keys: string, press: KeyPress): boolean => {
  const parts = keys.split(/\+(?=.)/);
  const wanted = parts[parts.length - 1];
  const key = press.key.toLowerCase();
  if (key !== wanted || parts.includes('mod') !== (press.metaKey || press.ctrlKey)) return false;
  // Which signs need Shift depends on the keyboard, so for those it is not looked at.
  return parts.includes('shift') === press.shiftKey || (wanted.length === 1 && !/[a-z]/.test(wanted));
};
