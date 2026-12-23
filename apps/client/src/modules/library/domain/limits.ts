//////////////////////////////////////////////////////////////////////////////////??DOMAIN
import { isDear } from './record';
////////////////////////////////////////////////////////////////////////////////////////??

const MB = 1024 * 1024;

/** A larger document is not kept. */
export const LARGEST_MB = 100;
/** All that are kept, together. */
export const ROOM_MB = 300;

export const LARGEST = LARGEST_MB * MB;
export const ROOM = ROOM_MB * MB;

/** Why a document is not kept. */
export type Refusal = 'protected' | 'large';

/**
 * A file that was locked is open here only because somebody knew its password, and what is kept is what is worked with: the
 * unlocked bytes. So a document with one in it, whatever is shown of it, is never kept.
 */
export const hasProtected = (sources: readonly { encrypted: boolean }[]): boolean => sources.some(({ encrypted }) => encrypted);

export const refusalOf = (sources: readonly { encrypted: boolean }[], bytes: number): Refusal | null => {
  if (hasProtected(sources)) return 'protected';
  return bytes > LARGEST ? 'large' : null;
};

interface Taking {
  id: string;
  bytes: number;
  savedAt: number;
  /** Something of it is nowhere else. */
  isDear: boolean;
}

const takingOf = (record: unknown): Taking | null => {
  const { id, bytes, savedAt, work, typed } = (record ?? {}) as Partial<Taking & { work: unknown; typed: unknown }>;
  return typeof id === 'string' ? { id, bytes: Number(bytes) || 0, savedAt: Number(savedAt) || 0, isDear: isDear({ work, typed }) } : null;
};

/**
 * Which of the others have to go for this one to fit: those that were left alone for longest, but none that is open, and none
 * whose changes are nowhere else. Null when there is no room without them. What is open in other tabs does not count against
 * it then: it goes on being used, and makes room once it is closed.
 */
export const toMakeRoom = (records: readonly unknown[], { id, bytes }: Pick<Taking, 'id' | 'bytes'>, open: ReadonlySet<string>): string[] | null => {
  const others = records.flatMap(record => takingOf(record) ?? []).filter(other => other.id !== id);
  let taken = others.reduce((sum, other) => sum + other.bytes, bytes);
  const leaving: string[] = [];
  for (const other of others.filter(other => !other.isDear && !open.has(other.id)).sort((a, b) => a.savedAt - b.savedAt)) {
    if (taken <= ROOM) break;
    taken -= other.bytes;
    leaving.push(other.id);
  }
  const inUse = others.reduce((sum, other) => sum + (open.has(other.id) ? other.bytes : 0), 0);
  return taken - inUse <= ROOM ? leaving : null;
};
