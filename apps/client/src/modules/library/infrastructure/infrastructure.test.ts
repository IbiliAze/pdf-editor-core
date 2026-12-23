////////////////////////////////////////////////////////////////////////////////////??TEST
import { blankPages } from '../../../test/editor';
import { installEngine, openWritten } from '../../../test/engine';
import { freshEditor } from '../../../test/editor';
////////////////////////////////////////////////////////////////////////////////??CONTEXTS
import { openDocument } from '../../document';
////////////////////////////////////////////////////////////////////////////////////?INFRA
import { chooseKeeping, isKeepingChosen } from './choice';
import { holdDocument, openDocuments } from './documentLock';
import { pictureOf } from './pagePicture';
import { listenToTabs, type TabNews } from './tabs';
////////////////////////////////////////////////////////////////////////////////////////??

describe('the choice to keep documents', () => {
  it('is on until it is turned off, and only that is written down', () => {
    const written = new Map<string, string>();
    vi.stubGlobal('localStorage', {
      getItem: (key: string) => written.get(key) ?? null,
      setItem: (key: string, value: string) => written.set(key, value),
      removeItem: (key: string) => written.delete(key),
    });
    expect(isKeepingChosen()).toBe(true);
    chooseKeeping(false);
    expect(isKeepingChosen()).toBe(false);
    expect([...written]).toEqual([['em-pdf-keep-documents', 'off']]);
    chooseKeeping(true);
    expect(isKeepingChosen()).toBe(true);
    expect(written.size).toBe(0);
  });

  it('holds for as long as the page where the browser writes nothing down', () => {
    const refuse = () => {
      throw new DOMException('No.', 'SecurityError');
    };
    vi.stubGlobal('localStorage', { getItem: refuse, setItem: refuse, removeItem: refuse });
    expect(isKeepingChosen()).toBe(true);
    chooseKeeping(false);
    expect(isKeepingChosen()).toBe(false);
    chooseKeeping(true);
    expect(isKeepingChosen()).toBe(true);
  });
});

describe('the hold on a document', () => {
  it('is for one at a time, and is given back', async () => {
    const release = await holdDocument('a');
    expect(await holdDocument('a')).toBeNull();
    expect([...(await openDocuments())]).toEqual(['a']);
    release?.();
    await vi.waitFor(async () => expect((await openDocuments()).size).toBe(0));
    (await holdDocument('a'))?.();
  });

  it('is in nobody’s way where there are no locks', async () => {
    vi.stubGlobal('navigator', {});
    expect(await holdDocument('a')).toBeTypeOf('function');
    expect(await holdDocument('a')).toBeTypeOf('function');
    expect((await openDocuments()).size).toBe(0);
  });
});

describe('the other tabs', () => {
  it('hear what one of them did, and it does not hear itself', async () => {
    const heard: [string, TabNews][] = [];
    const one = listenToTabs(news => heard.push(['one', news]));
    const two = listenToTabs(news => heard.push(['two', news]));
    one.tell({ removed: ['a'] });
    await vi.waitFor(() => expect(heard).toEqual([['two', { removed: ['a'] }]]));
    one.close();
    two.close();
  });

  it('are not there where the browser cannot reach them', () => {
    vi.stubGlobal('BroadcastChannel', undefined);
    const tabs = listenToTabs(vi.fn());
    expect(() => tabs.tell({})).not.toThrow();
    tabs.close();
  });
});

describe('the picture of a page', () => {
  const [blank] = blankPages(1);
  beforeEach(() => {
    installEngine();
    freshEditor();
  });

  it('is of the page as it is turned, and small', async () => {
    await openWritten([{ lines: [['Quarterly report', 40, 200, 40]] }]);
    const { pages, sources } = openDocument.get();
    const canvases: { width: number; height: number }[] = [];
    const create = document.createElement.bind(document);
    vi.spyOn(document, 'createElement').mockImplementation((tag: string) => {
      const canvas = create(tag);
      canvases.push(canvas as HTMLCanvasElement);
      return canvas;
    });
    const page = { ...pages[0], width: 400, height: 300 };
    const [source] = Object.values(sources);
    expect(await pictureOf(page, source.pdfjs, [])).toMatch(/^data:image\/jpeg;base64,/);
    expect(canvases[0]).toMatchObject({ width: 96, height: 72 });
    expect(await pictureOf(page, source.pdfjs, [])).not.toBe(await pictureOf(blank, undefined, []));
  });

  it('is of what is shown of a page that was cropped, black where that was marked', async () => {
    await openWritten([{ lines: [['Quarterly report', 40, 200, 40]] }]);
    const { pages, sources } = openDocument.get();
    const [source] = Object.values(sources);
    const canvases: HTMLCanvasElement[] = [];
    const create = document.createElement.bind(document);
    vi.spyOn(document, 'createElement').mockImplementation((tag: string) => {
      const canvas = create(tag);
      canvases.push(canvas as HTMLCanvasElement);
      return canvas;
    });
    const crop = { x: 200, y: 0, w: 96, h: 64 };
    expect(await pictureOf({ ...pages[0], crop }, source.pdfjs, [{ x: 210, y: 10, w: 20, h: 20 }])).toMatch(/^data:image/);
    expect(canvases[0]).toMatchObject({ width: 96, height: 64 });
    const dark = (x: number, y: number) => canvases[0].getContext('2d')!.getImageData(x, y, 1, 1).data[0] < 60;
    expect([dark(5, 5), dark(12, 12), dark(28, 28), dark(35, 12)]).toEqual([false, true, true, false]);
  });

  it('is left out when the page cannot be drawn', async () => {
    const page = { ...blank, source: { kind: 'pdf' as const, docId: 'src-1', pageIndex: 0 } };
    expect(await pictureOf(page, undefined, [])).toBeNull();
    expect(await pictureOf(page, { getPage: () => Promise.reject(new Error('It is closed.')) } as never, [])).toBeNull();
    vi.spyOn(document, 'createElement').mockReturnValue({ getContext: () => null } as never);
    expect(await pictureOf(blank, undefined, [])).toBeNull();
  });
});
