//////////////////////////////////////////////////////////////////////////////////??DOMAIN
import { EngineNotStarted, type Engine, type StartEngine, type Watched } from '../domain/engine';
import { ENGINE_PATH } from '../domain/engineFiles';
import { levelBox } from '../domain/drawn';
import { modelsFor } from '../domain/languages';
import type { Picture, Quarter, SeenLine } from '../domain/picture';
////////////////////////////////////////////////////////////////////////////////////////??

// Tesseract, in a worker of its own. tesseract.js brings the worker and a library that talks to it from the page. The
// library is not used: it waits for ever for a file that does not come, has nothing to end it by until it has started, and
// knows the address of a public CDN to fall back to. What it would say to the worker is said here.

/** What the page is drawn at. The engine is told, because it takes a letter's size for a hint of what it is. */
export const READING_DPI = 250;

/** How long the worker may take once it has its files. It says nothing when it cannot start. */
const START_MS = 60_000;

interface Box {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}

/** What the worker answers with, as far as it is used. */
interface Recognised {
  blocks: { paragraphs: { lines: { baseline: Box; words: { text: string; confidence: number; bbox: Box }[] }[] }[] }[] | null;
}

type Answer = { jobId: string; data: unknown } & ({ status: 'resolve' | 'reject' } | { status: 'progress'; data: { status?: string; progress?: number } });

/** Grey values with a header that says how many: the plainest kind of picture there is, and one that the engine takes. */
const asPgm = ({ width, height, grey }: Picture): Uint8Array<ArrayBuffer> => {
  const header = new TextEncoder().encode(`P5\n${width} ${height}\n255\n`);
  const file = new Uint8Array(header.length + grey.length);
  file.set(header);
  file.set(grey, header.length);
  return file;
};

/** Which way a line runs. The engine reads lines that lie on their side as well, and says so by where they begin and end. */
const turnOf = ({ x0, y0, x1, y1 }: Box): Quarter => {
  const quarters = Math.round(Math.atan2(y1 - y0, x1 - x0) / (Math.PI / 2));
  return (((quarters + 4) % 4) * 90) as Quarter;
};

const linesOf = ({ blocks }: Recognised, picture: Picture): SeenLine[] =>
  (blocks ?? []).flatMap(({ paragraphs }) =>
    paragraphs.flatMap(({ lines }) =>
      lines.flatMap(({ baseline, words }, i): SeenLine[] => {
        const turn = turnOf(baseline);
        const level = ({ x0, y0, x1, y1 }: Box) => levelBox({ left: x0, top: y0, right: x1, bottom: y1 }, picture, turn);
        const seen = words.flatMap(({ text: said, confidence, bbox }) => {
          const text = said.replace(/\s+/gu, '');
          return text ? [{ text, ...level(bbox), sure: confidence }] : [];
        });
        const { top, bottom } = level(baseline);
        return seen.length ? [{ words: seen, turn, baseline: (top + bottom) / 2, opens: i === 0 }] : [];
      }),
    ),
  );

const NOT_LOADED = 'What reads the text could not be loaded. Check your connection, then try again.';
const NOT_STARTED = 'What reads the text did not start in this browser. Close other tabs or update the browser, then try again.';

const STOPPED = 'The engine has stopped.';

/** The bytes of one of the engine's files. */
const load = async (name: string, signal: AbortSignal): Promise<ArrayBuffer> => {
  try {
    const answer = await fetch(`${ENGINE_PATH}/${name}`, { signal });
    if (!answer.ok) throw new Error(`${name}: ${answer.status}`);
    return await answer.arrayBuffer();
  } catch (error) {
    signal.throwIfAborted();
    throw new EngineNotStarted(NOT_LOADED, { cause: error });
  }
};

type Ask = <T>(action: string, payload: object, watched: Watched, transfer?: Transferable[]) => Promise<T>;

/** Puts one question after the other to the worker. When it breaks, whoever waits for an answer hears of it. */
const conversation = (worker: Worker): Ask => {
  let asked = 0;
  let isBroken = false;
  return (action, payload, { onProgress, signal }, transfer = []) =>
    new Promise((resolve, reject) => {
      if (isBroken || signal.aborted) return reject(signal.reason ?? new Error(STOPPED));
      const jobId = String((asked += 1));
      const listening = new AbortController();
      const settle = (finish: () => void): void => {
        listening.abort();
        finish();
      };
      const answered = ({ data: { jobId: answers, status, data } }: MessageEvent<Answer>): void => {
        if (status === 'progress') {
          if (data.status === 'recognizing text') onProgress(data.progress ?? 0);
        } else if (answers === jobId) settle(() => (status === 'resolve' ? resolve(data as never) : reject(new Error(String(data)))));
      };
      const broke = (event: Event): void => {
        isBroken = true;
        settle(() => reject(new Error('message' in event ? String(event.message) : STOPPED)));
      };
      signal.addEventListener('abort', () => settle(() => reject(signal.reason)), { signal: listening.signal });
      worker.addEventListener('message', answered as EventListener, { signal: listening.signal });
      worker.addEventListener('error', broke, { signal: listening.signal });
      worker.addEventListener('messageerror', broke, { signal: listening.signal });
      worker.postMessage({ workerId: 'reader', jobId, action, payload }, transfer);
      return undefined;
    });
};

export const startEngine: StartEngine = async (language, signal) => {
  // Asked for here first, because the worker cannot say that one of them did not come. It finds the first again in the
  // browser's cache, and is handed the rest.
  const models = modelsFor(language);
  const [, ...trained] = await Promise.all(
    ['tesseract-core-simd-lstm.wasm', ...models.map(model => `${model}.traineddata.gz`)].map(name => load(name, signal)),
  );

  const worker = new Worker(`${ENGINE_PATH}/worker.js`);
  const ask = conversation(worker);
  const starting = new AbortController();
  const late = setTimeout(() => starting.abort(new Error('It did not start in time.')), START_MS);
  signal.addEventListener('abort', () => starting.abort(signal.reason), { signal: starting.signal });
  const started: Watched = { onProgress: () => undefined, signal: starting.signal };
  try {
    await ask('load', { options: { lstmOnly: true, corePath: `${ENGINE_PATH}/core.js`, logging: false } }, started);
    // Nothing is stored: the browser's own cache keeps the file, as it does every other.
    const options = { langPath: ENGINE_PATH, cacheMethod: 'none', gzip: true, lstmOnly: true };
    await ask('loadLanguage', { langs: models.map((code, i) => ({ code, data: new Uint8Array(trained[i]) })), options }, started, trained);
    await ask('initialize', { langs: models.join('+'), oem: 1, config: {} }, started);
    // A page may have columns and pictures. Left to itself the engine takes it for one block of text.
    await ask('setParameters', { params: { tessedit_pageseg_mode: '3', user_defined_dpi: String(READING_DPI) } }, started);
  } catch (error) {
    worker.terminate();
    signal.throwIfAborted();
    throw new EngineNotStarted(NOT_STARTED, { cause: error });
  } finally {
    clearTimeout(late);
  }

  return {
    read: async (picture, watched) => {
      const image = asPgm(picture);
      return linesOf(await ask<Recognised>('recognize', { image, options: {}, output: { blocks: true, text: false } }, watched, [image.buffer]), picture);
    },
    end: () => worker.terminate(),
  } satisfies Engine;
};
