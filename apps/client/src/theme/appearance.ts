////////////////////////////////////////////////////////////////////////////////??PACKAGES
import type { MantineColorScheme, MantineColorSchemeManager } from '@mantine/core';
////////////////////////////////////////////////////////////////////////////////////////??

/**
 * What somebody chooses of the editor's look, kept in this browser (ADR-0009). The theme is Mantine's to show, and is only
 * kept here (`schemeManager`). The other two are the editor's own, each shown as an attribute on `<html>`:
 * - how much glass, `data-glass`: absent for Full, `reduced` or `off` (`global.css` swaps the glass variables);
 * - whether the sidebar is folded to its rail, `data-sidebar="rail"`.
 *
 * Only what differs from how the editor first opens is kept: light, in full glass, with the sidebar open.
 *
 * No React here. The root layout, a server component, puts `appearanceScript` in `<head>`, so a page never paints with
 * the wrong glass first; `ColorSchemeScript` does the same for the theme. A value read from storage is only ever compared
 * against these constants, never written into the page.
 *
 * The cookies page says what is kept, so a new key here is a change to that page as well.
 */

export const GLASS_LEVELS = ['full', 'reduced', 'off'] as const;

export type GlassLevel = (typeof GLASS_LEVELS)[number];

/** The transparency levels as the menu names them. */
export const GLASS_LABELS: Record<GlassLevel, string> = { full: 'Full', reduced: 'Reduced', off: 'Off' };

/** The themes as the menu names them. `auto` is Mantine's word for following the device. */
export const SCHEME_CHOICES: Array<{ value: MantineColorScheme; label: string }> = [
  { value: 'light', label: 'Light' },
  { value: 'dark', label: 'Dark' },
  { value: 'auto', label: 'System' },
];

/** What the editor opens in, as it always has. A page is white, and most people come to look at pages. */
export const DEFAULT_SCHEME = 'light' satisfies MantineColorScheme;

/** The theme's key. `ColorSchemeScript` is given it, to read it before the first paint. */
export const SCHEME_KEY = 'em-pdf-theme';

export const GLASS_KEY = 'em-pdf-glass';

export const SIDEBAR_KEY = 'em-pdf-sidebar';

export const GLASS_ATTRIBUTE = 'data-glass';

export const SIDEBAR_ATTRIBUTE = 'data-sidebar';

/** The one value `em-pdf-sidebar` and `data-sidebar` take; anything else is an open sidebar. */
const RAIL = 'rail';

/** Runs in `<head>` before the body is parsed, as Mantine's colour scheme script does. Plain ES5: it is a string. */
export const appearanceScript = `try {
  var root = document.documentElement, store = window.localStorage, glass = store.getItem(${JSON.stringify(GLASS_KEY)});
  if (glass === ${JSON.stringify('reduced')} || glass === ${JSON.stringify('off')}) root.setAttribute(${JSON.stringify(GLASS_ATTRIBUTE)}, glass);
  if (store.getItem(${JSON.stringify(SIDEBAR_KEY)}) === ${JSON.stringify(RAIL)}) root.setAttribute(${JSON.stringify(SIDEBAR_ATTRIBUTE)}, ${JSON.stringify(RAIL)});
} catch (e) {}`;

const isGlassLevel = (value: string | null): value is GlassLevel => GLASS_LEVELS.some(level => level === value);

/** A browser with no storage (a private window, blocked) keeps the defaults: Full glass, an open sidebar. */
const read = (key: string): string | null => {
  try {
    return window.localStorage.getItem(key);
  } catch {
    return null;
  }
};

const write = (key: string, value: string | null): void => {
  try {
    if (value === null) window.localStorage.removeItem(key);
    else window.localStorage.setItem(key, value);
  } catch {
    // Nothing to keep it in: the choice lasts as long as the page.
  }
};

const keptScheme = (): MantineColorScheme => {
  const value = read(SCHEME_KEY);
  return SCHEME_CHOICES.find(choice => choice.value === value)?.value ?? DEFAULT_SCHEME;
};

let onSchemeStorage: ((event: StorageEvent) => void) | undefined;
let showScheme: ((scheme: MantineColorScheme) => void) | undefined;

