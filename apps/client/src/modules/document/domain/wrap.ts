/** Cuts a word that is wider than the column wherever it has to be cut. */
const cut = (word: string, maxWidth: number, widthOf: (text: string) => number): { full: string[]; rest: string } => {
  const full: string[] = [];
  let rest = '';
  for (const character of word) {
    if (rest && widthOf(rest + character) > maxWidth) {
      full.push(rest);
      rest = '';
    }
    rest += character;
  }
  return { full, rest };
};

const wrapParagraph = (paragraph: string, maxWidth: number, widthOf: (text: string) => number): string[] => {
  const lines: string[] = [];
  let line = '';
  for (const word of paragraph.split(/(\s+)/).filter(Boolean)) {
    if (widthOf((line + word).trimEnd()) <= maxWidth) {
      line += word;
      continue;
    }
    if (line.trim()) lines.push(line.trimEnd());
    const { full, rest } = cut(word, maxWidth, widthOf);
    lines.push(...full);
    line = rest;
  }
  return line.trim() || !lines.length ? [...lines, line.trimEnd()] : lines;
};

/**
 * Breaks text into the lines it takes in a column, as the browser does on the screen: at spaces, and inside a word only
 * when the word is wider than the column. The one rule for whatever is typed into a width, so that the file and the screen
 * break in the same places.
 */
export const wrapLines = (text: string, maxWidth: number, widthOf: (text: string) => number): string[] =>
  text.split('\n').flatMap(paragraph => wrapParagraph(paragraph, maxWidth, widthOf));
