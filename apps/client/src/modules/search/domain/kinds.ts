//////////////////////////////////////////////////////////////////////////////////??DOMAIN
import { cardNumbers } from './cards';
import type { Place } from './digitGroups';
import { emailAddresses } from './emails';
import { ibans, insuranceNumbers } from './identifiers';
import { phoneNumbers } from './phones';
////////////////////////////////////////////////////////////////////////////////////////??

export type KindId = 'email' | 'phone' | 'card' | 'insurance' | 'iban';

export interface Kind {
  id: KindId;
  /** All of them, and one. */
  label: string;
  one: string;
  /** What is meant by it, where the name does not say. */
  hint?: string;
}

/** Everything that can be looked for by what it looks like, in the order it is offered. */
export const KINDS: readonly Kind[] = [
  { id: 'email', label: 'Email addresses', one: 'Email address' },
  { id: 'phone', label: 'Phone numbers', one: 'Phone number', hint: 'UK numbers, and others that begin with + or 00' },
  { id: 'card', label: 'Card numbers', one: 'Card number' },
  { id: 'insurance', label: 'National Insurance numbers', one: 'National Insurance number' },
  { id: 'iban', label: 'IBANs', one: 'IBAN' },
];

export interface KindPlace extends Place {
  kind: KindId;
}

/** The surest first: part of an IBAN may look like a card, and part of a card like a telephone number. */
const FINDERS: readonly [KindId, (text: string, isRecognised: boolean) => Place[]][] = [
  ['iban', ibans],
  ['card', cardNumbers],
  ['insurance', insuranceNumbers],
  ['phone', phoneNumbers],
  ['email', emailAddresses],
];

const byStart = (a: Place, b: Place): number => a.from - b.from;

/** Everything in a text that looks like one of the kinds. What is part of a surer one is not told again; what only touches one is, or some of it would stay. */
export const kindsIn = (text: string, isRecognised = false): KindPlace[] => {
  const found: KindPlace[] = [];
  for (const [kind, find] of FINDERS) {
    // Both from the start of the text, so that one look at each is enough: how far those reach that begin no later than this.
    const surer = found.toSorted(byStart);
    let next = 0;
    let reach = -1;
    for (const place of find(text, isRecognised).toSorted(byStart)) {
      for (; next < surer.length && surer[next].from <= place.from; next += 1) reach = Math.max(reach, surer[next].to);
      if (place.to > reach) found.push({ ...place, kind });
    }
  }
  return found.sort(byStart);
};
