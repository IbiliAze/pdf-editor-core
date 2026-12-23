////////////////////////////////////////////////////////////////////////////////??PACKAGES
import { useMantineColorScheme } from '@mantine/core';
import { act } from '@testing-library/react';
import { createElement } from 'react';
////////////////////////////////////////////////////////////////////////////////////??TEST
import { renderApp } from '../test/harness';
////////////////////////////////////////////////////////////////////////////////////?THEME
import {
  GLASS_ATTRIBUTE,
  GLASS_KEY,
  SCHEME_KEY,
  SIDEBAR_ATTRIBUTE,
  SIDEBAR_KEY,
  appearanceScript,
  applyAppearance,
  glassShown,
  isSchemeChosen,
  readGlass,
  readSidebarRail,
  setGlass,
  setScheme,
  setSidebarRail,
  sidebarRailShown,
  subscribeAppearance,
} from './appearance';
////////////////////////////////////////////////////////////////////////////////////////??

const root = document.documentElement;

/** jsdom's Storage, which the page's `localStorage` is an instance of (Node 26 has a `Storage` of its own). */
const storagePrototype = (): Storage => Object.getPrototypeOf(window.localStorage) as Storage;

/** The head script, run as the browser runs it: a string, before the body. */
const runHeadScript = () => new Function(appearanceScript)();

