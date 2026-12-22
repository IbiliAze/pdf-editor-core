////////////////////////////////////////////////////////////////////////////////??PACKAGES
import { Inject, Injectable } from '@nestjs/common';
import { and, asc, eq, gte, isNotNull, isNull } from 'drizzle-orm';
//////////////////////////////////////////////////////////////////////////////////////??DB
import { users } from '../../../db/schema';
import { asExecutor } from '../../../db/unit-of-work';
//////////////////////////////////////////////////////////////////////////////////??TOKENS
import { DB } from '../../../shared/tokens';
////////////////////////////////////////////////////////////////////////////////////?TYPES
import type { Database } from '../../../db/types';
import type { UserScope } from '../../../shared/users';
////////////////////////////////////////////////////////////////////////////////////?PORTS
import type { Tx } from '../../../shared/ports';
import type { AccountDirectory, DirectoryEntry } from '../application/ports/account-directory.port';
import type { AccountRecord, NewAccount, UserRepository } from '../application/ports/repositories';
////////////////////////////////////////////////////////////////////////////////////////??

const recordOf = ({ id: userId, ...row }: typeof users.$inferSelect): AccountRecord => ({ ...row, scope: { userId } });

const entry = { id: users.id, email: users.email, createdAt: users.createdAt };

@Injectable()
export class DrizzleUserRepository implements UserRepository, AccountDirectory {
  constructor(@Inject(DB) private readonly db: Database) {}

  async findByEmail(email: string, tx?: Tx): Promise<AccountRecord | undefined> {
    const [row] = await asExecutor(this.db, tx).select().from(users).where(eq(users.email, email));
    return row && recordOf(row);
  }

  async insert(row: NewAccount, tx?: Tx): Promise<AccountRecord | undefined> {
    const [inserted] = await asExecutor(this.db, tx).insert(users).values(row).onConflictDoNothing({ target: users.email }).returning();
    return inserted && recordOf(inserted);
  }

  async listConfirmed(): Promise<DirectoryEntry[]> {
    return this.db.select(entry).from(users).where(isNotNull(users.verifiedAt)).orderBy(asc(users.createdAt), asc(users.id));
  }

  async listSince(since: Date): Promise<DirectoryEntry[]> {
    return this.db.select(entry).from(users).where(gte(users.createdAt, since)).orderBy(asc(users.createdAt), asc(users.id));
  }

  async find(scope: UserScope, tx?: Tx): Promise<AccountRecord | undefined> {
    const [row] = await asExecutor(this.db, tx).select().from(users).where(eq(users.id, scope.userId));
    return row && recordOf(row);
  }

  async lock(scope: UserScope, tx: Tx): Promise<AccountRecord | undefined> {
    const [row] = await asExecutor(this.db, tx).select().from(users).where(eq(users.id, scope.userId)).for('update');
    return row && recordOf(row);
  }

  async confirm(scope: UserScope, at: Date, tx?: Tx): Promise<boolean> {
    const result = await asExecutor(this.db, tx)
      .update(users)
      .set({ verifiedAt: at })
      .where(and(eq(users.id, scope.userId), isNull(users.verifiedAt)));
    return result.rowCount === 1;
  }

  async setPassword(scope: UserScope, passwordHash: string, tx?: Tx): Promise<void> {
    await asExecutor(this.db, tx).update(users).set({ passwordHash }).where(eq(users.id, scope.userId));
  }

  async delete(scope: UserScope, tx?: Tx): Promise<void> {
    await asExecutor(this.db, tx).delete(users).where(eq(users.id, scope.userId));
  }
}
