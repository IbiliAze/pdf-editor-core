////////////////////////////////////////////////////////////////////////////////??PACKAGES
import { Body, Controller, Get, Inject, Post, Query, UseGuards } from '@nestjs/common';
import { ROUTES, type Download, type DownloadListQuery, type RecordDownload, type ResponseOf } from '@pdf-editor/contracts';
////////////////////////////////////////////////////////////////////////////??PRESENTATION
import { CurrentAccount, type SessionPrincipal } from '../../identity/presentation/authenticated';
import { SessionGuard } from '../../identity/presentation/session.guard';
//////////////////////////////////////////////////////////////////////////////////??SHARED
import { mountPath } from '../../../shared/http/routes';
import { wireTime } from '../../../shared/http/serialize';
import { zodPipe } from '../../../shared/http/zod-validation.pipe';
////////////////////////////////////////////////////////////////////////////////////?PORTS
import type { DownloadRecord } from '../application/ports/download.repository';
////////////////////////////////////////////////////////////////////////////////?USE-CASES
import { ListDownloadsUseCase } from '../application/use-cases/list-downloads.use-case';
import { RecordDownloadUseCase } from '../application/use-cases/record-download.use-case';
////////////////////////////////////////////////////////////////////////////////////////??

const toDownload = ({ createdAt, ...row }: DownloadRecord): Download => ({ ...row, createdAt: wireTime(createdAt) });

@Controller()
@UseGuards(SessionGuard)
export class DownloadsController {
  constructor(
    @Inject(RecordDownloadUseCase) private readonly recordDownload: RecordDownloadUseCase,
    @Inject(ListDownloadsUseCase) private readonly listDownloads: ListDownloadsUseCase,
  ) {}

  @Post(mountPath(ROUTES.recordDownload))
  async record(@CurrentAccount() { scope }: SessionPrincipal, @Body(zodPipe(ROUTES.recordDownload.body)) body: RecordDownload): Promise<ResponseOf<'recordDownload'>> {
    await this.recordDownload.execute(scope, body);
    return { ok: true };
  }

  @Get(mountPath(ROUTES.listDownloads))
  async list(@CurrentAccount() { scope }: SessionPrincipal, @Query(zodPipe(ROUTES.listDownloads.query)) query: DownloadListQuery): Promise<ResponseOf<'listDownloads'>> {
    return { downloads: (await this.listDownloads.execute(scope, query)).map(toDownload) };
  }
}
