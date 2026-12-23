//////////////////////////////////////////////////////////////////////////////////??DOMAIN
import type { ImageAsset } from './images';
import type { SourceFile } from './page';
import type { Snapshot } from './snapshot';
////////////////////////////////////////////////////////////////////////////////////////??

/** A picture without the address that it is shown by, which is another one each time. */
export type StoredAsset = Omit<ImageAsset, 'url'>;

/** A document that was put away, with all that it takes to open it as it was. What could be undone is not in it. */
export interface StoredDocument {
  documentId: string;
  fileName: string;
  /** Unlocked, if they ever were locked, and in the state they were used in. */
  sources: readonly SourceFile[];
  assets: readonly StoredAsset[];
  /** An older release may have kept less than there is now. */
  snapshot: Partial<Snapshot>;
  /** The last number that was given to an element. */
  lastNid?: number;
}
