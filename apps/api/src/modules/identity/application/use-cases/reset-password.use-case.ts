////////////////////////////////////////////////////////////////////////////////??PACKAGES
import { Inject, Injectable } from '@nestjs/common';
import type { ResetPassword } from '@pdf-editor/contracts';
////////////////////////////////////////////////////////////////////////////////////?INFRA
import { sha256Hex } from '../../../../shared/crypto/secrets';
//////////////////////////////////////////////////////////////////////////////////??TOKENS
import { CLOCK, UNIT_OF_WORK } from '../../../../shared/tokens';
import { EMAIL_TOKEN_REPOSITORY, PASSWORD_HASHER, USER_REPOSITORY } from '../../identity.tokens';
////////////////////////////////////////////////////////////////////////////////////?PORTS
import type { Clock, UnitOfWork } from '../../../../shared/ports';
import type { PasswordHasher } from '../ports/password-hasher.port';
import type { EmailTokenRepository, UserRepository } from '../ports/repositories';
////////////////////////////////////////////////////////////////////////////////?USE-CASES
import { AccountEmails } from '../services/account-emails';
import { Sessions, type SignedIn } from '../services/sessions';
import { WrongPasswords } from '../services/wrong-passwords';
//////////////////////////////////////////////////////////////////////////////////??DOMAIN
import { badLink } from '../../domain/credentials';
////////////////////////////////////////////////////////////////////////////////////////??

/**
 * `POST /api/auth/reset-password`: a new password, for whoever reads the account's email. That shows the address is
 * theirs, so it is confirmed as well. Every session and every other link of the account ends, a stranger's included.
 *
 * The link is looked at before the password is hashed, so that a made-up one costs nothing, and used up after it, so that
 * no transaction is open for the quarter of a second a hash takes.
 */
@Injectable()
export class ResetPasswordUseCase {
  constructor(
    @Inject(EMAIL_TOKEN_REPOSITORY) private readonly tokens: EmailTokenRepository,
    @Inject(USER_REPOSITORY) private readonly users: UserRepository,
    @Inject(PASSWORD_HASHER) private readonly hasher: PasswordHasher,
    @Inject(Sessions) private readonly sessions: Sessions,
    @Inject(WrongPasswords) private readonly wrongPasswords: WrongPasswords,
    @Inject(AccountEmails) private readonly emails: AccountEmails,
    @Inject(UNIT_OF_WORK) private readonly uow: UnitOfWork,
    @Inject(CLOCK) private readonly clock: Clock,
  ) {}

  async execute({ token, password }: ResetPassword): Promise<SignedIn> {
    const now = this.clock.now();
    const tokenHash = sha256Hex(token);
    if (!(await this.tokens.isLive(tokenHash, 'reset', now))) throw badLink('reset');
    const passwordHash = await this.hasher.hash(password);

    const { scope, signedIn } = await this.uow.withTransaction(async tx => {
      const scope = await this.tokens.consume(tokenHash, 'reset', now, tx);
      if (!scope) throw badLink('reset');
      await this.users.setPassword(scope, passwordHash, tx);
      await this.users.confirm(scope, now, tx);
      await this.tokens.deleteAll(scope, tx);
      await this.sessions.closeAll(scope, tx);
      return { scope, signedIn: await this.sessions.open((await this.users.find(scope, tx))!, tx) };
    });
    await this.wrongPasswords.forget(signedIn.account.email);
    await this.emails.resetUsed(scope);
    return signedIn;
  }
}
