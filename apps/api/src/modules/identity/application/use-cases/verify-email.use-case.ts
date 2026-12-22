////////////////////////////////////////////////////////////////////////////////??PACKAGES
import { Inject, Injectable } from '@nestjs/common';
import type { VerifyEmail } from '@pdf-editor/contracts';
////////////////////////////////////////////////////////////////////////////////////?INFRA
import { sha256Hex } from '../../../../shared/crypto/secrets';
//////////////////////////////////////////////////////////////////////////////////??TOKENS
import { CLOCK, UNIT_OF_WORK } from '../../../../shared/tokens';
import { EMAIL_TOKEN_REPOSITORY, USER_REPOSITORY } from '../../identity.tokens';
////////////////////////////////////////////////////////////////////////////////////?PORTS
import type { Clock, UnitOfWork } from '../../../../shared/ports';
import type { EmailTokenRepository, UserRepository } from '../ports/repositories';
////////////////////////////////////////////////////////////////////////////////?USE-CASES
import { AccountEmails } from '../services/account-emails';
import { Sessions, type SignedIn } from '../services/sessions';
//////////////////////////////////////////////////////////////////////////////////??DOMAIN
import { badLink } from '../../domain/credentials';
////////////////////////////////////////////////////////////////////////////////////////??

/**
 * `POST /api/auth/verify`: the link in the first email. It signs its reader in, which is what makes opening it in another
 * tab or on another device finish the job there. Welcomed once, by the link that confirmed the address.
 */
@Injectable()
export class VerifyEmailUseCase {
  constructor(
    @Inject(EMAIL_TOKEN_REPOSITORY) private readonly tokens: EmailTokenRepository,
    @Inject(USER_REPOSITORY) private readonly users: UserRepository,
    @Inject(Sessions) private readonly sessions: Sessions,
    @Inject(AccountEmails) private readonly emails: AccountEmails,
    @Inject(UNIT_OF_WORK) private readonly uow: UnitOfWork,
    @Inject(CLOCK) private readonly clock: Clock,
  ) {}

  async execute({ token }: VerifyEmail): Promise<SignedIn> {
    const now = this.clock.now();
    const { signedIn, account, isNew } = await this.uow.withTransaction(async tx => {
      const scope = await this.tokens.consume(sha256Hex(token), 'verify', now, tx);
      if (!scope) throw badLink('verify');
      const isNew = await this.users.confirm(scope, now, tx);
      const account = (await this.users.find(scope, tx))!;
      return { signedIn: await this.sessions.open(account, tx), account, isNew };
    });
    if (isNew) this.emails.welcome(account);
    return signedIn;
  }
}
