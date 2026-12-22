////////////////////////////////////////////////////////////////////////////////??PACKAGES
import { SIGNUP_SOURCE_MAX_CHARS } from '@pdf-editor/contracts';
////////////////////////////////////////////////////////////////////////////////////////??

const CAMPAIGN = ['utm_source', 'utm_medium', 'utm_campaign'];

const hostOf = (referrer: string): string | null => {
  try {
    return new URL(referrer).hostname || null;
  } catch {
    return null;
  }
};

/** Where a visitor came from, in one line: the campaign in the address, and the site that linked here when it was another. */
export const sourceOf = (search: string, referrer: string, ownHost: string): string | null => {
  const query = new URLSearchParams(search);
  const campaign = CAMPAIGN.flatMap(name => (query.get(name) ? [`${name.slice(4)}:${query.get(name)}`] : []));
  const host = hostOf(referrer);
  const parts = host && host !== ownHost ? [...campaign, `ref:${host}`] : campaign;
  return parts.length ? parts.join('|').slice(0, SIGNUP_SOURCE_MAX_CHARS) : null;
};
