////////////////////////////////////////////////////////////////////////////////??PACKAGES
import { Inject, Injectable } from '@nestjs/common';
import type { DownloadListQuery } from '@pdf-editor/contracts';
//////////////////////////////////////////////////////////////////////////////////??TOKENS
import { DOWNLOAD_REPOSITORY } from '../../downloads.tokens';
////////////////////////////////////////////////////////////////////////////////////?TYPES
import type { UserScope } from '../../../../shared/users';
////////////////////////////////////////////////////////////////////////////////////?PORTS
import type { DownloadRecord, DownloadRepository } from '../ports/download.repository';
////////////////////////////////////////////////////////////////////////////////////////??

/** `GET /api/downloads`: the account's own, newest first. */
@Injectable()
export class ListDownloadsUseCase {
  constructor(@Inject(DOWNLOAD_REPOSITORY) private readonly downloads: DownloadRepository) {}

  execute(scope: UserScope, { limit }: DownloadListQuery): Promise<DownloadRecord[]> {
    return this.downloads.list(scope, limit);
  }
}
