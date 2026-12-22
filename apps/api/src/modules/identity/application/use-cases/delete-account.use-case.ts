////////////////////////////////////////////////////////////////////////////////??PACKAGES
import { Inject, Injectable } from '@nestjs/common';
import type { DeleteAccount } from '@pdf-editor/contracts';
//////////////////////////////////////////////////////////////////////////////////??TOKENS
import { ACCOUNT_ERASERS, CLOCK, UNIT_OF_WORK } from '../../../../shared/tokens';
import { PASSWORD_HASHER, USER_REPOSITORY } from '../../identity.tokens';
////////////////////////////////////////////////////////////////////////////////////?PORTS
import type { AccountEraser, Clock, UnitOfWork } from '../../../../shared/ports';
import type { PasswordHasher } from '../ports/password-hasher.port';
import type { UserRepository } from '../ports/repositories';
////////////////////////////////////////////////////////////////////////////////?USE-CASES
import { AccountEmails } from '../services/account-emails';
import { WrongPasswords } from '../services/wrong-passwords';
//////////////////////////////////////////////////////////////////////////////////??DOMAIN
import { passwordWrong, unauthenticated } from '../../domain/credentials';
import type { SessionPrincipal } from '../../domain/principal';
////////////////////////////////////////////////////////////////////////////////////////??

/**
 * `POST /api/auth/delete-account`: the account and everything kept of it. The password is asked for again, so that a
 * borrowed laptop cannot close somebody's account, and counted, so that a stolen session cannot guess at it.
 *
 * One serializable transaction: the account's row is locked, so nothing can be added to it meanwhile, every other context
 * erases its own rows (`ACCOUNT_ERASERS`), and the account goes last, with its sessions and links.
 */
@Injectable()
export class DeleteAccountUseCase {
  constructor(
    @Inject(USER_REPOSITORY) private readonly users: UserRepository,
    @Inject(PASSWORD_HASHER) private readonly hasher: PasswordHasher,
    @Inject(WrongPasswords) private readonly wrongPasswords: WrongPasswords,
    @Inject(ACCOUNT_ERASERS) private readonly erasers: readonly AccountEraser[],
    @Inject(AccountEmails) private readonly emails: AccountEmails,
    @Inject(UNIT_OF_WORK) private readonly uow: UnitOfWork,
    @Inject(CLOCK) private readonly clock: Clock,
  ) {}

  async execute({ scope }: SessionPrincipal, { password }: DeleteAccount): Promise<void> {
    const account = await this.users.find(scope);
    // Deleted in another tab between the guard and here.
    if (!account) throw unauthenticated();
    if (!(await this.wrongPasswords.checkCurrent(scope, this.clock.now(), () => this.hasher.verify(password, account.passwordHash)))) throw passwordWrong();

    await this.uow.withSerializable(async tx => {
      // Gone in another tab, or given a new password while the old one was compared, which ended this session too.
      if ((await this.users.lock(scope, tx))?.passwordHash !== account.passwordHash) throw unauthenticated();
      for (const eraser of this.erasers) await eraser.erase(scope, tx);
      await this.users.delete(scope, tx);
    });
    this.emails.deleted(account);
  }
}
