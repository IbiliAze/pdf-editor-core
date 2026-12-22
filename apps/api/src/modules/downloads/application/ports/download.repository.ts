////////////////////////////////////////////////////////////////////////////////////?TYPES
import type { UserScope } from '../../../../shared/users';
////////////////////////////////////////////////////////////////////////////////////////??

/** All that is known of a document: what its file is called, how many pages it has and how large it is. */
export interface DownloadRecord {
  readonly id: string;
  readonly filename: string;
  readonly pageCount: number;
  readonly byteSize: number;
  readonly createdAt: Date;
}

export interface DownloadRepository {
  insert(scope: UserScope, row: DownloadRecord): Promise<void>;
  /** Newest first. */
  list(scope: UserScope, limit: number): Promise<DownloadRecord[]>;
}
