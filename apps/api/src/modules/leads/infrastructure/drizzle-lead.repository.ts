////////////////////////////////////////////////////////////////////////////////??PACKAGES
import { Inject, Injectable } from '@nestjs/common';
import { eq, isNotNull } from 'drizzle-orm';
//////////////////////////////////////////////////////////////////////////////////////??DB
import { leadProfiles } from '../../../db/schema';
import { asExecutor } from '../../../db/unit-of-work';
//////////////////////////////////////////////////////////////////////////////////??TOKENS
import { DB } from '../../../shared/tokens';
////////////////////////////////////////////////////////////////////////////////////?TYPES
import type { Database } from '../../../db/types';
import type { UserScope } from '../../../shared/users';
////////////////////////////////////////////////////////////////////////////////////?PORTS
import type { AccountEraser, LeadBook, Tx } from '../../../shared/ports';
import type { LeadRepository, LeadRow } from '../application/ports/lead.repository';
////////////////////////////////////////////////////////////////////////////////////////??

@Injectable()
export class DrizzleLeadRepository implements LeadBook, LeadRepository, AccountEraser {
  constructor(@Inject(DB) private readonly db: Database) {}

  async open(scope: UserScope, { wantsNews, source, at }: { readonly wantsNews: boolean; readonly source: string | null; readonly at: Date }, tx: Tx): Promise<void> {
    await asExecutor(this.db, tx)
      .insert(leadProfiles)
      .values({ userId: scope.userId, optedInAt: wantsNews ? at : null, signupSource: source });
  }

  async wantsNews(scope: UserScope, tx?: Tx): Promise<boolean> {
    const [row] = await asExecutor(this.db, tx).select({ optedInAt: leadProfiles.optedInAt }).from(leadProfiles).where(eq(leadProfiles.userId, scope.userId));
    return Boolean(row?.optedInAt);
  }

  async setWantsNews(scope: UserScope, wantsNews: boolean, at: Date, tx?: Tx): Promise<void> {
    await asExecutor(this.db, tx)
      .update(leadProfiles)
      .set({ optedInAt: wantsNews ? at : null })
      .where(eq(leadProfiles.userId, scope.userId));
  }

  async listWantingNews(): Promise<LeadRow[]> {
    const rows = await this.db.select().from(leadProfiles).where(isNotNull(leadProfiles.optedInAt));
    return rows.map(({ userId, optedInAt, signupSource }) => ({ userId, optedInAt: optedInAt!, source: signupSource }));
  }

  async erase(scope: UserScope, tx: Tx): Promise<void> {
    await asExecutor(this.db, tx).delete(leadProfiles).where(eq(leadProfiles.userId, scope.userId));
  }
}
