////////////////////////////////////////////////////////////////////////////////??PACKAGES
import { NEUTRALS } from '@pdf-editor/tokens';
////////////////////////////////////////////////////////////////////////////////////////??

/**
 * How the pages look in this browser: the theme, and how much glass. Both are the editor's settings, under its keys and in
 * its words (`apps/client/src/theme/appearance.ts`, to which `appearance.test.ts` holds this file), because the two are one
 * product on one origin. The theme can be changed here. The glass is changed in the editor, and only followed here.
 *
 * Each is an attribute on `<html>`, which the variables in `theme/cssVariables.ts` read, and only what differs from how the
 * product first opens is there: light, in full glass. `appearanceScript` sets them in `<head>`, before the first paint.
 */

/** `auto` is the editor's word for following the device. */
export const THEMES = ['light', 'dark', 'auto'] as const;

export type Theme = (typeof THEMES)[number];

export const THEME_KEY = 'em-pdf-theme';

export const GLASS_KEY = 'em-pdf-glass';

const THEME_ATTRIBUTE = 'data-theme';

const GLASS_ATTRIBUTE = 'data-glass';

/** What each attribute may be. Anything else in storage is no choice, and is never written into the page. */
const CHOICES = { [THEME_KEY]: ['dark', 'auto'], [GLASS_KEY]: ['reduced', 'off'] } as const;

/** Runs in `<head>` before the body is parsed. Plain ES5: it is a string. */
export const appearanceScript = `try {
  var root = document.documentElement, theme = localStorage.getItem('${THEME_KEY}'), glass = localStorage.getItem('${GLASS_KEY}');
  if (theme === 'dark' || theme === 'auto') root.setAttribute('${THEME_ATTRIBUTE}', theme);
  if (glass === 'reduced' || glass === 'off') root.setAttribute('${GLASS_ATTRIBUTE}', glass);
} catch (e) {}`;

/** A browser with no storage (a private window, blocked) shows the defaults. */
const kept = (key: keyof typeof CHOICES): string | null => {
  try {
    const value = window.localStorage.getItem(key);
    return CHOICES[key].some(choice => choice === value) ? value : null;
  } catch {
    return null;
  }
};

const showOnPage = (attribute: string, value: string | null): void => {
  if (value === null) document.documentElement.removeAttribute(attribute);
  else document.documentElement.setAttribute(attribute, value);
};

/** The theme the page shows now. */
export const themeShown = (): Theme => THEMES.find(theme => theme === document.documentElement.getAttribute(THEME_ATTRIBUTE)) ?? 'light';

const deviceIsDark = (): MediaQueryList => window.matchMedia('(prefers-color-scheme: dark)');

const listeners = new Set<() => void>();

/** The colour of a phone's own bars is that of the ground, in the theme that shows. */
const changed = (): void => {
  const theme = themeShown();
  const scheme = theme === 'dark' || (theme === 'auto' && deviceIsDark().matches) ? 'dark' : 'light';
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', NEUTRALS[scheme].ground);
  listeners.forEach(listener => listener());
};

/**
 * Shows what this browser keeps. The head script has done so already; this does it again after React's second mount in
 * development, which resets `<html>` to the attributes it renders, and when another tab has changed its mind.
 */
export const showAppearance = (): void => {
  showOnPage(THEME_ATTRIBUTE, kept(THEME_KEY));
  showOnPage(GLASS_ATTRIBUTE, kept(GLASS_KEY));
  changed();
};

/** Shows a theme and keeps it for this browser's next visit. Light is what the product opens in, so it is kept as nothing. */
export const setTheme = (theme: Theme): void => {
  const value = theme === 'light' ? null : theme;
  try {
    if (value === null) window.localStorage.removeItem(THEME_KEY);
    else window.localStorage.setItem(THEME_KEY, value);
  } catch {
    // Nothing to keep it in: the choice lasts as long as the page.
  }
  showOnPage(THEME_ATTRIBUTE, value);
  changed();
};

const onStorage = ({ key }: StorageEvent): void => {
  // `null` is `localStorage.clear()`.
  if (key === THEME_KEY || key === GLASS_KEY || key === null) showAppearance();
};

let device: MediaQueryList | undefined;

/** For `useSyncExternalStore`. While somebody listens, so does this: to other tabs, and to the device going dark. */
export const subscribeAppearance = (listener: () => void): (() => void) => {
  if (!device) {
    device = deviceIsDark();
    device.addEventListener('change', changed);
    window.addEventListener('storage', onStorage);
  }
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
    if (listeners.size > 0) return;
    window.removeEventListener('storage', onStorage);
    device?.removeEventListener('change', changed);
    device = undefined;
  };
};
