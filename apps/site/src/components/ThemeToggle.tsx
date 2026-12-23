'use client';

////////////////////////////////////////////////////////////////////////////////??PACKAGES
import { IconDeviceDesktop, IconMoon, IconSun } from '@eightmile/icons/static';
import { useLayoutEffect, useSyncExternalStore } from 'react';
////////////////////////////////////////////////////////////////////////////////////?UTILS
import { setTheme, showAppearance, subscribeAppearance, themeShown, type Theme } from '../appearance';
//////////////////////////////////////////////////////////////////////////////////??STYLES
import styles from './ThemeToggle.module.css';
////////////////////////////////////////////////////////////////////////////////////////??

/** Each theme as the editor's menu names it, and the one a click goes on to. */
const STEPS = {
  light: { label: 'Light', next: 'dark', Icon: IconSun },
  dark: { label: 'Dark', next: 'auto', Icon: IconMoon },
  auto: { label: 'System', next: 'light', Icon: IconDeviceDesktop },
} as const satisfies Record<Theme, { label: string; next: Theme; Icon: typeof IconSun }>;

/**
 * One button that steps through the themes, saying which is on and what comes next. The page itself is in the right theme
 * from its first paint; this says so once React is there. Without JavaScript it is not shown.
 */
const ThemeToggle = () => {
  const theme = useSyncExternalStore(subscribeAppearance, themeShown, () => 'light' as const);
  const { label, next, Icon } = STEPS[theme];

  useLayoutEffect(showAppearance, []);

  return (
    <button
      type="button"
      className={styles.toggle}
      aria-label={`Theme: ${label}. Switch to ${STEPS[next].label}.`}
      title={`Theme: ${label}`}
      onClick={() => setTheme(next)}
    >
      <Icon size={18} aria-hidden />
    </button>
  );
};

export default ThemeToggle;
