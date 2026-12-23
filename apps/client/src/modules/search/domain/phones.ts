//////////////////////////////////////////////////////////////////////////////////??DOMAIN
import { groupsOf, growing, hasNeighbour, isInBoxes, lengthsOf, type Group, type Place, type Row } from './digitGroups';
import { GAP } from './strips';
////////////////////////////////////////////////////////////////////////////////////////??

/** How a number inside the UK begins, and how many digits it has: 01 and 02 for places, 03 and 08 for firms, 07 for mobiles. */
const UK = /^0(?:1[1-9]\d{7,8}|2[03489]\d{8}|3[0347]\d{8}|5[56]\d{8}|7\d{9}|80[08]\d{6,7}|8[47]\d{8}|9[018]\d{8})$/;
const UK_LONGEST = 11;
const UK_MOBILE = /^07[1-9]/;

/** The codes of countries. Those of three digits are what is left. */
const COUNTRY = /^(?:1|7|2[07]|3[0-469]|4[013-9]|5[1-8]|6[0-6]|8[1246]|9[0-58]|\d{3})/;
/** How many digits follow the code of a country, the fewest and the most, where that is known. */
const IN_COUNTRY: Readonly<Record<string, readonly [number, number]>> = {
  1: [10, 10],
  7: [10, 10],
  20: [8, 10],
  27: [9, 9],
  30: [10, 10],
  31: [9, 9],
  32: [8, 9],
  33: [9, 9],
  34: [9, 9],
  36: [8, 9],
  39: [6, 11],
  40: [9, 9],
  41: [9, 9],
  44: [9, 10],
  45: [8, 8],
  46: [7, 10],
  47: [8, 8],
  48: [9, 9],
  52: [10, 10],
  55: [10, 11],
  61: [9, 9],
  65: [8, 8],
  86: [10, 11],
  90: [10, 10],
  91: [10, 10],
  351: [9, 9],
  353: [7, 9],
  852: [8, 8],
};
/** Everywhere else, within the 15 digits that a number has at the most. */
const ELSEWHERE = [6, 12] as const;
/** Those, the 00 before them, and the 0 that some write in brackets. */
const LONGEST = 18;

