////////////////////////////////////////////////////////////////////////////////??PACKAGES
import { create } from 'zustand';
//////////////////////////////////////////////////////////////////////////////////??DOMAIN
import type { Refusal } from '../domain/limits';
import type { RecentDocument } from '../domain/record';
////////////////////////////////////////////////////////////////////////////////////?INFRA
import { isKeepingChosen } from '../infrastructure/choice';
////////////////////////////////////////////////////////////////////////////////////////??

/** Why the open document is not kept: it may not be, the browser would not, or somebody removed it. */
export type NotKept = Refusal | 'room' | 'failed' | 'removed';

export interface Library {
  /** Whether the documents that are worked on are kept in this browser. */
  isOn: boolean;
  /** The browser keeps nothing for this page. */
  isBlocked: boolean;
  /** Newest first. Null until the list was read. */
  recent: RecentDocument[] | null;
  /** Counts what was kept or removed, here or in another tab, so that a list that is shown is read again. */
  changes: number;
  notKept: NotKept | null;
  dialogOpen: boolean;
}

export const useLibrary = create<Library>()(() => ({
  isOn: isKeepingChosen(),
  isBlocked: false,
  recent: null,
  changes: 0,
  notKept: null,
  dialogOpen: false,
}));

/** The library now, for a handler or for work that waits. */
export const library = { get: useLibrary.getState, set: useLibrary.setState };
