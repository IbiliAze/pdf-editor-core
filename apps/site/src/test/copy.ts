/**
 * The house style for the site's words: British spelling, no exclamation mark and no emoji. `app/design.test.tsx` holds
 * every page to it. The apostrophes are straight, as they have been in these pages from the start.
 */

/** An American spelling that no rule below catches, and the British one. */
const AMERICAN: Record<string, string> = {
  color: 'colour',
  colors: 'colours',
  favorite: 'favourite',
  behavior: 'behaviour',
  center: 'centre',
  centered: 'centred',
  catalog: 'catalogue',
  canceled: 'cancelled',
  labeled: 'labelled',
  gray: 'grey',
  fulfill: 'fulfil',
  enroll: 'enrol',
  license: 'licence',
};

/** -ize, -yze and what is made from them, but for the words that are spelt that way in Britain too. */
const IZE = /\b\w+(?:iz(?:e|es|ed|ing|ation|ations)|yz(?:e|es|ed|ing))\b/gi;
const IZE_IN_BRITAIN = /^(?:re)?siz(?:e|es|ed|ing)$|^(?:prize|seize)/i;

const EMOJI = /[\u{1F000}-\u{1FAFF}\u{2600}-\u{27BF}\u{2B00}-\u{2BFF}\u{FE0F}\u{200D}]/u;

/** What is wrong with a piece of copy, as a person would be told. Empty for text in the house style. */
export const copyProblems = (text: string): string[] => [
  ...(text.includes('!') ? ['an exclamation mark'] : []),
  ...(EMOJI.test(text) ? ['an emoji'] : []),
  ...Object.entries(AMERICAN)
    .filter(([american]) => new RegExp(`\\b${american}\\b`, 'i').test(text))
    .map(([american, british]) => `${american}, for ${british}`),
  ...[...text.matchAll(IZE)].map(([word]) => word).filter(word => !IZE_IN_BRITAIN.test(word)),
];

const SPOKEN_ATTRIBUTES = ['alt', 'aria-label', 'title', 'placeholder'];

/** Everything a page says to its reader, aloud or in print, and none of its code. */
export const copyOf = (root: Element): string => {
  const said: string[] = [];
  const read = (element: Element) => {
    if (element.matches('script, style, code')) return;
    for (const name of SPOKEN_ATTRIBUTES) said.push(element.getAttribute(name) ?? '');
    for (const child of element.childNodes) {
      if (child.nodeType === Node.TEXT_NODE) said.push(child.textContent ?? '');
      else if (child.nodeType === Node.ELEMENT_NODE) read(child as Element);
    }
  };
  read(root);
  return said.join(' ').replace(/\s+/g, ' ').trim();
};
