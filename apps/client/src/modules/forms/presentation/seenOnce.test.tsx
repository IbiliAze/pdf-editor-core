////////////////////////////////////////////////////////////////////////////////??PACKAGES
import { createCanvas, loadImage } from '@napi-rs/canvas';
import fontkit from '@pdf-lib/fontkit';
import { act, cleanup, screen, waitFor } from '@testing-library/react';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { PDFDocument } from 'pdf-lib';
////////////////////////////////////////////////////////////////////////////////////??TEST
import { freshEditor } from '../../../test/editor';
import { canvasOf, fileOf, installEngine } from '../../../test/engine';
import { renderApp } from '../../../test/harness';
////////////////////////////////////////////////////////////////////////////////??CONTEXTS
import { looksOf, openDocument, useDocument } from '../../document';
import { editor } from '../../workspace';
import Thumbnail, { clearThumbnailCache } from '../../pages/presentation/Thumbnail';
import PageView from '../../workspace/presentation/PageView';
import { pictureOf } from '../../library/infrastructure/pagePicture';
////////////////////////////////////////////////////////////////////////////////////////??

/** Where the fields of the form are on their page, which is 400 by 300 and shown at that size. */
const NAME = { x: 40, y: 60, w: 200, h: 80 };
const TICK = { x: 280, y: 60, w: 60, h: 60 };
/** pdf.js draws a line around a field that it draws anew. What is inside it is looked at. */
const EDGE = 14;

const openForm = async (): Promise<void> => {
  const doc = await PDFDocument.create();
  doc.registerFontkit(fontkit);
  // A font that comes with the file, because there is no Helvetica without a browser.
  const font = await doc.embedFont(Uint8Array.from(readFileSync(join(__dirname, '../../../../public/fonts/arimo-regular.ttf'))));
  const page = doc.addPage([400, 300]);
  const form = doc.getForm();
  const name = form.createTextField('name');
  name.setText('MMMMMMMM');
  const place = ({ x, y, w, h }: typeof NAME) => ({ x, y: 300 - y - h, width: w, height: h, borderWidth: 0 });
  name.addToPage(page, { ...place(NAME), font });
  const tick = form.createCheckBox('news');
  tick.addToPage(page, place(TICK));
  tick.check();
  await openDocument.get().openFile(fileOf(await doc.save({ updateFieldAppearances: false })));
  await openDocument.get().ensureAllPageText();
};

/** How dark a box of a picture is, from 0 for white paper. */
const ink = (
  context: { getImageData: (x: number, y: number, w: number, h: number) => { data: ArrayLike<number> } },
  { x, y, w, h }: typeof NAME,
  scale = 1,
): number => {
  const box = [x + EDGE, y + EDGE, w - EDGE * 2, h - EDGE * 2].map(n => Math.round(n * scale)) as [number, number, number, number];
  const { data } = context.getImageData(...box);
  let dark = 0;
  for (let i = 0; i < data.length; i += 4) dark += 255 - (data[i] + data[i + 1] + data[i + 2]) / 3;
  return Math.round(dark / (data.length / 4));
};

const FirstPage = () => {
  const page = useDocument(s => s.pages[0]);
  return <PageView page={page} index={0} />;
};

beforeEach(async () => {
  freshEditor();
  clearThumbnailCache();
  installEngine();
  await openForm();
});

describe('an answer that the file has already', () => {
  /** The page on the desk. The browser draws in the canvas that lies there, so that has to be one that can be drawn in. */
  const desk = () => {
    const make = (tag: string) => Document.prototype.createElement.call(document, tag);
    vi.mocked(document.createElement).mockImplementation(((tag: string) =>
      tag === 'canvas' && document.querySelector('canvas') ? canvasOf(1, 1) : make(tag)) as typeof document.createElement);
    const drawn = canvasOf(400, 300);
    const { container } = renderApp(<FirstPage />);
    const canvas = container.querySelector('canvas')!;
    canvas.getContext = (() => drawn.getContext('2d')) as never;
    return { of: (box: typeof NAME) => ink(drawn.getContext('2d') as never, box) };
  };

  it('is in the field to be filled in, and is not drawn under it as well', async () => {
    const page = desk();
    expect(screen.getByRole('textbox')).toHaveValue('MMMMMMMM');
    // The page itself is drawn: what is white was painted white.
    await waitFor(() => expect(page.of({ x: 0, y: 0, w: 40, h: 40 })).toBe(0));
    await new Promise(done => setTimeout(done, 150));
    expect([page.of(NAME), page.of(TICK)]).toEqual([0, 0]);
  });

  it('is drawn on the page when the fields are not shown, as it is now', async () => {
    editor.set({ showFields: false });
    const page = desk();
    expect(screen.queryByRole('textbox')).toBeNull();
    await waitFor(() => expect(page.of(NAME)).toBeGreaterThan(5));
    expect(page.of(TICK)).toBeGreaterThan(5);
    act(() => {
      openDocument.get().setFormValue('name', '');
      openDocument.get().setFormValue('news', false);
    });
    await waitFor(() => expect(page.of(NAME)).toBe(0));
    expect(page.of(TICK)).toBeLessThan(5);
  });

  it('is gone with its field when that is taken away', async () => {
    editor.set({ showFields: false });
    const page = desk();
    await waitFor(() => expect(page.of(NAME)).toBeGreaterThan(5));
    const [docId] = Object.keys(openDocument.get().sources);
    act(() => openDocument.get().setParts({ removedFields: { [docId]: ['name'] } }));
    await waitFor(() => expect(page.of(NAME)).toBe(0));
    expect(page.of(TICK)).toBeGreaterThan(5);
  });
});

describe('the small pictures of a page', () => {
  const inkOf = async (url: string | null | undefined, box: typeof NAME, scale: number): Promise<number> => {
    if (!url) return -1;
    const picture = createCanvas(400, 300);
    picture.getContext('2d').drawImage(await loadImage(url), 0, 0);
    return ink(picture.getContext('2d') as never, box, scale);
  };

  it('show an answer once, and the one that was typed when there is one', async () => {
    vi.stubGlobal(
      'IntersectionObserver',
      class {
        constructor(private readonly tell: (entries: { isIntersecting: boolean }[]) => void) {}
        observe(): void {
          this.tell([{ isIntersecting: true }]);
        }
        disconnect(): void {}
      },
    );
    const { container } = renderApp(<Thumbnail page={openDocument.get().pages[0]} />);
    const url = () => container.querySelector('img')?.src;
    await waitFor(async () => expect(await inkOf(url(), NAME, 150 / 400)).toBeGreaterThan(5));
    act(() => openDocument.get().setFormValue('name', ''));
    await waitFor(async () => expect(await inkOf(url(), NAME, 150 / 400)).toBe(0), { timeout: 3_000 });
    cleanup();
  });

  it('are the same in the list of documents', async () => {
    const [page] = openDocument.get().pages;
    const [{ pdfjs }] = Object.values(openDocument.get().sources);
    const state = () => openDocument.get();
    expect(await inkOf(await pictureOf(page, pdfjs, []), NAME, 96 / 400)).toBeGreaterThan(5);
    state().setFormValue('name', '');
    expect(await inkOf(await pictureOf(page, pdfjs, [], looksOf(page, state(), false)), NAME, 96 / 400)).toBeLessThan(2);
  });
});
