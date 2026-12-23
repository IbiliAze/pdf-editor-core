//////////////////////////////////////////////////////////////////////////////////??DOMAIN
import { ENGINE_PATH } from '../domain/engineFiles';
import { EngineNotStarted } from '../domain/engine';
////////////////////////////////////////////////////////////////////////////////////?INFRA
import { startEngine } from './engine';
////////////////////////////////////////////////////////////////////////////////////////??

interface Asked {
  jobId: string;
  action: string;
  payload: Record<string, unknown>;
}
type Reply = (asked: Asked, worker: FakeWorker) => void;

/** Every address that anything was asked for at. */
let addresses: string[];
let workers: FakeWorker[];
/** What the worker does with a question. `undefined` is an answer like that of one that works. */
let replies: Partial<Record<string, Reply>>;

class FakeWorker extends EventTarget {
  asked: Asked[] = [];
  isEnded = false;
  constructor(address: string) {
    super();
    addresses.push(address);
    workers.push(this);
  }
  postMessage(asked: Asked): void {
    this.asked.push(asked);
    (replies[asked.action] ?? answer({}))(asked, this);
  }
  terminate(): void {
    this.isEnded = true;
  }
  say(data: object): void {
    this.dispatchEvent(Object.assign(new Event('message'), { data }));
  }
}
const answer =
  (data: unknown, status = 'resolve'): Reply =>
  ({ jobId }, worker) =>
    queueMicrotask(() => worker.say({ jobId, status, data }));

const never = new AbortController().signal;
const PICTURE = { width: 300, height: 200, grey: new Uint8Array(300 * 200).fill(255) };
const read = async (lines: object[] | null, onProgress: (done: number) => void = () => undefined) => {
  replies.recognize = answer({ blocks: lines && [{ paragraphs: [{ lines }] }] });
  const engine = await startEngine('eng', never);
  return engine.read(PICTURE, { onProgress, signal: never });
};
const box = (x0: number, y0: number, x1: number, y1: number) => ({ x0, y0, x1, y1 });

beforeEach(() => {
  addresses = [];
  workers = [];
  replies = {};
  vi.stubGlobal('Worker', FakeWorker);
  vi.stubGlobal('fetch', async (address: string) => {
    addresses.push(address);
    return new Response(new Uint8Array([1, 2, 3]));
  });
});

describe('starting the engine', () => {
  it('asks for nothing but its own files, at the editor’s own server', async () => {
    await startEngine('pol', never);
    const [worker] = workers;
    expect(addresses.sort()).toEqual(
      ['eng.traineddata.gz', 'pol.traineddata.gz', 'tesseract-core-simd-lstm.wasm', 'worker.js'].map(name => `${ENGINE_PATH}/${name}`),
    );
    // And the worker is told of no other place, in anything that it is told.
    const told = worker.asked.flatMap(function addressesIn(value: unknown): string[] {
      if (typeof value === 'string') return /[/:]/.test(value) ? [value] : [];
      return value && typeof value === 'object' && !ArrayBuffer.isView(value) ? Object.values(value).flatMap(addressesIn) : [];
    });
    expect(told.length).toBeGreaterThan(0);
    for (const place of told) expect(place.startsWith(`${ENGINE_PATH}`)).toBe(true);
  });

  it('hands it the models, and says which there are and what the pages are drawn at', async () => {
    await startEngine('pol', never);
    const [load, language, initialize, parameters] = workers[0].asked;
    expect(load.payload).toEqual({ options: { lstmOnly: true, corePath: `${ENGINE_PATH}/core.js`, logging: false } });
    expect(language.payload.langs).toEqual(['pol', 'eng'].map(code => ({ code, data: new Uint8Array([1, 2, 3]) })));
    expect(language.payload.options).toMatchObject({ cacheMethod: 'none' });
    expect(initialize.payload).toMatchObject({ langs: 'pol+eng' });
    expect(parameters.payload).toEqual({ params: { tessedit_pageseg_mode: '3', user_defined_dpi: '250' } });
  });

  it('says what to do when a file does not come, and starts nothing', async () => {
    vi.stubGlobal('fetch', async () => new Response(null, { status: 404 }));
    await expect(startEngine('eng', never)).rejects.toThrow('could not be loaded. Check your connection, then try again.');
    await expect(startEngine('eng', never)).rejects.toBeInstanceOf(EngineNotStarted);
    vi.stubGlobal('fetch', () => Promise.reject(new TypeError('Failed to fetch')));
    await expect(startEngine('eng', never)).rejects.toBeInstanceOf(EngineNotStarted);
    expect(workers).toEqual([]);
  });

  it.each<[string, Reply]>([
    ['refuses', answer('no simd', 'reject')],
    ['breaks', (_, worker) => queueMicrotask(() => worker.dispatchEvent(Object.assign(new Event('error'), { message: 'out of memory' })))],
    ['answers what cannot be read', (_, worker) => queueMicrotask(() => worker.dispatchEvent(new Event('messageerror')))],
  ])('ends a worker that %s, and says what to do', async (_, reply) => {
    replies.initialize = reply;
    await expect(startEngine('eng', never)).rejects.toThrow('did not start in this browser');
    expect(workers[0].isEnded).toBe(true);
  });

  it('does not wait for ever for a worker that says nothing', async () => {
    vi.useFakeTimers();
    replies.load = () => undefined;
    const started = startEngine('eng', never);
    const failed = expect(started).rejects.toBeInstanceOf(EngineNotStarted);
    await vi.advanceTimersByTimeAsync(59_000);
    expect(workers[0].isEnded).toBe(false);
    await vi.advanceTimersByTimeAsync(2_000);
    await failed;
    expect(workers[0].isEnded).toBe(true);
  });

  it('ends at once when it is stopped, while the files come and while it starts', async () => {
    vi.stubGlobal(
      'fetch',
      (_: string, { signal }: RequestInit) => new Promise((_resolve, reject) => signal!.addEventListener('abort', () => reject(signal!.reason))),
    );
    const first = new AbortController();
    const loading = startEngine('eng', first.signal);
    first.abort('stopped');
    await expect(loading).rejects.toBe('stopped');

    vi.stubGlobal('fetch', async () => new Response(new Uint8Array(3)));
    replies.initialize = () => undefined;
    const second = new AbortController();
    const starting = startEngine('eng', second.signal);
    await vi.waitFor(() => expect(workers[0]?.asked.at(-1)?.action).toBe('initialize'));
    second.abort('stopped');
    await expect(starting).rejects.toBe('stopped');
    expect(workers[0].isEnded).toBe(true);
  });
});

