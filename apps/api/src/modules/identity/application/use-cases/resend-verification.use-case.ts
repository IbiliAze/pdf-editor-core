////////////////////////////////////////////////////////////////////////////////??PACKAGES
import { Inject, Injectable } from '@nestjs/common';
import type { ResendVerification } from '@pdf-editor/contracts';
//////////////////////////////////////////////////////////////////////////////////??TOKENS
import { USER_REPOSITORY } from '../../identity.tokens';
////////////////////////////////////////////////////////////////////////////////////?PORTS
import type { UserRepository } from '../ports/repositories';
////////////////////////////////////////////////////////////////////////////////?USE-CASES
import { AccountEmails } from '../services/account-emails';
import { Afterwards } from '../services/afterwards';
import { Sessions } from '../services/sessions';
//////////////////////////////////////////////////////////////////////////////////??DOMAIN
import { unauthenticated } from '../../domain/credentials';
////////////////////////////////////////////////////////////////////////////////////////??

/**
 * `POST /api/auth/resend-verification`. Somebody who gives an address is told nothing about it, signed in or not. Somebody
 * who gives none is asked who they are, and is told if there is nothing left to confirm.
 */
@Injectable()
export class ResendVerificationUseCase {
  constructor(
    @Inject(USER_REPOSITORY) private readonly users: UserRepository,
    @Inject(Sessions) private readonly sessions: Sessions,
    @Inject(AccountEmails) private readonly emails: AccountEmails,
    @Inject(Afterwards) private readonly afterwards: Afterwards,
  ) {}

  async execute({ email }: ResendVerification, sessionToken: string | undefined): Promise<{ readonly isVerified: boolean }> {
    if (email !== undefined) {
      this.afterwards.run('Sending the link again', async () => {
        const account = await this.users.findByEmail(email);
        if (account && !account.verifiedAt) await this.emails.confirm(account);
      });
      return { isVerified: false };
    }
    const principal = await this.sessions.read(sessionToken);
    if (!principal) throw unauthenticated();
    if (principal.verifiedAt) return { isVerified: true };
    await this.emails.confirm(principal);
    return { isVerified: false };
  }
}
