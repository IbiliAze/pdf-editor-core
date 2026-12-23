//////////////////////////////////////////////////////////////////////////////////??DOMAIN
import type { DocDecorations } from './decorations';
import type { EditorElement } from './elements';
import type { FormValue } from './formFields';
import type { Page } from './page';
import type { DocumentParts } from './parts';
////////////////////////////////////////////////////////////////////////////////////////??

/** Everything that undo and redo bring back together. */
export interface Snapshot {
  pages: Page[];
  elements: EditorElement[];
  formValues: Record<string, FormValue>;
  decorations: DocDecorations;
  parts: DocumentParts;
}

export interface History {
  past: Snapshot[];
  future: Snapshot[];
}

export const HISTORY_LIMIT = 100;

export const snapshotOf = ({ pages, elements, formValues, decorations, parts }: Snapshot): Snapshot => ({
  pages,
  elements,
  formValues,
  decorations,
  parts,
});

/** What was put away by an older release may lack a part that has come since. */
export const completed = ({ pages = [], elements = [], formValues = {}, decorations = {}, parts = {} }: Partial<Snapshot>): Snapshot => ({
  pages,
  elements,
  formValues,
  decorations,
  parts,
});

export const isSameSnapshot = (a: Snapshot, b: Snapshot): boolean =>
  a.pages === b.pages && a.elements === b.elements && a.formValues === b.formValues && a.decorations === b.decorations && a.parts === b.parts;

/** The state before a change becomes a step to go back to, and what had been undone is gone. */
export const recorded = ({ past }: History, before: Snapshot): History => ({ past: [...past.slice(-(HISTORY_LIMIT - 1)), before], future: [] });
