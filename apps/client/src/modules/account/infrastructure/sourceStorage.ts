//////////////////////////////////////////////////////////////////////////////////??DOMAIN
import { sourceOf } from '../domain/source';
////////////////////////////////////////////////////////////////////////////////////////??

const KEY = 'em-pdf-source';

/** Remembers for this tab where the visitor came from. The first answer stays: a reload has lost the campaign. */
export const captureSource = (): void => {
  const source = sourceOf(window.location.search, document.referrer, window.location.hostname);
  try {
    if (source && !sessionStorage.getItem(KEY)) sessionStorage.setItem(KEY, source);
  } catch {
    // Storage is blocked, so where they came from is not known.
  }
};

export const signUpSource = (): string | undefined => {
  try {
    return sessionStorage.getItem(KEY) ?? undefined;
  } catch {
    return undefined;
  }
};
