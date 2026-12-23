//////////////////////////////////////////////////////////////////////////////////??DOMAIN
import { POOR, wordsIn } from './reading';
import type { RecognisedPage } from './recognised';
////////////////////////////////////////////////////////////////////////////////////////??

// What is said about what was recognised. It is never said that all of it was, or that it is right.

export const counted = (count: number, one: string): string => `${count.toLocaleString('en-GB')} ${one}${count === 1 ? '' : 's'}`;

export const isPoor = (read: RecognisedPage): boolean => wordsIn(read) > 0 && read.sure < POOR;

/** How well one page went. */
export const aboutPage = (read: RecognisedPage): string => {
  const words = wordsIn(read);
  if (!words) return 'No words were recognised.';
  const doubts = read.unsure ? `, and not sure of ${read.unsure === words ? 'any' : counted(read.unsure, 'word').replace(/ words?$/, '')}` : '';
  return `${counted(words, 'word')}. ${read.sure}% sure on average${doubts}.`;
};

interface Run {
  read: readonly RecognisedPage[];
  /** The numbers of the pages that could not be read. */
  failed: readonly number[];
  /** Why the engine did not start. */
  notStarted?: string;
  isStopped: boolean;
}

/** What to say when the pages were read, or as many of them as came to be. */
export const aboutRun = ({ read, failed, notStarted, isStopped }: Run): { type: 'success' | 'info' | 'error'; message: string } => {
  const words = read.reduce((sum, page) => sum + wordsIn(page), 0);
  const found = words
    ? `Recognised ${counted(words, 'word')} on ${counted(read.length, 'page')}. Some may be wrong or missing: the Document panel says how sure it was of each page.`
    : read.length
      ? 'No words were recognised. There may be only pictures or handwriting.'
      : '';
  if (notStarted) return { type: 'error', message: [notStarted, found].filter(Boolean).join(' ') };
  if (isStopped) return { type: 'info', message: ['Stopped.', found || 'Nothing was recognised.'].join(' ') };
  if (failed.length) {
    const which = failed.length === 1 ? `Page ${failed[0]}` : `Pages ${failed.join(', ')}`;
    return { type: 'error', message: [found, `${which} could not be read. Try ${failed.length === 1 ? 'it' : 'them'} again alone.`].filter(Boolean).join(' ') };
  }
  return { type: words ? 'success' : 'info', message: found };
};
