////////////////////////////////////////////////////////////////////////////////??PACKAGES
import { Inject, Injectable } from '@nestjs/common';
import type { RecordDownload } from '@pdf-editor/contracts';
//////////////////////////////////////////////////////////////////////////////////??TOKENS
import { CLOCK, ID_GENERATOR } from '../../../../shared/tokens';
import { DOWNLOAD_REPOSITORY } from '../../downloads.tokens';
////////////////////////////////////////////////////////////////////////////////////?TYPES
import type { UserScope } from '../../../../shared/users';
////////////////////////////////////////////////////////////////////////////////////?PORTS
import type { Clock, IdGenerator } from '../../../../shared/ports';
import type { DownloadRepository } from '../ports/download.repository';
////////////////////////////////////////////////////////////////////////////////////////??

/** `POST /api/downloads`: a document was saved on somebody's own computer. The document itself is never sent. */
@Injectable()
export class RecordDownloadUseCase {
  constructor(
    @Inject(DOWNLOAD_REPOSITORY) private readonly downloads: DownloadRepository,
    @Inject(ID_GENERATOR) private readonly ids: IdGenerator,
    @Inject(CLOCK) private readonly clock: Clock,
  ) {}

  execute(scope: UserScope, { filename, pageCount, byteSize }: RecordDownload): Promise<void> {
    return this.downloads.insert(scope, { id: this.ids.next(), filename, pageCount, byteSize, createdAt: this.clock.now() });
  }
}