beforeEach(() => {
  localStorage.clear();
  root.removeAttribute(GLASS_ATTRIBUTE);
  root.removeAttribute(SIDEBAR_ATTRIBUTE);
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe('the head script', () => {
  it('shows the kept transparency level and the folded sidebar before the first paint', () => {
    localStorage.setItem(GLASS_KEY, 'reduced');
    localStorage.setItem(SIDEBAR_KEY, 'rail');
    runHeadScript();

    expect(root.getAttribute(GLASS_ATTRIBUTE)).toBe('reduced');
    expect(root.getAttribute(SIDEBAR_ATTRIBUTE)).toBe('rail');
  });

  it('shows Off too, and nothing at all for Full glass and an open sidebar', () => {
    localStorage.setItem(GLASS_KEY, 'off');
    runHeadScript();
    expect(root.getAttribute(GLASS_ATTRIBUTE)).toBe('off');

    root.removeAttribute(GLASS_ATTRIBUTE);
    localStorage.setItem(GLASS_KEY, 'full');
    runHeadScript();
    expect(root.hasAttribute(GLASS_ATTRIBUTE)).toBe(false);
    expect(root.hasAttribute(SIDEBAR_ATTRIBUTE)).toBe(false);
  });

  it('ignores a value it does not know, so nothing in storage is ever written into the page', () => {
    localStorage.setItem(GLASS_KEY, '"><img src=x onerror=alert(1)>');
    localStorage.setItem(SIDEBAR_KEY, 'open wide');
    runHeadScript();

    expect(root.hasAttribute(GLASS_ATTRIBUTE)).toBe(false);
    expect(root.hasAttribute(SIDEBAR_ATTRIBUTE)).toBe(false);
  });

  it('survives a browser with no storage, keeping the defaults', () => {
    vi.spyOn(storagePrototype(), 'getItem').mockImplementation(() => {
      throw new Error('storage is blocked');
    });

    expect(runHeadScript).not.toThrow();
    expect(root.hasAttribute(GLASS_ATTRIBUTE)).toBe(false);
  });
});

describe('choosing', () => {
  it('keeps Reduced and Off for the next visit, and keeps nothing for Full', () => {
    setGlass('off');
    expect(localStorage.getItem(GLASS_KEY)).toBe('off');
    expect(glassShown()).toBe('off');

    setGlass('reduced');
    expect(readGlass()).toBe('reduced');
    expect(root.getAttribute(GLASS_ATTRIBUTE)).toBe('reduced');

    setGlass('full');
    expect(localStorage.getItem(GLASS_KEY)).toBeNull();
    expect(root.hasAttribute(GLASS_ATTRIBUTE)).toBe(false);
    expect(glassShown()).toBe('full');
  });

  it('folds the sidebar to its rail, and opens it again', () => {
    setSidebarRail(true);
    expect(readSidebarRail()).toBe(true);
    expect(sidebarRailShown()).toBe(true);

    setSidebarRail(false);
    expect(localStorage.getItem(SIDEBAR_KEY)).toBeNull();
    expect(sidebarRailShown()).toBe(false);
  });

  it('tells its subscribers of a change, and stops when they leave', () => {
    const listener = vi.fn();
    const unsubscribe = subscribeAppearance(listener);

    setGlass('off');
    setSidebarRail(true);
    expect(listener).toHaveBeenCalledTimes(2);

    unsubscribe();
    setGlass('full');
    expect(listener).toHaveBeenCalledTimes(2);
  });

  it('follows a choice made in another tab', () => {
    const listener = vi.fn();
    const unsubscribe = subscribeAppearance(listener);

    localStorage.setItem(GLASS_KEY, 'off');
    window.dispatchEvent(new StorageEvent('storage', { key: GLASS_KEY }));
    expect(glassShown()).toBe('off');
    expect(listener).toHaveBeenCalled();

    // Clearing storage elsewhere brings the defaults back.
    localStorage.clear();
    window.dispatchEvent(new StorageEvent('storage', { key: null }));
    expect(glassShown()).toBe('full');
    unsubscribe();
  });

  it('lasts as long as the page in a browser with no storage', () => {
    vi.spyOn(storagePrototype(), 'setItem').mockImplementation(() => {
      throw new Error('storage is full');
    });

    setGlass('off');
    expect(glassShown()).toBe('off');
    expect(readGlass()).toBe('full');
  });
});

describe('reading', () => {
  it('keeps the defaults when the storage refuses to be read', () => {
    localStorage.setItem(GLASS_KEY, 'off');
    localStorage.setItem(SIDEBAR_KEY, 'rail');
    vi.spyOn(storagePrototype(), 'getItem').mockImplementation(() => {
      throw new Error('access denied');
    });

    expect(readGlass()).toBe('full');
    expect(readSidebarRail()).toBe(false);
  });
});

describe('the theme', () => {
  it('shows the kept choices again when it mounts, as after React resets <html> in development', () => {
    localStorage.setItem(GLASS_KEY, 'reduced');
    localStorage.setItem(SIDEBAR_KEY, 'rail');

    renderApp(createElement('p', null, 'A page'));

    expect(root.getAttribute(GLASS_ATTRIBUTE)).toBe('reduced');
    expect(root.getAttribute(SIDEBAR_ATTRIBUTE)).toBe('rail');
  });

  it('shows what is kept, even after something removed it', () => {
    localStorage.setItem(GLASS_KEY, 'off');
    applyAppearance();
    root.removeAttribute(GLASS_ATTRIBUTE);
    applyAppearance();
    expect(glassShown()).toBe('off');
  });

  it('keeps a chosen theme where the cookies page says it is, and nothing before one is chosen', () => {
    let choose: (scheme: 'light' | 'dark') => void = () => undefined;
    const Probe = () => {
      choose = useMantineColorScheme().setColorScheme;
      return null;
    };
    renderApp(createElement(Probe));
    expect(localStorage).toHaveLength(0);

    act(() => choose('dark'));
    expect(Object.keys(localStorage)).toEqual([SCHEME_KEY]);
    expect(localStorage.getItem(SCHEME_KEY)).toBe('dark');
  });

  const shown = () => root.getAttribute('data-mantine-color-scheme');

  it('can be chosen by what is no component, and is shown, kept and known from then on', () => {
    renderApp(createElement('p', null, 'A page'));
    expect([isSchemeChosen('light'), isSchemeChosen('dark')]).toEqual([true, false]);
    act(() => setScheme('dark'));
    expect([shown(), localStorage.getItem(SCHEME_KEY)]).toEqual(['dark', 'dark']);
    expect([isSchemeChosen('light'), isSchemeChosen('dark')]).toEqual([false, true]);
    act(() => setScheme('auto'));
    expect([isSchemeChosen('light'), isSchemeChosen('dark'), isSchemeChosen('auto')]).toEqual([false, false, true]);
    act(() => setScheme('light'));
    expect([shown(), localStorage.getItem(SCHEME_KEY)]).toEqual(['light', null]);
  });

  it('can be chosen back where nothing can be kept', () => {
    renderApp(createElement('p', null, 'A page'));
    vi.spyOn(storagePrototype(), 'setItem').mockImplementation(() => {
      throw new Error('blocked');
    });
    act(() => setScheme('dark'));
    expect(shown()).toBe('dark');
    expect(isSchemeChosen('light')).toBe(false);
  });
});
