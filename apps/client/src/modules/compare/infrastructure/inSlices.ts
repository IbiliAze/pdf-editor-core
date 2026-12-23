////////////////////////////////////////////////////////////////////////////////??CONTEXTS
import { breathe } from '../../export';
////////////////////////////////////////////////////////////////////////////////////////??

/** The window waits no longer than this for its turn, so that it scrolls and answers while pages are compared. */
const SLICE_MS = 12;

/** Why work ended that nobody waits for any more. */
export class Stopped extends Error {
  constructor() {
    super('The comparison was closed.');
    this.name = 'Stopped';
  }
}

/** Does long work a little at a time. */
export const inSlices = async <T>(work: Generator<void, T>, signal?: AbortSignal): Promise<T> => {
  let since = performance.now();
  for (;;) {
    const { done, value } = work.next();
    if (done) return value;
    if (performance.now() - since < SLICE_MS) continue;
    await breathe();
    if (signal?.aborted) throw new Stopped();
    since = performance.now();
  }
};
