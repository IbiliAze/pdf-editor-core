//////////////////////////////////////////////////////////////////////////////////??DOMAIN
import { groupsOf, growing, hasNeighbour, isNextTo, lengthsOf, type Group, type Place, type Row } from './digitGroups';
import { GAP } from './strips';
////////////////////////////////////////////////////////////////////////////////////////??

const SHORTEST = 13;
const LONGEST = 19;

/** The check digit that every card number ends with. One in ten of any numbers has it too, so it is not asked alone. */
export const passesLuhn = (digits: string): boolean => {
  let sum = 0;
  for (const [i, digit] of [...digits].reverse().entries()) {
    const doubled = Number(digit) * (i % 2 ? 2 : 1);
    sum += doubled > 9 ? doubled - 9 : doubled;
  }
  return sum % 10 === 0;
};

/** What the numbers of each length begin with: Diners at 14, American Express at 15, the others at 16 and more. */
const isIssued = (digits: string): boolean => {
  if (digits.length === 14) return /^3(?:0[0-5]|[689])/.test(digits);
  if (digits.length === 15) return /^3[47]/.test(digits);
  if (digits.length === 16) return /^(?:4|5|6|2[2-7]|35)/.test(digits);
  return digits.length > 16 && /^[456]/.test(digits);
};

/** Old cards have 13 digits, and so has the code under the stripes of a tin. Only one that is said to be a card is taken for one. */
const isOldCard = (text: string, { digits, from }: Row): boolean =>
  /^4\d{12}$/.test(digits) && /\b(?:card|visa)\b[^\d]{0,20}$/i.test(text.slice(Math.max(0, from - 40), from));

/** How many groups of four stand in a row around these. More than two cards make is a table. */
const foursAround = (text: string, groups: readonly Group[], { first, count }: Row): number => {
  let [from, to] = [first, first + count];
  const isFour = (at: number, beside: number): boolean => groups[at]?.digits.length === 4 && isNextTo(text, groups[at], groups[beside]);
  while (first - from < 9 && isFour(from - 1, from)) from -= 1;
  while (to - first < 9 && isFour(to, to - 1)) to += 1;
  return to - from;
};

/** As they are printed, in fours above all. Anything else has to stand by itself, or two columns of a table would make a card. */
const isPrintedSo = (text: string, groups: readonly Group[], row: Row): boolean => {
  if (row.count === 1) return true;
  const lengths = lengthsOf(groups, row);
  const isApart = text.slice(row.from, row.to).includes(GAP);
  if (lengths[0] === 4 && lengths.slice(1, -1).every(length => length >= 4)) return foursAround(text, groups, row) <= (isApart ? 5 : 8);
  if (hasNeighbour(text, groups, row)) return false;
  return row.count === row.digits.length || (row.count <= 6 && !isApart && lengths.every(length => length > 1));
};

/** The digits behind a point, or those before one. */
const isPartOfFraction = (text: string, { from, to }: Place): boolean =>
  /\d\.$/.test(text.slice(Math.max(0, from - 2), from)) || /^\.\d/.test(text.slice(to, to + 2));

const isCard = (text: string, groups: readonly Group[], row: Row): boolean =>
  row.digits.length >= SHORTEST &&
  (isIssued(row.digits) || isOldCard(text, row)) &&
  isPrintedSo(text, groups, row) &&
  !isPartOfFraction(text, row) &&
  passesLuhn(row.digits);

/**
 * A card of which one digit was misread, and with it the sum. It is told by how it is printed alone: in the groups that are
 * on the card, and not among the columns of a table.
 */
const isMisreadCard = (text: string, groups: readonly Group[], row: Row): boolean => {
  if (!isIssued(row.digits) || text.slice(row.from, row.to).includes(GAP)) return false;
  const printed = lengthsOf(groups, row).join(' ');
  if (printed === '4 4 4 4') return [4, 8].includes(foursAround(text, groups, row));
  return printed === '4 6 5' && !hasNeighbour(text, groups, row);
};

/** Card numbers, of 13 to 19 digits. In text that was recognised in a picture any of them may be misread. */
export const cardNumbers = (text: string, isRecognised = false): Place[] => {
  const groups = groupsOf(text);
  const found: Place[] = [];
  for (let first = 0; first < groups.length; first += 1) {
    if (!/^[2-6]/.test(groups[first].digits)) continue;
    let card: Row | undefined;
    // The longest that is one. Should the security code behind a card fit as well, it goes with it.
    for (const row of growing(text, groups, first, LONGEST)) if (isCard(text, groups, row) || (isRecognised && isMisreadCard(text, groups, row))) card = row;
    if (!card) continue;
    found.push({ from: card.from, to: card.to });
    first += card.count - 1;
  }
  return found;
};
