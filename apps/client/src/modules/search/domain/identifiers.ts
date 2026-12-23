//////////////////////////////////////////////////////////////////////////////////??DOMAIN
import type { Place } from './digitGroups';
import { BREAK, GAP, SEAM } from './strips';
////////////////////////////////////////////////////////////////////////////////////////??

/** What may stand between two characters of one number. */
const APART = `[ .\\-/${GAP}${BREAK}${SEAM}]`;

// National Insurance numbers.

const DIGIT = `${APART}{0,3}(\\d)`;
/** Two letters, six digits, and one letter from A to D. D, F, I, Q, U and V are never among the first two, nor O the second. */
const INSURANCE = new RegExp(
  `(?<![\\p{L}\\d])([A-CEGHJ-PR-TW-Z])${APART}?([A-CEGHJ-NPR-TW-Z])${DIGIT.repeat(6)}(?:${APART}{0,3}[A-D](?![\\p{L}\\d]))?(?![\\p{L}\\d])`,
  'giu',
);
/** Pairs of letters that were never given out. */
const NEVER_GIVEN = new Set(['BG', 'GB', 'KN', 'NK', 'NT', 'TN', 'ZZ']);
const SAYS_INSURANCE = /(?<!\p{L})(?:ni|nino|n\.i\.|national insurance)(?!\p{L})[^\d]{0,30}$/iu;
/** As it is printed: AB 12 34 56 C. */
const IN_PAIRS = /^[A-Z]{2} \d\d \d\d \d\d(?: [A-D])?$/;

/**
 * Without the letter at its end it is what many references look like, and in small letters it may be words: "or 123456 b".
 * Then it has to be printed as one is, or said to be one.
 */
const isInsurance = (text: string, written: string, from: number): boolean => {
  const isEnded = /[A-D]$/i.test(written);
  const letters = written.slice(0, 2);
  if (isEnded && (letters === letters.toUpperCase() || !/\s/.test(written))) return true;
  return IN_PAIRS.test(isEnded ? written.toUpperCase() : written) || SAYS_INSURANCE.test(text.slice(Math.max(0, from - 60), from));
};

export const insuranceNumbers = (text: string): Place[] =>
  [...text.matchAll(INSURANCE)].flatMap(({ 0: written, 1: first, 2: second, index }) =>
    !NEVER_GIVEN.has(`${first}${second}`.toUpperCase()) && isInsurance(text, written, index) ? [{ from: index, to: index + written.length }] : [],
  );

// IBANs.

/** How long the numbers of each country are. */
const IBAN_LENGTHS: Readonly<Record<string, number>> = Object.fromEntries(
  (
    'AD24 AE23 AL28 AT20 AZ28 BA20 BE16 BG22 BH22 BI27 BR29 BY28 CH21 CR22 CY28 CZ24 DE22 DJ27 DK18 DO28 EE20 EG29 ES24 FI18 FK18 FO18 FR27 GB22 GE22 ' +
    'GI23 GL18 GR27 GT28 HN28 HR21 HU28 IE22 IL23 IQ23 IS26 IT27 JO30 KW30 KZ20 LB28 LC32 LI21 LT20 LU20 LV21 LY25 MC27 MD24 ME22 MK19 MN20 MR27 MT31 ' +
    'MU30 NI28 NL18 NO15 OM23 PK24 PL28 PS29 PT25 QA29 RO24 RS22 RU33 SA24 SC31 SD18 SE24 SI19 SK24 SM27 SO23 ST25 SV28 TL23 TN24 TR26 UA29 VA22 VG24 ' +
    'XK20 YE30'
  )
    .split(' ')
    .map(entry => [entry.slice(0, 2), Number(entry.slice(2))]),
);

const IBAN_START = new RegExp(`(?<=iban|(?<![\\p{L}\\d]))[A-Z]${APART}?[A-Z]${APART}{0,3}\\d${APART}?\\d`, 'giu');
const BESIDE = new RegExp(`^${APART}{1,3}(?=[A-Z\\d])`, 'i');

/** The remainder that the check digits of an IBAN are made for is 1. Taken a few digits at a time, as the whole is longer than a number can be. */
export const passesMod97 = (iban: string): boolean => {
  const digits = [...`${iban.slice(4)}${iban.slice(0, 4)}`].map(character => parseInt(character, 36)).join('');
  let rest = 0;
  for (const digit of digits) rest = (rest * 10 + Number(digit)) % 97;
  return rest === 1;
};

/** The characters of an IBAN from here on, until it is as long as its country has them, and where that is. */
const readIban = (text: string, from: number): { iban: string; to: number } | null => {
  let iban = '';
  let length = Infinity;
  let at = from;
  while (iban.length < length) {
    const [gap] = BESIDE.exec(text.slice(at, at + 4)) ?? [''];
    if (iban) at += gap.length;
    if (!/[A-Z\d]/i.test(text[at] ?? '')) return null;
    iban += text[at].toUpperCase();
    at += 1;
    if (iban.length === 2) length = IBAN_LENGTHS[iban] ?? 0;
  }
  return iban.length === length && !/[\p{L}\d]/u.test(text[at] ?? '') ? { iban, to: at } : null;
};

const overlaps = (a: Place, b: Place): boolean => a.from < b.to && b.from < a.to;

/**
 * In text that was recognised in a picture any digit may be misread, and with it the sum. The country and the length are
 * left to tell one by there, and they are asked only where none stands that is right: the letters and digits before that
 * one could be taken for its beginning, and its end would be left.
 */
export const ibans = (text: string, isRecognised = false): Place[] => {
  const right: Place[] = [];
  const likely: Place[] = [];
  for (const { index: from } of text.matchAll(IBAN_START)) {
    const read = readIban(text, from);
    if (!read) continue;
    const written = text.slice(from, read.to);
    // Words that happen to pass the sum are written in small letters, and with spaces.
    if (/[a-z]/.test(written) && /\s/.test(written)) continue;
    const place = { from, to: read.to };
    if (!passesMod97(read.iban)) likely.push(place);
    else if (!right.some(other => overlaps(other, place))) right.push(place);
  }
  if (!isRecognised) return right;
  return [...right, ...likely.filter(place => !right.some(other => overlaps(other, place)))].sort((a, b) => a.from - b.from);
};
