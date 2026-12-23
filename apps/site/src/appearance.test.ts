////////////////////////////////////////////////////////////////////////////////??PACKAGES
import { NEUTRALS } from '@pdf-editor/tokens';
////////////////////////////////////////////////////////////////////////////////////??TEST
import * as editors from '../../client/src/theme/appearance';
////////////////////////////////////////////////////////////////////////////////////?UTILS
import { appearanceScript, GLASS_KEY, setTheme, showAppearance, subscribeAppearance, THEME_KEY, themeShown, THEMES } from './appearance';
////////////////////////////////////////////////////////////////////////////////////////??

const html = document.documentElement;
const shown = () => [html.getAttribute('data-theme'), html.getAttribute('data-glass')];
/** What the script in `<head>` does with what a browser keeps. */
const firstPaint = (kept: Record<string, string>) => {
  for (const [key, value] of Object.entries(kept)) window.localStorage.setItem(key, value);
  new Function(appearanceScript)();
  return shown();
};

/** A device whose dark mode can be switched. */
const device = (isDark = false) => {
  const listeners = new Set<() => void>();
  const query = {
    matches: isDark,
    addEventListener: (_: string, listener: () => void) => listeners.add(listener),
    removeEventListener: (_: string, listener: () => void) => listeners.delete(listener),
  };
  vi.stubGlobal('matchMedia', () => query);
  return {
    listeners,
    goDark: () => {
      query.matches = true;
      listeners.forEach(listener => listener());
    },
  };
};

const bar = () => document.querySelector('meta[name="theme-color"]')?.getAttribute('content');

beforeEach(() => {
  device();
  document.head.innerHTML = '<meta name="theme-color" content="none">';
});

afterEach(() => {
  html.removeAttribute('data-theme');
  html.removeAttribute('data-glass');
});

it('the choices are the editor’s, under the editor’s keys', () => {
  expect([THEME_KEY, GLASS_KEY]).toEqual([editors.SCHEME_KEY, editors.GLASS_KEY]);
  expect(THEMES).toEqual(editors.SCHEME_CHOICES.map(({ value }) => value));
  expect(THEMES[0]).toBe(editors.DEFAULT_SCHEME);
});

describe('before the first paint', () => {
  it('shows what this browser keeps', () => {
    expect(firstPaint({})).toEqual([null, null]);
    expect(firstPaint({ [THEME_KEY]: 'dark', [GLASS_KEY]: 'reduced' })).toEqual(['dark', 'reduced']);
    expect(firstPaint({ [THEME_KEY]: 'auto', [GLASS_KEY]: 'off' })).toEqual(['auto', 'off']);
  });

  it('never writes anything into the page that is no choice', () => {
    expect(firstPaint({ [THEME_KEY]: '"><script>', [GLASS_KEY]: 'full' })).toEqual([null, null]);
  });

  it('shows the defaults where storage is blocked', () => {
    vi.stubGlobal('localStorage', undefined);
    expect(() => new Function(appearanceScript)()).not.toThrow();
    showAppearance();
    expect(shown()).toEqual([null, null]);
  });
});

describe('choosing a theme', () => {
  it('shows it, keeps it for the editor and the next visit, and colours the browser’s bar', () => {
    setTheme('dark');
    expect([themeShown(), window.localStorage.getItem(THEME_KEY), bar()]).toEqual(['dark', 'dark', NEUTRALS.dark.ground]);
    setTheme('auto');
    expect([themeShown(), window.localStorage.getItem(THEME_KEY), bar()]).toEqual(['auto', 'auto', NEUTRALS.light.ground]);
  });

  it('keeps light as nothing, because that is what the product opens in', () => {
    setTheme('dark');
    setTheme('light');
    expect([themeShown(), window.localStorage.getItem(THEME_KEY), html.hasAttribute('data-theme')]).toEqual(['light', null, false]);
  });

  it('lasts as long as the page where storage is blocked', () => {
    vi.stubGlobal('localStorage', undefined);
    setTheme('dark');
    expect(themeShown()).toBe('dark');
  });
});

describe('while somebody listens', () => {
  it('follows another tab, whose theme or glass changed or whose storage was cleared', () => {
    const listener = vi.fn();
    const stop = subscribeAppearance(listener);
    window.localStorage.setItem(THEME_KEY, 'dark');
    window.localStorage.setItem(GLASS_KEY, 'off');
    window.dispatchEvent(new StorageEvent('storage', { key: 'something-else' }));
    expect(listener).not.toHaveBeenCalled();
    window.dispatchEvent(new StorageEvent('storage', { key: THEME_KEY }));
    expect(shown()).toEqual(['dark', 'off']);
    window.localStorage.clear();
    window.dispatchEvent(new StorageEvent('storage', { key: null }));
    expect(shown()).toEqual([null, null]);
    expect(listener).toHaveBeenCalledTimes(2);
    stop();
  });

  it('follows the device into the dark', () => {
    const { goDark } = device();
    const stop = subscribeAppearance(vi.fn());
    setTheme('auto');
    expect(bar()).toBe(NEUTRALS.light.ground);
    goDark();
    expect(bar()).toBe(NEUTRALS.dark.ground);
    stop();
  });

  it('stops with the last of them', () => {
    const { listeners } = device();
    const stops = [subscribeAppearance(vi.fn()), subscribeAppearance(vi.fn())];
    expect(listeners.size).toBe(1);
    stops[0]?.();
    expect(listeners.size).toBe(1);
    stops[1]?.();
    expect(listeners.size).toBe(0);
    window.localStorage.setItem(THEME_KEY, 'dark');
    window.dispatchEvent(new StorageEvent('storage', { key: THEME_KEY }));
    expect(themeShown()).toBe('light');
  });
});
