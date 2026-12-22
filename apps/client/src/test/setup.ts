////////////////////////////////////////////////////////////////////////////////??PACKAGES
import '@testing-library/jest-dom/vitest';
import { cleanup } from '@testing-library/react';
////////////////////////////////////////////////////////////////////////////////////////??

/** Only the tests of what is on the screen have a page. */
const inBrowser = typeof window !== 'undefined';

afterEach(() => {
  cleanup();
  if (inBrowser) {
    localStorage.clear();
    sessionStorage.clear();
  }
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  vi.useRealTimers();
});

/** jsdom lays nothing out, so nothing ever changes its size or comes into view. */
class NothingToObserve {
  observe(): void {}
  unobserve(): void {}
  disconnect(): void {}
  takeRecords(): [] {
    return [];
  }
}
if (inBrowser) {
  /**
   * Node 26 has Web Storage of its own, which hides jsdom's and is undefined without `--localstorage-file`. The page gets
   * jsdom's, as a browser's page has its own.
   */
  const { window: page } = (globalThis as unknown as { jsdom: { window: Window } }).jsdom;
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, enumerable: true, value: page.localStorage });
  Object.defineProperty(globalThis, 'sessionStorage', { configurable: true, enumerable: true, value: page.sessionStorage });

  window.ResizeObserver ??= NothingToObserve;
  window.IntersectionObserver ??= NothingToObserve as unknown as typeof IntersectionObserver;
  Element.prototype.scrollIntoView ??= () => undefined;
  // Nor does it draw. Code that asks for a canvas to draw on is told that there is none.
  HTMLCanvasElement.prototype.getContext = () => null;
}
