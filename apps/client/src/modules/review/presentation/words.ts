//////////////////////////////////////////////////////////////////////////////////??DOMAIN
import { showDate } from '../domain/dates';
import type { Remark } from '../domain/threads';
////////////////////////////////////////////////////////////////////////////////////////??

/** Whom something is from, to somebody who reads it. */
export const whoSaid = ({ author, isFromFile }: Remark): string => author || (isFromFile ? 'No name' : 'You');

/** From here on a change is one, and not the end of the same writing. */
const LATER = 60_000;

export const whenSaid = ({ at, changed }: Remark): string => {
  if (at === undefined) return 'No date';
  return changed !== undefined && changed - at > LATER ? `${showDate(changed)}, changed` : showDate(at);
};
