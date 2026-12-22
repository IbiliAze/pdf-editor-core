////////////////////////////////////////////////////////////////////////////////??PACKAGES
import { Inject, Injectable } from '@nestjs/common';
import { and, eq, gt, lte } from 'drizzle-orm';
//////////////////////////////////////////////////////////////////////////////////////??DB
import { sessions, users } from '../../../db/schema';
import { asExecutor } from '../../../db/unit-of-work';
//////////////////////////////////////////////////////////////////////////////////??TOKENS
import { DB } from '../../../shared/tokens';
////////////////////////////////////////////////////////////////////////////////////?TYPES
import type { Database } from '../../../db/types';
import type { UserScope } from '../../../shared/users';
////////////////////////////////////////////////////////////////////////////////////?PORTS
import type { Tx } from '../../../shared/ports';
import type { SessionRepository } from '../application/ports/repositories';
//////////////////////////////////////////////////////////////////////////////////??DOMAIN
import type { SessionPrincipal } from '../domain/principal';
////////////////////////////////////////////////////////////////////////////////////////??

@Injectable()
export class DrizzleSessionRepository implements SessionRepository {
  constructor(@Inject(DB) private readonly db: Database) {}

  async insert(scope: UserScope, row: { readonly id: string; readonly tokenHash: string; readonly createdAt: Date; readonly expiresAt: Date }, tx?: Tx): Promise<void> {
    await asExecutor(this.db, tx)
      .insert(sessions)
      .values({ ...row, userId: scope.userId });
  }

  async findLiveByHash(tokenHash: string, now: Date, tx?: Tx): Promise<SessionPrincipal | undefined> {
    const [row] = await asExecutor(this.db, tx)
      .select({ userId: users.id, email: users.email, verifiedAt: users.verifiedAt, createdAt: users.createdAt })
      .from(sessions)
      .innerJoin(users, eq(users.id, sessions.userId))
      .where(and(eq(sessions.tokenHash, tokenHash), gt(sessions.expiresAt, now)));
    if (!row) return undefined;
    const { userId, ...account } = row;
    return { ...account, scope: { userId } };
  }

  async deleteByHash(tokenHash: string, tx?: Tx): Promise<void> {
    await asExecutor(this.db, tx).delete(sessions).where(eq(sessions.tokenHash, tokenHash));
  }

  async deleteAll(scope: UserScope, tx?: Tx): Promise<void> {
    await asExecutor(this.db, tx).delete(sessions).where(eq(sessions.userId, scope.userId));
  }

  async deleteExpired(now: Date, tx?: Tx): Promise<number> {
    const result = await asExecutor(this.db, tx).delete(sessions).where(lte(sessions.expiresAt, now));
    return result.rowCount ?? 0;
  }
}
