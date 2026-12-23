////////////////////////////////////////////////////////////////////////////////??CONTEXTS
import type { Snapshot } from '../../document/domain';
////////////////////////////////////////////////////////////////////////////////////////??

/** Finds which of these ids are named anywhere in a value, and takes them off the list. */
const findIn = (value: unknown, sought: Set<string>, found: Set<string>): void => {
  if (!sought.size) return;
  if (typeof value === 'string') {
    if (sought.delete(value)) found.add(value);
  } else if (Array.isArray(value)) {
    for (const item of value) findIn(item, sought, found);
  } else if (typeof value === 'object' && value !== null) {
    for (const [key, item] of Object.entries(value)) {
      findIn(key, sought, found);
      findIn(item, sought, found);
    }
  }
};

/**
 * The files and pictures that a document needs, of all that came in while it was open. One that was added and taken out again
 * stays at hand for a step back, and is not kept in the browser: somebody took it out. Each context names them in its own
 * way, so every value is looked at.
 */
export const idsInUse = (snapshot: Snapshot, ids: Iterable<string>): Set<string> => {
  const sought = new Set(ids);
  const found = new Set<string>();
  // The pages first, which name nearly all of them.
  findIn(snapshot, sought, found);
  return found;
};