/** Words that say that a telephone number follows, and words that say that something else does. */
const SAYS_PHONE = /(?<!\p{L})(?:tel|phone|mob|cell|fax|call|contact|sms|text|whatsapp|ring|[tmfp](?!\p{L}))[^\d\n]{0,24}$/iu;
const SAYS_OTHER =
  /(?:#|(?<!\p{L})(?:invoice|inv|order|ref|reference|account|acct?|a\/c|policy|customer|client|case|claim|po|item|sku|part|batch|serial|ticket|id|code|barcode|booking|tracking|transaction|member|membership|company|registration|reg|vat|licen[cs]e|certificate|no|nr)(?:[ .]{1,2}(?:no|number|nr|ref|reference|id|code))?)[ .:#-]{0,4}$/iu;
/** Behind capitals or digits without a space, as the parts of a reference are. A word in small letters only lacks its space. */
const GLUED_BEFORE = /[\p{Lu}\d][-_/.]?$/u;
const JOINED_BEFORE = /\p{Ll}[-_/.]$/u;
const GLUED_BEHIND = /^(?:[-_][\p{L}\d]|\.\d|\p{L}(?!\p{L}{2}))/u;

/** An extension, or the last digits of a second line: 01632 960123/4. */
const BEHIND = /^(?:[ ,(]{0,3}(?:ext|extn|extension|x)\.?[ :]{0,2}\d{1,6}\)?|\/[1-9]\d{0,7}(?![\d/]))/i;

const beforeOf = (text: string, at: number): string => text.slice(Math.max(0, at - 48), at);

/** A number that is written as one of a firm's own is, and not as a telephone number is. */
const isReference = (text: string, { from, to, digits }: Row, follows: boolean): boolean => {
  const before = beforeOf(text, from);
  if (follows || SAYS_PHONE.test(before)) return false;
  if (GLUED_BEFORE.test(before)) return true;
  if (/[ ()\t\n]/.test(text.slice(from, to))) return false;
  return JOINED_BEFORE.test(before) || GLUED_BEHIND.test(text.slice(to, to + 4)) || (SAYS_OTHER.test(before) && !UK_MOBILE.test(digits));
};

/** Whether the digits are parted as people part them. Dates, fractions and the cells of a table are not. */
const isPartedSo = (text: string, groups: readonly Group[], row: Row): boolean => {
  if (row.count === 1) return true;
  if (isInBoxes(row)) return !hasNeighbour(text, groups, row);
  const [start, ...rest] = lengthsOf(groups, row);
  const written = text.slice(row.from, row.to);
  // An old way to write one is 01632/960123. Every other stroke is one between two numbers, or in a date.
  if (written.includes('/')) return start === 5 && rest.length === 1 && rest[0] > 4;
  if (row.count === 2 && (written.includes(GAP) || (written.includes('.') && start !== 5))) return false;
  const shortest = Math.min(...rest);
  return row.count <= 5 && ((start >= 3 && shortest >= 2) || (start === 2 && shortest >= 3));
};

const withinUk = (text: string, groups: readonly Group[], first: number, follows: boolean): Row | undefined => {
  let found: Row | undefined;
  if (!groups[first].digits.startsWith('0')) return undefined;
  for (const row of growing(text, groups, first, UK_LONGEST))
    if (UK.test(row.digits) && isPartedSo(text, groups, row) && !isReference(text, row, follows)) found = row;
  return found;
};

/** Whether these are the digits of a number with the code of its country, and nothing before that. */
const isInternational = (digits: string): boolean => {
  const [code] = COUNTRY.exec(digits) ?? [''];
  if (!code) return false;
  // Many write the 0 that is only for calls inside the country. In Italy it belongs to the number.
  const own = code === '39' ? digits.slice(code.length) : digits.slice(code.length).replace(/^0/, '');
  const [fewest, most] = IN_COUNTRY[code] ?? ELSEWHERE;
  return own.length >= fewest && own.length <= most && (code === '39' || !own.startsWith('0'));
};

/** The longest number with the code of its country that begins here, `skipped` digits after the first. */
const fromAbroad = (text: string, groups: readonly Group[], first: number, skipped: number): Row | undefined => {
  let found: Row | undefined;
  /** The digits that are dialled from another country: all but a 0 in brackets. */
  let dialled = '';
  for (const row of growing(text, groups, first, LONGEST)) {
    const last = first + row.count - 1;
    const { from, to, digits } = groups[last];
    // What is whole does not go on in the next column, nor in what somebody added in brackets.
    if (found && /[(\t]/.test(text.slice(groups[last - 1].to, from))) break;
    if (digits !== '0' || text[from - 1] !== '(' || text[to] !== ')') dialled += digits;
    if (isInternational(dialled.slice(skipped))) found = row;
  }
  return found;
};

const PLUS = /\+[ (\uE000]{0,2}$/;

const international = (text: string, groups: readonly Group[], first: number, follows: boolean): Place | undefined => {
  const { from, digits } = groups[first];
  const plus = PLUS.exec(text.slice(Math.max(0, from - 3), from));
  if (plus) {
    const row = fromAbroad(text, groups, first, 0);
    return row && { from: from - plus[0].length, to: row.to };
  }
  // 0044 20 …, and 44 7700 900123 as lists that a program made have it.
  const isMobile = digits === '44' ? groups[first + 1]?.digits.startsWith('7') : /^447[1-9]\d{8}$/.test(digits);
  if (!/^00(?!0)/.test(digits) && !isMobile) return undefined;
  const row = fromAbroad(text, groups, first, isMobile ? 0 : 2);
  // 00 10 20 30 40 50 60 are the numbers of an axis.
  if (!row || isReference(text, row, follows) || lengthsOf(groups, row).every(length => length === 2)) return undefined;
  return isMobile && !/^447[1-9]\d{8}$/.test(row.digits) ? undefined : row;
};

/** With the bracket that opens before it, and what belongs to it behind it. */
const whole = (text: string, { from, to }: Place): Place => {
  const opens = text[from - 1] === '(' && text.slice(from, to).split(')').length > text.slice(from, to).split('(').length;
  return { from: opens ? from - 1 : from, to: to + (BEHIND.exec(text.slice(to, to + 24))?.[0].length ?? 0) };
};

/** Telephone numbers of the UK, and those that begin with + or 00 and the code of a country. */
export const phoneNumbers = (text: string): Place[] => {
  const groups = groupsOf(text);
  const found: Place[] = [];
  for (let first = 0; first < groups.length; first += 1) {
    const last = found.at(-1);
    if (last && groups[first].from < last.to) continue;
    // Two numbers with a stroke between them.
    const follows = !!last && text.slice(last.to, groups[first].from) === '/';
    const place = international(text, groups, first, follows) ?? withinUk(text, groups, first, follows);
    if (place) found.push(whole(text, place));
  }
  return found;
};
