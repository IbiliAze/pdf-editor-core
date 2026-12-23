/** Bare domains are the common case; assume https rather than a relative path. */
export function normalizeUrl(url: string): string {
  if (/^[a-z][a-z0-9+.-]*:/i.test(url)) return url;
  if (url.startsWith('//')) return `https:${url}`;
  return `https://${url}`;
}

/** The same address in the letters that a PDF may have one in: a name in other letters as browsers send it, and the rest by its bytes. */
export const asciiUrl = (url: string): string => {
  if (!/[^ -~]/.test(url)) return url;
  try {
    return new URL(url).href;
  } catch {
    // It is no address that a browser would know, and still the one that somebody gave.
    return url.replace(/[\ud800-\udfff]/gu, '\ufffd').replace(/[^ -~]+/gu, encodeURIComponent);
  }
};
