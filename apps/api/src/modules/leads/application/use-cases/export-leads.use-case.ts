////////////////////////////////////////////////////////////////////////////////??PACKAGES
import { Inject, Injectable } from '@nestjs/common';
//////////////////////////////////////////////////////////////////////////////////??TOKENS
import { DOWNLOAD_COUNTS } from '../../../downloads/downloads.tokens';
import { ACCOUNT_DIRECTORY } from '../../../identity/identity.tokens';
import { LEAD_REPOSITORY } from '../../leads.tokens';
////////////////////////////////////////////////////////////////////////////////////?PORTS
import type { DownloadCounts } from '../../../downloads/application/ports/download-counts.port';
import type { AccountDirectory } from '../../../identity/application/ports/account-directory.port';
import type { LeadRepository } from '../ports/lead.repository';
//////////////////////////////////////////////////////////////////////////////////??DOMAIN
import { leadLines } from '../../domain/lead-list';
////////////////////////////////////////////////////////////////////////////////////////??

/**
 * `pnpm leads`: the people who asked to hear from Eight Mile, as CSV. Only confirmed accounts, so that every address is
 * known to be its owner's, and nobody is written to because a stranger typed their address.
 */
@Injectable()
export class ExportLeadsUseCase {
  constructor(
    @Inject(LEAD_REPOSITORY) private readonly leads: LeadRepository,
    @Inject(ACCOUNT_DIRECTORY) private readonly accounts: AccountDirectory,
    @Inject(DOWNLOAD_COUNTS) private readonly downloads: DownloadCounts,
  ) {}

  async execute(): Promise<string[]> {
    const [rows, confirmed, counts] = await Promise.all([this.leads.listWantingNews(), this.accounts.listConfirmed(), this.downloads.byAccount()]);
    const accountOf = new Map(confirmed.map(account => [account.id, account]));
    return leadLines(
      rows.flatMap(({ userId, optedInAt, source }) => {
        const account = accountOf.get(userId);
        return account ? [{ email: account.email, createdAt: account.createdAt, optedInAt, source, downloads: counts.get(userId) ?? 0 }] : [];
      }),
    );
  }
}
