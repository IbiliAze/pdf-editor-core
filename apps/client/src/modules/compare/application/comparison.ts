////////////////////////////////////////////////////////////////////////////////??PACKAGES
import { create } from 'zustand';
////////////////////////////////////////////////////////////////////////////////??CONTEXTS
import type { PDFDocumentProxy } from '../../document';
//////////////////////////////////////////////////////////////////////////////////??DOMAIN
import type { Change, Note } from '../domain/change';
import type { Later } from '../domain/describe';
import type { PagePair } from '../domain/pairing';
////////////////////////////////////////////////////////////////////////////////////////??

export interface Sheet {
  width: number;
  height: number;
}

/** A document as it is compared: to be drawn beside the other one. */
export interface Compared {
  name: string;
  doc: PDFDocumentProxy;
  sheets: Sheet[];
}

export interface Comparison {
  /**
   * - `choosing`: it is open, and asks for the other file
   * - `working`: the two are read, or their pages are compared: what was found so far is there
   * - `done`: all of it is there
   */
  stage: 'closed' | 'choosing' | 'working' | 'done';
  /** What it does, and how much of it is done, from 0 to 1. */
  doing: string;
  share: number;
  /** Why there is no comparison, and what to do. */
  fault: string | null;
  a: Compared | null;
  b: Compared | null;
  /** Which of the two is read as the later one. */
  later: Later;
  pairs: PagePair[];
  changes: Change[];
  notes: Note[];
  /** What the open document has and could not be written, so that it was not compared. */
  missing: string[];
  /** The change that was gone to last, by its id. */
  current: string | null;
  /** How often one was gone to, so that going to the same one again is seen as well. */
  went: number;
}

export const NOTHING_COMPARED: Comparison = {
  stage: 'closed',
  doing: '',
  share: 0,
  fault: null,
  a: null,
  b: null,
  later: 'a',
  pairs: [],
  changes: [],
  notes: [],
  missing: [],
  current: null,
  went: 0,
};

export const useComparison = create<Comparison>()(() => ({ ...NOTHING_COMPARED }));
export const comparison = { get: useComparison.getState, set: useComparison.setState };
