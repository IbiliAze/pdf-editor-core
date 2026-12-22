////////////////////////////////////////////////////////////////////////////////??PACKAGES
import { Inject, Injectable, type OnModuleInit } from '@nestjs/common';
import type { SignIn } from '@pdf-editor/contracts';
////////////////////////////////////////////////////////////////////////////////////?INFRA
import { randomToken } from '../../../../shared/crypto/secrets';
//////////////////////////////////////////////////////////////////////////////////??TOKENS
import { CLOCK, UNIT_OF_WORK } from '../../../../shared/tokens';
import { PASSWORD_HASHER, USER_REPOSITORY } from '../../identity.tokens';
////////////////////////////////////////////////////////////////////////////////////?PORTS
import type { Clock, UnitOfWork } from '../../../../shared/ports';
import type { PasswordHasher } from '../ports/password-hasher.port';
import type { UserRepository } from '../ports/repositories';
////////////////////////////////////////////////////////////////////////////////?USE-CASES
import { AccountEmails } from '../services/account-emails';
import { Afterwards } from '../services/afterwards';
import { Sessions, type SignedIn } from '../services/sessions';
import { WrongPasswords } from '../services/wrong-passwords';
//////////////////////////////////////////////////////////////////////////////////??DOMAIN
import { signInFailed } from '../../domain/credentials';
////////////////////////////////////////////////////////////////////////////////////////??

/**
 * `POST /api/auth/login`: an email and its password for a new session.
 *
 * An account whose link was never opened is refused, and counted, exactly as a wrong password is. Otherwise somebody
 * could sign up with a stranger's address and then sign in: it would work, or be counted differently, only if the
 * address had no account before. If the password was right its owner is sent the link again, which only they see.
 */
@Injectable()
export class SignInUseCase implements OnModuleInit {
  /**
   * Compared against when no account has the email, so that answer takes as long as a wrong password and says nothing of
   * which emails are registered. Hashed as the use case is made, and waited for at boot, so no sign-in waits for it.
   */
  private readonly placeholderHash: Promise<string>;

  constructor(
    @Inject(USER_REPOSITORY) private readonly users: UserRepository,
    @Inject(WrongPasswords) private readonly wrongPasswords: WrongPasswords,
    @Inject(Sessions) private readonly sessions: Sessions,
    @Inject(AccountEmails) private readonly emails: AccountEmails,
    @Inject(Afterwards) private readonly afterwards: Afterwards,
    @Inject(UNIT_OF_WORK) private readonly uow: UnitOfWork,
    @Inject(PASSWORD_HASHER) private readonly hasher: PasswordHasher,
    @Inject(CLOCK) private readonly clock: Clock,
  ) {
    this.placeholderHash = this.hasher.hash(randomToken());
  }

  async onModuleInit(): Promise<void> {
    await this.placeholderHash;
  }

  async execute({ email, password }: SignIn): Promise<SignedIn> {
    const account = await this.users.findByEmail(email);
    const mayEnter = await this.wrongPasswords.checkSignIn(email, this.clock.now(), async () => {
      const matches = await this.hasher.verify(password, account?.passwordHash ?? (await this.placeholderHash));
      if (!matches || !account) return false;
      if (account.verifiedAt) return true;
      this.afterwards.run('Sending the link again', () => this.emails.confirm(account));
      return false;
    });
    if (!mayEnter || !account) throw signInFailed();
    return this.uow.withTransaction(async tx => {
      // A new password may have been set while this one waited to be compared. It ended every session, so none is opened
      // with the old one after it: the row is locked, and what was compared must still be what is kept.
      const current = await this.users.lock(account.scope, tx);
      if (current?.passwordHash !== account.passwordHash) throw signInFailed();
      return this.sessions.open(current, tx);
    });
  }
}
