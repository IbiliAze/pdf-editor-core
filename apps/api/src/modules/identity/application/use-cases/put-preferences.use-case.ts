////////////////////////////////////////////////////////////////////////////////??PACKAGES
import { Inject, Injectable } from '@nestjs/common';
import type { PutPreferences } from '@pdf-editor/contracts';
//////////////////////////////////////////////////////////////////////////////////??TOKENS
import { CLOCK, LEAD_BOOK } from '../../../../shared/tokens';
////////////////////////////////////////////////////////////////////////////////////?PORTS
import type { Clock, LeadBook } from '../../../../shared/ports';
////////////////////////////////////////////////////////////////////////////////?USE-CASES
import { Sessions } from '../services/sessions';
//////////////////////////////////////////////////////////////////////////////////??DOMAIN
import type { AccountView, SessionPrincipal } from '../../domain/principal';
////////////////////////////////////////////////////////////////////////////////////////??

/** `POST /api/auth/preferences`: yes or no to news, taken back as easily as it was given, as the sign-up form promises. */
@Injectable()
export class PutPreferencesUseCase {
  constructor(
    @Inject(LEAD_BOOK) private readonly leads: LeadBook,
    @Inject(Sessions) private readonly sessions: Sessions,
    @Inject(CLOCK) private readonly clock: Clock,
  ) {}

  async execute(principal: SessionPrincipal, { marketingOptIn }: PutPreferences): Promise<AccountView> {
    await this.leads.setWantsNews(principal.scope, marketingOptIn, this.clock.now());
    return this.sessions.view(principal);
  }
}
