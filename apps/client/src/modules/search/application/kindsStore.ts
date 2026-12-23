////////////////////////////////////////////////////////////////////////////////??PACKAGES
import { create } from 'zustand';
//////////////////////////////////////////////////////////////////////////////////??DOMAIN
import { KINDS, type KindId } from '../domain/kinds';
////////////////////////////////////////////////////////////////////////////////////////??

/** What the panel looks for: words that are typed, or everything of a kind. */
export type FindBy = 'words' | 'kinds';

interface ByKind {
  by: FindBy;
  kinds: readonly KindId[];
  /** Words of somebody's own, one on each line. In memory alone: they are what must not be read. */
  own: string;
  wholeWord: boolean;
  /** What was found and is to stay, by its id. */
  leftOut: ReadonlySet<string>;
  /** How often this was asked for. Each time, the first of the kinds takes the focus. */
  calls: number;
}

export const useKinds = create<ByKind>()(() => ({
  by: 'words',
  kinds: KINDS.map(({ id }) => id),
  own: '',
  wholeWord: false,
  leftOut: new Set(),
  calls: 0,
}));

export const findBy = (by: FindBy): void => useKinds.setState({ by });

export const askForKinds = (): void => useKinds.setState(({ calls }) => ({ by: 'kinds', calls: calls + 1 }));

export const lookFor = (kind: KindId, on: boolean): void =>
  useKinds.setState(({ kinds }) => ({ kinds: on ? [...kinds, kind] : kinds.filter(other => other !== kind) }));

/** Takes these up, or leaves them out. */
export const tick = (ids: readonly string[], on: boolean): void =>
  useKinds.setState(({ leftOut }) => {
    const next = new Set(leftOut);
    for (const id of ids) {
      if (on) next.delete(id);
      else next.add(id);
    }
    return { leftOut: next };
  });

/** What was left out belongs to the document. The words stay for the next one, as somebody may have a whole pile of them. */
export const forgetLeftOut = (): void => useKinds.setState({ leftOut: new Set() });
