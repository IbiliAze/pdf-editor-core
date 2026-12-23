////////////////////////////////////////////////////////////////////////////////??PACKAGES
import { createCanvas, loadImage } from '@napi-rs/canvas';
import { act, render, waitFor } from '@testing-library/react';
import { PDFDocument, rgb } from 'pdf-lib';
import type { PDFDocumentProxy } from 'pdfjs-dist';
import type { MockInstance } from 'vitest';
////////////////////////////////////////////////////////////////////////////////////??TEST
import { blankPages, freshEditor } from '../../../test/editor';
import { fileOf, installEngine } from '../../../test/engine';
////////////////////////////////////////////////////////////////////////////////??CONTEXTS
import { openDocument, type Page } from '../../document';
//////////////////////////////////////////////////////////////////////////////??COMPONENTS
import Thumbnail, { clearThumbnailCache } from './Thumbnail';
////////////////////////////////////////////////////////////////////////////////////////??

/** What the list does as it is scrolled: says of each thumbnail whether it has come near. */
let scrollTo: (near: boolean) => void;
const watchTheList = () => {
  const watched = new Set<(entries: { isIntersecting: boolean }[]) => void>();
  scrollTo = isIntersecting => act(() => [...watched].forEach(tell => tell([{ isIntersecting }])));
  vi.stubGlobal(
    'IntersectionObserver',
    class {
      constructor(private readonly tell: (entries: { isIntersecting: boolean }[]) => void) {}
      observe(): void {
        watched.add(this.tell);
      }
      disconnect(): void {
        watched.delete(this.tell);
      }
    },
  );
};

const picture = (container: HTMLElement) => container.querySelector('img');
/** Asked for each time a page is drawn. */
let pageRead: MockInstance<PDFDocumentProxy['getPage']>;
const drawn = (): number => pageRead.mock.calls.length;

/** A page of a real document with a dark box in its corner, and a count of how often it is read to be drawn. */
const openLetter = async (more = 0): Promise<Page> => {
  const doc = await PDFDocument.create();
  doc.addPage([400, 300]).drawRectangle({ x: 20, y: 200, width: 100, height: 80, color: rgb(0.1, 0.1, 0.1) });
  for (let n = 0; n < more; n += 1) doc.addPage([400, 300]);
  await openDocument.get().openFile(fileOf(await doc.save()));
  const { sources, pages } = openDocument.get();
  pageRead = vi.spyOn(Object.values(sources)[0].pdfjs, 'getPage');
  return pages[0];
};

beforeEach(() => {
  freshEditor();
  clearThumbnailCache();
  installEngine();
  watchTheList();
});

describe('the small picture of a page', () => {
  it('is drawn when the page comes near, and not before', async () => {
    const page = await openLetter();
    const { container } = render(<Thumbnail page={page} />);
    scrollTo(false);
    expect(drawn()).toBe(0);
    expect(picture(container)).toBeNull();
    scrollTo(true);
    await waitFor(() => expect(picture(container)?.src).toMatch(/^data:image\/png;base64,/));
  });

  it('is drawn once, and is there at once the next time', async () => {
    const page = await openLetter();
    const first = render(<Thumbnail page={page} />);
    scrollTo(true);
    await waitFor(() => expect(picture(first.container)).not.toBeNull());
    first.unmount();
    const second = render(<Thumbnail page={page} />);
    expect(picture(second.container)).not.toBeNull();
    scrollTo(true);
    expect(drawn()).toBe(1);
  });

  it('is drawn again for a page that was turned, and that has the shape of it', async () => {
    const page = await openLetter();
    const { container, rerender } = render(<Thumbnail page={page} />);
    scrollTo(true);
    await waitFor(() => expect(picture(container)).not.toBeNull());
    const upright = picture(container)?.src;
    expect(picture(container)?.height).toBe(113);
    rerender(<Thumbnail page={{ ...page, rotation: 90, width: page.height, height: page.width }} />);
    await waitFor(() => expect(picture(container)?.src).not.toBe(upright));
    expect(picture(container)?.height).toBe(200);
  });

  it('is of what is shown of a page that was cropped, as wide as any other', async () => {
    const page = await openLetter();
    const { container, rerender } = render(<Thumbnail page={page} />);
    scrollTo(true);
    await waitFor(() => expect(picture(container)).not.toBeNull());
    const whole = picture(container)?.src;
    const colourAt = async (x: number, y: number) => {
      const seen = createCanvas(150, 200);
      seen.getContext('2d').drawImage(await loadImage(picture(container)?.src ?? ''), 0, 0);
      return [...seen.getContext('2d').getImageData(x, y, 1, 1).data].slice(0, 3);
    };
    // The box in the corner reaches from 20 to 120 across, and from 20 to 100 down.
    rerender(<Thumbnail page={{ ...page, crop: { x: 70, y: 60, w: 100, h: 80 } }} />);
    await waitFor(() => expect(picture(container)?.src).not.toBe(whole));
    expect(picture(container)?.height).toBe(120);
    expect(await colourAt(70, 55)).toEqual([26, 26, 26]);
    expect(await colourAt(80, 55)).toEqual([255, 255, 255]);
    expect(await colourAt(70, 65)).toEqual([255, 255, 255]);
    rerender(<Thumbnail page={{ ...page, crop: { x: 70, y: 60, w: 100, h: 90 } }} />);
    await waitFor(() => expect(picture(container)?.height).toBe(135));
  });

  it('leaves out one that nobody waits for any more', async () => {
    const page = await openLetter();
    const { unmount } = render(<Thumbnail page={page} />);
    scrollTo(true);
    unmount();
    await new Promise(done => setTimeout(done, 100));
    expect(drawn()).toBe(1);
    const { container } = render(<Thumbnail page={page} />);
    expect(picture(container)).toBeNull();
  });

  it('is plain paper for a blank page, for one without its file, and for one that cannot be drawn', async () => {
    const page = await openLetter();
    const blank = render(<Thumbnail page={blankPages(1)[0]} />);
    const lost = render(<Thumbnail page={{ ...page, source: { kind: 'pdf', docId: 'gone', pageIndex: 0 } } as Page} />);
    pageRead.mockRejectedValue(new Error('torn down'));
    const broken = render(<Thumbnail page={page} />);
    scrollTo(true);
    await waitFor(() => expect(drawn()).toBe(1));
    await act(async () => undefined);
    for (const { container } of [blank, lost, broken]) {
      expect(picture(container)).toBeNull();
      expect(container.firstElementChild).toHaveStyle({ width: '150px' });
    }
  });

  it('is plain paper where the browser has no room for another canvas', async () => {
    const page = await openLetter();
    const { container } = render(<Thumbnail page={page} />);
    const make = document.createElement.bind(document);
    vi.spyOn(document, 'createElement').mockImplementation(((tag: string) =>
      Object.assign(make(tag), tag === 'canvas' && { getContext: () => null })) as typeof make);
    scrollTo(true);
    await waitFor(() => expect(drawn()).toBe(1));
    await act(async () => undefined);
    expect(picture(container)).toBeNull();
  });

  it('is forgotten after some hundreds of others, so that a long document does not fill the memory', async () => {
    const first = await openLetter(301);
    const all = render(openDocument.get().pages.map(page => <Thumbnail key={page.id} page={page} />));
    scrollTo(true);
    await waitFor(() => expect(all.container.querySelectorAll('img')).toHaveLength(302), { timeout: 15_000 });
    all.unmount();
    expect(picture(render(<Thumbnail page={first} />).container)).toBeNull();
  });
});
