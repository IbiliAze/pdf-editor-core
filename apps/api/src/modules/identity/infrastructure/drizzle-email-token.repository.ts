////////////////////////////////////////////////////////////////////////////////??PACKAGES
import { Inject, Injectable } from '@nestjs/common';
import type { EmailTokenKind } from '@pdf-editor/contracts';
import { and, eq, gt, lte } from 'drizzle-orm';
//////////////////////////////////////////////////////////////////////////////////////??DB
import { emailTokens } from '../../../db/schema';
import { asExecutor } from '../../../db/unit-of-work';
//////////////////////////////////////////////////////////////////////////////////??TOKENS
import { DB } from '../../../shared/tokens';
////////////////////////////////////////////////////////////////////////////////////?TYPES
import type { Database } from '../../../db/types';
import type { UserScope } from '../../../shared/users';
////////////////////////////////////////////////////////////////////////////////////?PORTS
import type { Tx } from '../../../shared/ports';
import type { EmailTokenRepository, NewLink } from '../application/ports/repositories';
////////////////////////////////////////////////////////////////////////////////////////??

const live = (tokenHash: string, kind: EmailTokenKind, now: Date) => and(eq(emailTokens.tokenHash, tokenHash), eq(emailTokens.kind, kind), gt(emailTokens.expiresAt, now));

@Injectable()
export class DrizzleEmailTokenRepository implements EmailTokenRepository {
  constructor(@Inject(DB) private readonly db: Database) {}

  async replace(scope: UserScope, row: NewLink, tx?: Tx): Promise<void> {
    await asExecutor(this.db, tx)
      .insert(emailTokens)
      .values({ ...row, userId: scope.userId })
      .onConflictDoUpdate({ target: [emailTokens.userId, emailTokens.kind], set: row });
  }

  /** One statement, so that a link made at the same moment is not written over. */
  async addUnlessLive(scope: UserScope, row: NewLink, tx?: Tx): Promise<boolean> {
    const result = await asExecutor(this.db, tx)
      .insert(emailTokens)
      .values({ ...row, userId: scope.userId })
      .onConflictDoUpdate({ target: [emailTokens.userId, emailTokens.kind], set: row, setWhere: lte(emailTokens.expiresAt, row.createdAt) });
    return result.rowCount === 1;
  }

  async isLive(tokenHash: string, kind: EmailTokenKind, now: Date, tx?: Tx): Promise<boolean> {
    const rows = await asExecutor(this.db, tx).select({ id: emailTokens.id }).from(emailTokens).where(live(tokenHash, kind, now));
    return rows.length > 0;
  }

  async consume(tokenHash: string, kind: EmailTokenKind, now: Date, tx?: Tx): Promise<UserScope | undefined> {
    const [row] = await asExecutor(this.db, tx).delete(emailTokens).where(live(tokenHash, kind, now)).returning({ userId: emailTokens.userId });
    return row;
  }

  async deleteAll(scope: UserScope, tx?: Tx): Promise<void> {
    await asExecutor(this.db, tx).delete(emailTokens).where(eq(emailTokens.userId, scope.userId));
  }

  async deleteExpired(now: Date, tx?: Tx): Promise<number> {
    const result = await asExecutor(this.db, tx).delete(emailTokens).where(lte(emailTokens.expiresAt, now));
    return result.rowCount ?? 0;
  }
}
