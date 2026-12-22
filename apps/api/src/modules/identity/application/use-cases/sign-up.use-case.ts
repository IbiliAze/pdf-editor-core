////////////////////////////////////////////////////////////////////////////////??PACKAGES
import { Inject, Injectable } from '@nestjs/common';
import type { SignUp } from '@pdf-editor/contracts';
//////////////////////////////////////////////////////////////////////////////////??TOKENS
import { CLOCK, ID_GENERATOR, LEAD_BOOK, UNIT_OF_WORK } from '../../../../shared/tokens';
import { PASSWORD_HASHER, USER_REPOSITORY } from '../../identity.tokens';
////////////////////////////////////////////////////////////////////////////////////?PORTS
import type { Clock, IdGenerator, LeadBook, UnitOfWork } from '../../../../shared/ports';
import type { PasswordHasher } from '../ports/password-hasher.port';
import type { AccountRecord, UserRepository } from '../ports/repositories';
////////////////////////////////////////////////////////////////////////////////?USE-CASES
import { AccountEmails } from '../services/account-emails';
////////////////////////////////////////////////////////////////////////////////////////??

/**
 * `POST /api/auth/signup`. Answers nothing, because there is nothing it may say: a new address is sent a link that
 * confirms it and signs its owner in, and one with an account is sent an email that says so (docs/adrs/0008).
 *
 * The password is hashed before anything is looked up and whatever is found, because that is what the time goes on.
 */
@Injectable()
export class SignUpUseCase {
  constructor(
    @Inject(USER_REPOSITORY) private readonly users: UserRepository,
    @Inject(PASSWORD_HASHER) private readonly hasher: PasswordHasher,
    @Inject(LEAD_BOOK) private readonly leads: LeadBook,
    @Inject(AccountEmails) private readonly emails: AccountEmails,
    @Inject(UNIT_OF_WORK) private readonly uow: UnitOfWork,
    @Inject(ID_GENERATOR) private readonly ids: IdGenerator,
    @Inject(CLOCK) private readonly clock: Clock,
  ) {}

  async execute({ email, password, marketingOptIn = false, source }: SignUp): Promise<void> {
    const passwordHash = await this.hasher.hash(password);
    const created = await this.create(email, passwordHash, marketingOptIn, source || null);
    if (created) return this.emails.confirm(created);
    const existing = await this.users.findByEmail(email);
    // Deleted in the moment between: the address is free, and whoever wants it can ask again.
    if (existing) await this.emails.alreadyRegistered(existing);
  }

  private create(email: string, passwordHash: string, wantsNews: boolean, source: string | null): Promise<AccountRecord | undefined> {
    const now = this.clock.now();
    return this.uow.withTransaction(async tx => {
      const account = await this.users.insert({ id: this.ids.next(), email, passwordHash, createdAt: now }, tx);
      if (account) await this.leads.open(account.scope, { wantsNews, source, at: now }, tx);
      return account;
    });
  }
}
