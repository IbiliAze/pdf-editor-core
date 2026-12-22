////////////////////////////////////////////////////////////////////////////////??PACKAGES
import { Global, Module } from '@nestjs/common';
////////////////////////////////////////////////////////////////////////////////////?INFRA
import { DownloadsModule } from '../downloads/downloads.module';
import { IdentityModule } from '../identity/identity.module';
import { DrizzleLeadRepository } from './infrastructure/drizzle-lead.repository';
//////////////////////////////////////////////////////////////////////////////////??TOKENS
import { LEAD_BOOK } from '../../shared/tokens';
import { LEADS_ERASER, LEAD_REPOSITORY } from './leads.tokens';
////////////////////////////////////////////////////////////////////////////////?USE-CASES
import { ExportLeadsUseCase } from './application/use-cases/export-leads.use-case';
////////////////////////////////////////////////////////////////////////////////////////??

/** Who asked for news from Eight Mile. Global for the kernel's `LEAD_BOOK`, so that `identity` need not name this context. */
@Global()
@Module({
  imports: [IdentityModule, DownloadsModule],
  providers: [
    { provide: LEAD_REPOSITORY, useClass: DrizzleLeadRepository },
    { provide: LEAD_BOOK, useExisting: LEAD_REPOSITORY },
    { provide: LEADS_ERASER, useExisting: LEAD_REPOSITORY },
    ExportLeadsUseCase,
  ],
  exports: [LEAD_BOOK, LEADS_ERASER],
})
export class LeadsModule {}
