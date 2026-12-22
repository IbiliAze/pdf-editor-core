////////////////////////////////////////////////////////////////////////////////??PACKAGES
import { Inject, Injectable } from '@nestjs/common';
//////////////////////////////////////////////////////////////////////////////////??TOKENS
import { ACCOUNT_DIRECTORY } from '../../identity.tokens';
////////////////////////////////////////////////////////////////////////////////////?PORTS
import type { AccountDirectory, DirectoryEntry } from '../ports/account-directory.port';
////////////////////////////////////////////////////////////////////////////////////////??

/** `pnpm accounts:since <time>`: who signed up since, for when an earlier copy of the accounts has to be gone back to. */
@Injectable()
export class ListNewAccountsUseCase {
  constructor(@Inject(ACCOUNT_DIRECTORY) private readonly directory: AccountDirectory) {}

  execute(since: Date): Promise<DirectoryEntry[]> {
    return this.directory.listSince(since);
  }
}
