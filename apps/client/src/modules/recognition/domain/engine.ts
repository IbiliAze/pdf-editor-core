//////////////////////////////////////////////////////////////////////////////////??DOMAIN
import type { Language } from './languages';
import type { Picture, SeenLine } from './picture';
////////////////////////////////////////////////////////////////////////////////////////??

/** Whoever waits hears how far it is, from 0 to 1, and can end it at any time. */
export interface Watched {
  onProgress: (done: number) => void;
  signal: AbortSignal;
}

/** Reads the words in pictures, one picture at a time. */
export interface Engine {
  /** The bytes of the picture are copied, and can be read afterwards. */
  read: (picture: Picture, watched: Watched) => Promise<SeenLine[]>;
  /** Gives back its memory. Nothing can be read with it afterwards. */
  end: () => void;
}

export type StartEngine = (language: Language, signal: AbortSignal) => Promise<Engine>;

/** The engine is not there, or not for this browser. The message says what to do. */
export class EngineNotStarted extends Error {}
