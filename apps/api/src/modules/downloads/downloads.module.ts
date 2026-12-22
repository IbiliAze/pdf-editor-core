////////////////////////////////////////////////////////////////////////////////??PACKAGES
import { Module } from '@nestjs/common';
////////////////////////////////////////////////////////////////////////////////////?INFRA
import { IdentityModule } from '../identity/identity.module';
import { DrizzleDownloadRepository } from './infrastructure/drizzle-download.repository';
////////////////////////////////////////////////////////////////////////////??PRESENTATION
import { DownloadsController } from './presentation/downloads.controller';
//////////////////////////////////////////////////////////////////////////////////??TOKENS
import { DOWNLOADS_ERASER, DOWNLOAD_COUNTS, DOWNLOAD_REPOSITORY } from './downloads.tokens';
////////////////////////////////////////////////////////////////////////////////?USE-CASES
import { ListDownloadsUseCase } from './application/use-cases/list-downloads.use-case';
import { RecordDownloadUseCase } from './application/use-cases/record-download.use-case';
////////////////////////////////////////////////////////////////////////////////////////??

/** That documents were downloaded: names and numbers, and never a document. */
@Module({
  imports: [IdentityModule],
  controllers: [DownloadsController],
  providers: [
    { provide: DOWNLOAD_REPOSITORY, useClass: DrizzleDownloadRepository },
    { provide: DOWNLOAD_COUNTS, useExisting: DOWNLOAD_REPOSITORY },
    { provide: DOWNLOADS_ERASER, useExisting: DOWNLOAD_REPOSITORY },
    RecordDownloadUseCase,
    ListDownloadsUseCase,
  ],
  exports: [DOWNLOAD_COUNTS, DOWNLOADS_ERASER],
})
export class DownloadsModule {}
