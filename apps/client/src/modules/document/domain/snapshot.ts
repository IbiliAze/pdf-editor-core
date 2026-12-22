//////////////////////////////////////////////////////////////////////////////////??DOMAIN
import type { DocDecorations } from './decorations';
import type { EditorElement } from './elements';
import type { FormValue } from './formFields';
import type { Page } from './page';
////////////////////////////////////////////////////////////////////////////////////////??

/** Everything that undo and redo bring back together. */
export interface Snapshot {
  pages: Page[];
  elements: EditorElement[];
  formValues: Record<string, FormValue>;
  decorations: DocDecorations;
}

export interface History {
  past: Snapshot[];
  future: Snapshot[];
}

export const HISTORY_LIMIT = 100;

export const snapshotOf = ({ pages, elements, formValues, decorations }: Snapshot): Snapshot => ({ pages, elements, formValues, decorations });

export const isSameSnapshot = (a: Snapshot, b: Snapshot): boolean =>
  a.pages === b.pages && a.elements === b.elements && a.formValues === b.formValues && a.decorations === b.decorations;

/** The state before a change becomes a step to go back to, and what had been undone is gone. */
export const recorded = ({ past }: History, before: Snapshot): History => ({ past: [...past.slice(-(HISTORY_LIMIT - 1)), before], future: [] });
