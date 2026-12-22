////////////////////////////////////////////////////////////////////////////////??PACKAGES
import { Inject, Injectable } from '@nestjs/common';
import { count, desc, eq } from 'drizzle-orm';
//////////////////////////////////////////////////////////////////////////////////////??DB
import { downloads } from '../../../db/schema';
import { asExecutor } from '../../../db/unit-of-work';
//////////////////////////////////////////////////////////////////////////////////??TOKENS
import { DB } from '../../../shared/tokens';
////////////////////////////////////////////////////////////////////////////////////?TYPES
import type { Database } from '../../../db/types';
import type { UserScope } from '../../../shared/users';
////////////////////////////////////////////////////////////////////////////////////?PORTS
import type { AccountEraser, Tx } from '../../../shared/ports';
import type { DownloadCounts } from '../application/ports/download-counts.port';
import type { DownloadRecord, DownloadRepository } from '../application/ports/download.repository';
////////////////////////////////////////////////////////////////////////////////////////??

@Injectable()
export class DrizzleDownloadRepository implements DownloadRepository, DownloadCounts, AccountEraser {
  constructor(@Inject(DB) private readonly db: Database) {}

  async insert(scope: UserScope, row: DownloadRecord): Promise<void> {
    await this.db.insert(downloads).values({ ...row, userId: scope.userId });
  }

  async list(scope: UserScope, limit: number): Promise<DownloadRecord[]> {
    return this.db
      .select({ id: downloads.id, filename: downloads.filename, pageCount: downloads.pageCount, byteSize: downloads.byteSize, createdAt: downloads.createdAt })
      .from(downloads)
      .where(eq(downloads.userId, scope.userId))
      .orderBy(desc(downloads.createdAt), desc(downloads.id))
      .limit(limit);
  }

  async byAccount(): Promise<ReadonlyMap<string, number>> {
    const rows = await this.db.select({ userId: downloads.userId, n: count() }).from(downloads).groupBy(downloads.userId);
    return new Map(rows.map(({ userId, n }) => [userId, n]));
  }

  async erase(scope: UserScope, tx: Tx): Promise<void> {
    await asExecutor(this.db, tx).delete(downloads).where(eq(downloads.userId, scope.userId));
  }
}