/**
 * How Mantine keeps a chosen theme. The one the editor opens in is the absence of a choice, so it is kept as nothing.
 * Mantine's own manager would keep the word, would not hear another tab take a choice back, and throws when it clears a
 * storage that is blocked.
 */
export const schemeManager: MantineColorSchemeManager = {
  get: keptScheme,
  set: scheme => write(SCHEME_KEY, scheme === DEFAULT_SCHEME ? null : scheme),
  clear: () => write(SCHEME_KEY, null),
  subscribe: onUpdate => {
    showScheme = onUpdate;
    onSchemeStorage = event => {
      if (event.key === SCHEME_KEY || event.key === null) onUpdate(keptScheme());
    };
    window.addEventListener('storage', onSchemeStorage);
  },
  unsubscribe: () => {
    if (onSchemeStorage) window.removeEventListener('storage', onSchemeStorage);
    showScheme = undefined;
  },
};

/** Shows a theme and keeps it, for a command. A component asks Mantine, which comes to the same. */
export const setScheme = (scheme: MantineColorScheme): void => {
  schemeManager.set(scheme);
  showScheme?.(scheme);
};

/** Mantine writes on `<html>` which of the two it shows. */
const SCHEME_ATTRIBUTE = 'data-mantine-color-scheme';

/** Whether this theme is the one that is chosen now. Where nothing can be kept, what is shown says that another one is. */
export const isSchemeChosen = (scheme: MantineColorScheme): boolean =>
  keptScheme() === scheme && (scheme === 'auto' || document.documentElement.getAttribute(SCHEME_ATTRIBUTE) === scheme);

/** The transparency level this browser keeps. */
export const readGlass = (): GlassLevel => {
  const value = read(GLASS_KEY);
  return isGlassLevel(value) ? value : 'full';
};

/** The transparency level the page shows now. */
export const glassShown = (): GlassLevel => {
  const value = document.documentElement.getAttribute(GLASS_ATTRIBUTE);
  return isGlassLevel(value) ? value : 'full';
};

/** Whether this browser keeps the sidebar folded to its rail. */
export const readSidebarRail = (): boolean => read(SIDEBAR_KEY) === RAIL;

/** Whether the page shows the sidebar folded now. */
export const sidebarRailShown = (): boolean => document.documentElement.getAttribute(SIDEBAR_ATTRIBUTE) === RAIL;

const listeners = new Set<() => void>();

const notify = (): void => listeners.forEach(listener => listener());

const showGlass = (level: GlassLevel): void => {
  if (level === 'full') document.documentElement.removeAttribute(GLASS_ATTRIBUTE);
  else document.documentElement.setAttribute(GLASS_ATTRIBUTE, level);
};

const showSidebarRail = (rail: boolean): void => {
  if (rail) document.documentElement.setAttribute(SIDEBAR_ATTRIBUTE, RAIL);
  else document.documentElement.removeAttribute(SIDEBAR_ATTRIBUTE);
};

/** Shows a transparency level and keeps it for this browser's next visit. Full is the default, so it keeps nothing. */
export const setGlass = (level: GlassLevel): void => {
  write(GLASS_KEY, level === 'full' ? null : level);
  showGlass(level);
  notify();
};

/** Folds the sidebar to its rail or opens it, and keeps the choice. */
export const setSidebarRail = (rail: boolean): void => {
  write(SIDEBAR_KEY, rail ? RAIL : null);
  showSidebarRail(rail);
  notify();
};

/**
 * Shows what this browser keeps. For the theme's provider when it mounts: in development React's second mount resets
 * `<html>` to the attributes it renders, clearing what the head script set, and a choice made in another tab arrives
 * through storage.
 */
export const applyAppearance = (): void => {
  showGlass(readGlass());
  showSidebarRail(readSidebarRail());
  notify();
};

const onStorage = (event: StorageEvent): void => {
  // `null` is `localStorage.clear()`.
  if (event.key === GLASS_KEY || event.key === SIDEBAR_KEY || event.key === null) applyAppearance();
};

/**
 * For `useSyncExternalStore`. A choice made in another tab reaches this one through the `storage` event, which one
 * listener hears for every subscriber.
 */
export const subscribeAppearance = (listener: () => void): (() => void) => {
  if (listeners.size === 0) window.addEventListener('storage', onStorage);
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
    if (listeners.size === 0) window.removeEventListener('storage', onStorage);
  };
};
