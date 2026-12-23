////////////////////////////////////////////////////////////////////////////////??PACKAGES
import { Kbd } from '@mantine/core';
//////////////////////////////////////////////////////////////////////////////////??DOMAIN
import { ariaKeys, keyCaps } from '../domain/keys';
//////////////////////////////////////////////////////////////////////////////////??STYLES
import classes from './Shortcut.module.css';
////////////////////////////////////////////////////////////////////////////////////////??

const isMac = (): boolean => /mac|iphone|ipad/i.test(navigator.platform);

/** What tells a screen reader of a shortcut, for the control that has it. */
export const shortcutOf = (keys: string | undefined): { 'aria-keyshortcuts'?: string } => (keys ? { 'aria-keyshortcuts': ariaKeys(keys, isMac()) } : {});

/** The keys of a shortcut, as this keyboard has them. Only to be looked at: see `shortcutOf`. */
const Shortcut = ({ keys }: { keys: string }) => (
  <span className={classes.keys} aria-hidden>
    {keyCaps(keys, isMac()).map(cap => (
      <Kbd key={cap} size="xs">
        {cap}
      </Kbd>
    ))}
  </span>
);

export default Shortcut;
