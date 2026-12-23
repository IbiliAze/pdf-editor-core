/** A page drawn in shades of grey, a byte for each point from its top left corner: 0 is black. It is what is read, and what its words are measured on. */
export interface Picture {
  width: number;
  height: number;
  grey: Uint8Array;
}

/** By how much a line is turned in a picture, clockwise. At 90 it runs down the page, and at 270 up. */
export type Quarter = 0 | 90 | 180 | 270;

/** A word as the engine saw it, in points of the picture that has its line level. `right` and `bottom` are the first ones that are not its own. */
export interface SeenWord {
  text: string;
  left: number;
  top: number;
  right: number;
  bottom: number;
  /** How sure it was, from 0 to 100. */
  sure: number;
}

export interface SeenLine {
  words: SeenWord[];
  /** What the picture has to be turned back by for the line to be level. */
  turn: Quarter;
  /** What its letters stand on, in its middle. */
  baseline: number;
  /** The first line of a paragraph. */
  opens: boolean;
}

/** Where a word begins and ends in its line. */
export interface PlacedWord {
  text: string;
  left: number;
  right: number;
}

/** A line whose words have places: what they all stand on, and how large the type is. */
export interface PlacedLine<Word extends PlacedWord = PlacedWord> {
  words: Word[];
  baseline: number;
  /** From the highest letter to the lowest. */
  top: number;
  bottom: number;
  size: number;
  /** The first line of a paragraph. */
  opens: boolean;
}

/** One that was looked up in the picture, with how sure the engine was of each word. */
export type MeasuredLine = PlacedLine<PlacedWord & { sure: number }>;
