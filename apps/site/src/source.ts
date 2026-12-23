/**
 * Where a visitor came from, kept for this tab under the editor's key and in its words, so that whoever signs up in the
 * editor is still known to have come by a campaign that led here. Whatever was kept first stays. The editor's own module
 * is `apps/client/src/modules/account/infrastructure/sourceStorage.ts`, and `source.test.ts` holds this one to it.
 * `maxChars` is the contracts' `SIGNUP_SOURCE_MAX_CHARS`, handed down by the server part of the page (see `handover.ts`).
 */
const KEY = 'em-pdf-source';

const CAMPAIGN = ['utm_source', 'utm_medium', 'utm_campaign'];

const hostOf = (referrer: string): string | null => {
  try {
    return new URL(referrer).hostname || null;
  } catch {
    return null;
  }
};

/** In one line: the campaign in the address, and the site that linked here when it was another. */
export const sourceOf = (search: string, referrer: string, ownHost: string, maxChars: number): string | null => {
  const query = new URLSearchParams(search);
  const campaign = CAMPAIGN.flatMap(name => (query.get(name) ? [`${name.slice(4)}:${query.get(name)}`] : []));
  const host = hostOf(referrer);
  const parts = host && host !== ownHost ? [...campaign, `ref:${host}`] : campaign;
  return parts.length ? parts.join('|').slice(0, maxChars) : null;
};

export const captureSource = (maxChars: number): void => {
  const source = sourceOf(window.location.search, document.referrer, window.location.hostname, maxChars);
  try {
    if (source && !window.sessionStorage.getItem(KEY)) window.sessionStorage.setItem(KEY, source);
  } catch {
    // Storage is blocked, so where they came from is not known.
  }
};