describe('reading a picture', () => {
  it('hands over its greys as a file, and leaves the picture to whoever measures on it', async () => {
    await read([]);
    const { image, output } = workers[0].asked.at(-1)!.payload as { image: Uint8Array; output: object };
    expect(new TextDecoder().decode(image.subarray(0, 15))).toBe('P5\n300 200\n255\n');
    expect(image).toHaveLength(15 + 300 * 200);
    expect(output).toEqual({ blocks: true, text: false });
    expect(PICTURE.grey).toHaveLength(300 * 200);
  });

  it('gives the lines with their words, and which of them opens a paragraph', async () => {
    const words = (y: number) => [
      { text: 'heron ', confidence: 91, bbox: box(10, y, 60, y + 12) },
      { text: ' ', confidence: 40, bbox: box(62, y, 64, y + 12) },
    ];
    const lines = await read([
      { baseline: box(10, 30, 90, 32), words: words(20) },
      { baseline: box(10, 50, 90, 50), words: words(40) },
      { baseline: box(10, 70, 90, 70), words: [] },
    ]);
    expect(lines).toEqual([
      { turn: 0, baseline: 31, opens: true, words: [{ text: 'heron', left: 10, top: 20, right: 60, bottom: 32, sure: 91 }] },
      { turn: 0, baseline: 50, opens: false, words: [{ text: 'heron', left: 10, top: 40, right: 60, bottom: 52, sure: 91 }] },
    ]);
    expect(await read(null)).toEqual([]);
  });

  it('puts a line level that runs down the picture, or up, or stands on its head', async () => {
    const word = (bbox: object) => [{ text: 'heron', confidence: 91, bbox }];
    const lines = await read([
      { baseline: box(103, 40, 103, 90), words: word(box(100, 40, 112, 90)) },
      { baseline: box(109, 90, 109, 40), words: word(box(100, 40, 112, 90)) },
      { baseline: box(90, 53, 40, 53), words: word(box(40, 50, 90, 62)) },
    ]);
    expect(lines).toEqual([
      // The letters stand on what was 103 from the left, which is 197 from the right.
      { turn: 90, baseline: 197, opens: true, words: [{ text: 'heron', left: 40, top: 188, right: 90, bottom: 200, sure: 91 }] },
      { turn: 270, baseline: 109, opens: false, words: [{ text: 'heron', left: 110, top: 100, right: 160, bottom: 112, sure: 91 }] },
      { turn: 180, baseline: 147, opens: false, words: [{ text: 'heron', left: 210, top: 138, right: 260, bottom: 150, sure: 91 }] },
    ]);
  });

  it('tells how far it is, of the reading alone', async () => {
    const heard: number[] = [];
    const engine = await startEngine('eng', never);
    replies.recognize = ({ jobId }, worker) =>
      queueMicrotask(() => {
        worker.say({ jobId, status: 'progress', data: { status: 'loading', progress: 0.9 } });
        worker.say({ jobId, status: 'progress', data: { status: 'recognizing text', progress: 0.5 } });
        worker.say({ jobId, status: 'progress', data: { status: 'recognizing text' } });
        worker.say({ jobId: 'another', status: 'resolve', data: { blocks: null } });
        worker.say({ jobId, status: 'resolve', data: { blocks: [] } });
      });
    expect(await engine.read(PICTURE, { onProgress: done => heard.push(done), signal: never })).toEqual([]);
    expect(heard).toEqual([0.5, 0]);
  });

  it('is given up at once, and nothing is asked of an engine that broke', async () => {
    const engine = await startEngine('eng', never);
    const asked = new AbortController();
    replies.recognize = () => undefined;
    const reading = engine.read(PICTURE, { onProgress: () => undefined, signal: asked.signal });
    asked.abort('stopped');
    await expect(reading).rejects.toBe('stopped');

    replies.recognize = (_, worker) => queueMicrotask(() => worker.dispatchEvent(Object.assign(new Event('error'), { message: 'out of memory' })));
    const watched = { onProgress: () => undefined, signal: never };
    await expect(engine.read(PICTURE, watched)).rejects.toThrow('out of memory');
    const before = workers[0].asked.length;
    await expect(engine.read(PICTURE, watched)).rejects.toThrow('has stopped');
    expect(workers[0].asked).toHaveLength(before);
    engine.end();
    expect(workers[0].isEnded).toBe(true);
  });
});
