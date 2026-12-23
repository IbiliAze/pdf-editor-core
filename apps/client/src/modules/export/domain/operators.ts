/** What stands before an operator: a number, or a name without its slash. Anything else is of no use here. */
export type Operand = number | string | null;

const isIn = (signs: string): boolean[] => Array.from({ length: 256 }, (_, i) => signs.includes(String.fromCharCode(i)));
const SPACE = isIn('\0\t\n\f\r ');
const DELIMITER = isIn('()<>[]{}/%');
const [OPEN, CLOSE, LESS, MORE, SLASH, PERCENT, BACKSLASH] = [...'()<>/%\\'].map(sign => sign.charCodeAt(0));
/** No operator has more. */
const MOST_OPERANDS = 6;
const NUMBER = /^[+-]?(?:\d+\.?\d*|\.\d+)$/;

/** Goes through what a page draws, one operator after the other, with what stood before each. */
export const eachOperator = (bytes: Uint8Array, see: (operator: string, operands: readonly Operand[]) => void): void => {
  let operands: Operand[] = [];
  const add = (operand: Operand): void => {
    if (operands.length === MOST_OPERANDS) operands.shift();
    operands.push(operand);
  };
  const isRegular = (at: number): boolean => at < bytes.length && !SPACE[bytes[at]] && !DELIMITER[bytes[at]];
  const wordAt = (from: number): string => {
    let word = '';
    // One by one: in a damaged file it may be longer than what a browser takes as the arguments of one call.
    for (let to = from; isRegular(to); to += 1) word += String.fromCharCode(bytes[to]);
    return word;
  };

  let at = 0;
  while (at < bytes.length) {
    const sign = bytes[at];
    if (SPACE[sign]) at += 1;
    else if (sign === PERCENT) while (at < bytes.length && bytes[at] !== 10 && bytes[at] !== 13) at += 1;
    else if (sign === OPEN) {
      at = endOfText(bytes, at);
      add(null);
    } else if (sign === LESS && bytes[at + 1] === LESS) at += 2;
    else if (sign === LESS) {
      while (at < bytes.length && bytes[at] !== MORE) at += 1;
      at += 1;
      add(null);
    } else if (sign === SLASH) {
      const name = wordAt(at + 1);
      add(name);
      at += 1 + name.length;
    } else if (DELIMITER[sign]) at += 1;
    else {
      const word = wordAt(at);
      at += word.length;
      if (NUMBER.test(word)) add(Number(word));
      else {
        see(word, operands);
        operands = [];
        if (word === 'ID') at = endOfInlinePicture(bytes, at);
      }
    }
  }
};

const endOfText = (bytes: Uint8Array, from: number): number => {
  let depth = 0;
  for (let at = from; at < bytes.length; at += 1) {
    if (bytes[at] === BACKSLASH) at += 1;
    else if (bytes[at] === OPEN) depth += 1;
    else if (bytes[at] === CLOSE) {
      depth -= 1;
      if (!depth) return at + 1;
    }
  }
  return bytes.length;
};

/** The points of a picture that stands among the operators may be any bytes. It ends at an `EI` by itself. */
const endOfInlinePicture = (bytes: Uint8Array, from: number): number => {
  for (let at = from + 1; at < bytes.length; at += 1) {
    const isEnd = bytes[at] === 69 && bytes[at + 1] === 73 && SPACE[bytes[at - 1]] && (at + 2 >= bytes.length || SPACE[bytes[at + 2]]);
    if (isEnd) return at + 2;
  }
  return bytes.length;
};
