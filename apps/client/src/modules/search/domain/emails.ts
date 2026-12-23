//////////////////////////////////////////////////////////////////////////////////??DOMAIN
import type { Place } from './digitGroups';
import { BREAK, SEAM } from './strips';
////////////////////////////////////////////////////////////////////////////////////////??

// From each @ outwards, and never further than an address can be long: an expression that looks for the letters before an
// @ would begin again at every letter of a line that has none.

const LONGEST_NAME = 64;
const LONGEST_DOMAIN = 253;

const IN_NAME = /[\p{L}\p{N}._%+&'’~-]/u;
const IN_DOMAIN = /[\p{L}\p{N}.-]/u;
const ENDING = /^(?:\p{L}{2,63}|xn--[a-z\d-]{2,59})$/iu;
/** Such as icon@2x.png: a name that pictures for sharp screens have. */
const PICTURE = /^\dx\.(?:png|jpe?g|webp|gif|svg)$/i;

/** How much of this is a domain: up to its last part that a domain can end with. 0 when none of it is. */
const domainWithin = (text: string): number => {
  const parts = text.split('.');
  for (let count = parts.length; count > 1; count -= 1)
    if (ENDING.test(parts[count - 1]) && parts.slice(0, count).every(part => /^[^-]/.test(part))) return parts.slice(0, count).join('.').length;
  return 0;
};

const isWhole = (domain: string): boolean => domainWithin(domain) === domain.length;

/** Where the name before an @ begins. It is only sure to go on in the row above when the row ends in the middle of it. */
const beginningOf = (text: string, at: number): number => {
  let from = at;
  for (let i = at - 1; i >= 0 && at - i <= LONGEST_NAME; i -= 1) {
    const isCut = text[i] === SEAM || (text[i] === BREAK && (i === at - 1 || /[-_+]/.test(text[i - 1] ?? '')));
    if (IN_NAME.test(text[i])) from = i;
    else if (!isCut) break;
  }
  while (from < at && /[.'’&%-]/.test(text[from])) from += 1;
  return from;
};

/** Whether a domain that stops at the end of a row goes on in the next. */
const goesOn = (soFar: string, rest: string): boolean => {
  if (!soFar || soFar.endsWith('-') || rest.startsWith('.')) return true;
  // A full stop at the end of a row mostly ends a sentence, and the next one begins with a capital.
  if (soFar.endsWith('.')) return /^[\p{Ll}\d]/u.test(rest);
  if (isWhole(soFar)) return false;
  const [next] = /^[\p{L}\p{N}.-]{1,120}/u.exec(rest) ?? [''];
  return domainWithin(soFar + next) > soFar.length;
};

/** Where the domain behind an @ ends, or nothing when there is none. */
const endOf = (text: string, at: number): number | undefined => {
  let domain = '';
  const places: number[] = [];
  for (let i = at + 1; i < text.length && places.length < LONGEST_DOMAIN; i += 1) {
    if (IN_DOMAIN.test(text[i])) {
      domain += text[i];
      places.push(i);
    } else if (text[i] !== BREAK && text[i] !== SEAM) break;
    else if (text[i] === BREAK ? !goesOn(domain, text.slice(i + 1, i + 130)) : isWhole(domain)) break;
  }
  const length = PICTURE.test(domain) ? 0 : domainWithin(domain);
  return length ? places[length - 1] + 1 : undefined;
};

export const emailAddresses = (text: string): Place[] => {
  const found: Place[] = [];
  for (let at = text.indexOf('@'); at >= 0; at = text.indexOf('@', at + 1)) {
    const from = beginningOf(text, at);
    const to = from < at ? endOf(text, at) : undefined;
    if (to !== undefined) found.push({ from, to });
  }
  return found;
};
