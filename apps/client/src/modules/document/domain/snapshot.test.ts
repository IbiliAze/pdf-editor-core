//////////////////////////////////////////////////////////////////////////////////??DOMAIN
import { HISTORY_LIMIT, isSameSnapshot, recorded, snapshotOf, type Snapshot } from './snapshot';
////////////////////////////////////////////////////////////////////////////////////////??

const empty: Snapshot = { pages: [], elements: [], formValues: {}, decorations: {}, parts: {} };

describe('the history of a document', () => {
  it('is of what undo brings back, and nothing else', () => {
    expect(snapshotOf({ ...empty, zoom: 2 } as Snapshot)).toEqual(empty);
  });

  it('sees a change in any part', () => {
    expect(isSameSnapshot(empty, { ...empty })).toBe(true);
    for (const part of ['pages', 'elements', 'formValues', 'decorations', 'parts'] as const) {
      expect(isSameSnapshot(empty, { ...empty, [part]: Array.isArray(empty[part]) ? [] : {} })).toBe(false);
    }
  });

  it('forgets what had been undone, and the oldest step once there are too many', () => {
    const steps = Array.from({ length: HISTORY_LIMIT }, () => ({ ...empty }));
    const next = recorded({ past: steps, future: [empty] }, empty);
    expect(next.past).toHaveLength(HISTORY_LIMIT);
    expect(next.past[0]).toBe(steps[1]);
    expect(next.past.at(-1)).toBe(empty);
    expect(next.future).toEqual([]);
  });
});
