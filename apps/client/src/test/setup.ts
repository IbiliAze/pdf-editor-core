////////////////////////////////////////////////////////////////////////////////??PACKAGES
import '@testing-library/jest-dom/vitest';
import { notifications } from '@mantine/notifications';
import { cleanup } from '@testing-library/react';
////////////////////////////////////////////////////////////////////////////////////////??

/** Next's compiler turns a font into a class name; outside it there is only this. */
vi.mock('next/font/local', () => ({ default: ({ variable }: { variable: string }) => ({ variable: `font${variable}` }) }));

/** Only the tests of what is on the screen have a page. */
const inBrowser = typeof window !== 'undefined';

afterEach(() => {
  cleanup();
  notifications.clean();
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

  /** jsdom has neither, and what stands in for them forgets where the pointer is. */
  window.PointerEvent ??= class extends MouseEvent {
    readonly pointerId: number;
    readonly pointerType: string;
    constructor(type: string, init: PointerEventInit = {}) {
      super(type, init);
      this.pointerId = init.pointerId ?? 1;
      this.pointerType = init.pointerType ?? 'mouse';
    }
  } as unknown as typeof PointerEvent;
  /** jsdom's files can only be read the old way. */
  Blob.prototype.arrayBuffer ??= function read(this: Blob) {
    return new Promise<ArrayBuffer>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result as ArrayBuffer);
      reader.onerror = () => reject(reader.error as Error);
      reader.readAsArrayBuffer(this);
    });
  };
  window.DragEvent ??= class extends MouseEvent {} as unknown as typeof DragEvent;
  Element.prototype.setPointerCapture ??= () => undefined;

  window.ResizeObserver ??= NothingToObserve;
  window.IntersectionObserver ??= NothingToObserve as unknown as typeof IntersectionObserver;
  Element.prototype.scrollIntoView ??= () => undefined;
  Element.prototype.scrollTo ??= () => undefined;
  /** Mantine reads the colour scheme and the breakpoints through `matchMedia`. A test that is about a narrow window says so. */
  window.matchMedia ??= (query: string) =>
    ({
      matches: false,
      media: query,
      onchange: null,
      addListener: () => undefined,
      removeListener: () => undefined,
      addEventListener: () => undefined,
      removeEventListener: () => undefined,
      dispatchEvent: () => false,
    }) as MediaQueryList;
  // Nor does it draw. Code that asks for a canvas to draw on is told that there is none.
  HTMLCanvasElement.prototype.getContext = () => null;
}
