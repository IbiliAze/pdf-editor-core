////////////////////////////////////////////////////////////////////////////////??PACKAGES
import { Inject, Injectable } from '@nestjs/common';
import type { ForgotPassword } from '@pdf-editor/contracts';
//////////////////////////////////////////////////////////////////////////////////??TOKENS
import { USER_REPOSITORY } from '../../identity.tokens';
////////////////////////////////////////////////////////////////////////////////////?PORTS
import type { UserRepository } from '../ports/repositories';
////////////////////////////////////////////////////////////////////////////////?USE-CASES
import { AccountEmails } from '../services/account-emails';
import { Afterwards } from '../services/afterwards';
////////////////////////////////////////////////////////////////////////////////////////??

/**
 * `POST /api/auth/forgot-password`: a link to choose a new one, if there is an account. The answer is given before that
 * is looked up, so neither it nor how long it took says which (docs/adrs/0008).
 */
@Injectable()
export class ForgotPasswordUseCase {
  constructor(
    @Inject(USER_REPOSITORY) private readonly users: UserRepository,
    @Inject(AccountEmails) private readonly emails: AccountEmails,
    @Inject(Afterwards) private readonly afterwards: Afterwards,
  ) {}

  execute({ email }: ForgotPassword): void {
    this.afterwards.run('Sending a link for a new password', async () => {
      const account = await this.users.findByEmail(email);
      if (account) await this.emails.reset(account);
    });
  }
}
