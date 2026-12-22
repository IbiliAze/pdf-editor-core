////////////////////////////////////////////////////////////////////////////////??PACKAGES
import { Inject, Injectable } from '@nestjs/common';
import { and, eq, gt, lt, sql } from 'drizzle-orm';
//////////////////////////////////////////////////////////////////////////////////////??DB
import { attemptCounters } from '../../../db/schema';
//////////////////////////////////////////////////////////////////////////////////??TOKENS
import { DB } from '../../../shared/tokens';
////////////////////////////////////////////////////////////////////////////////////?TYPES
import type { Database } from '../../../db/types';
////////////////////////////////////////////////////////////////////////////////////?PORTS
import type { AttemptCounterRepository } from '../application/ports/repositories';
////////////////////////////////////////////////////////////////////////////////////////??

/** Outside any transaction, each statement its own: a refusal that rolled its count back would count nothing. */
@Injectable()
export class DrizzleAttemptCounterRepository implements AttemptCounterRepository {
  constructor(@Inject(DB) private readonly db: Database) {}

  /**
   * One upsert: concurrent requests queue on the row's lock, and none reads a count another is about to change. Both
   * expressions of the conflict branch see the row as it was, so the window and the count agree.
   */
  async bump(key: string, now: Date, windowMs: number): Promise<{ readonly count: number; readonly endsAt: Date }> {
    const at = sql`${now.toISOString()}::timestamptz`;
    const isOver = sql`${attemptCounters.windowStartedAt} <= ${new Date(now.getTime() - windowMs).toISOString()}::timestamptz`;
    const [row] = await this.db
      .insert(attemptCounters)
      .values({ key, count: 1, windowStartedAt: now })
      .onConflictDoUpdate({
        target: attemptCounters.key,
        set: {
          count: sql`case when ${isOver} then 1 else ${attemptCounters.count} + 1 end`,
          windowStartedAt: sql`case when ${isOver} then ${at} else ${attemptCounters.windowStartedAt} end`,
        },
      })
      .returning({ count: attemptCounters.count, startedAt: attemptCounters.windowStartedAt });
    const { count, startedAt } = row!;
    return { count, endsAt: new Date(startedAt.getTime() + windowMs) };
  }

  async takeBack(key: string): Promise<void> {
    await this.db
      .update(attemptCounters)
      .set({ count: sql`${attemptCounters.count} - 1` })
      .where(and(eq(attemptCounters.key, key), gt(attemptCounters.count, 0)));
  }

  async clear(key: string): Promise<void> {
    await this.db.delete(attemptCounters).where(eq(attemptCounters.key, key));
  }

  async deleteStartedBefore(before: Date): Promise<number> {
    const result = await this.db.delete(attemptCounters).where(lt(attemptCounters.windowStartedAt, before));
    return result.rowCount ?? 0;
  }
}
