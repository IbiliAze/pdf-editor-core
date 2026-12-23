////////////////////////////////////////////////////////////////////////////////??PACKAGES
import '@testing-library/jest-dom/vitest';
import { cleanup } from '@testing-library/react';
////////////////////////////////////////////////////////////////////////////////////////??

// Next's compiler reads a font's file; here its class is its variable's name.
vi.mock('next/font/local', () => ({ default: ({ variable }: { variable: string }) => ({ variable: `font${variable}` }) }));

/** Only a test of what is on the screen has a page. */
const inBrowser = typeof window !== 'undefined';

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.useRealTimers();
  if (!inBrowser) return;
  window.localStorage.clear();
  window.sessionStorage.clear();
});

if (inBrowser) {
  // Node 26 has Web Storage of its own, which hides jsdom's and is undefined without `--localstorage-file`. The page gets
  // jsdom's, as a browser's page has its own.
  const { window: page } = (globalThis as unknown as { jsdom: { window: Window } }).jsdom;
  for (const name of ['localStorage', 'sessionStorage'] as const)
    Object.defineProperty(globalThis, name, { configurable: true, enumerable: true, value: page[name] });
}
