////////////////////////////////////////////////////////////////////////////////??PACKAGES
import { Inject, Injectable } from '@nestjs/common';
import { ROUTES, type ApiRoute } from '@pdf-editor/contracts';
//////////////////////////////////////////////////////////////////////////////////??TOKENS
import { CLOCK } from '../../../../shared/tokens';
import { ATTEMPT_COUNTER_REPOSITORY, EMAIL_TOKEN_REPOSITORY, SESSION_REPOSITORY } from '../../identity.tokens';
////////////////////////////////////////////////////////////////////////////////////?PORTS
import type { Clock } from '../../../../shared/ports';
import type { AttemptCounterRepository, EmailTokenRepository, SessionRepository } from '../ports/repositories';
//////////////////////////////////////////////////////////////////////////////////??DOMAIN
import { EMAIL_AGAIN_MS, GUESSES } from '../../domain/credentials';
////////////////////////////////////////////////////////////////////////////////////////??

/** The longest any count is read for. One that began longer ago than this decides nothing. */
export const LONGEST_WINDOW_MS = Math.max(GUESSES.windowMs, EMAIL_AGAIN_MS, ...Object.values<ApiRoute>(ROUTES).map(route => (route.limit?.minutes ?? 0) * 60_000));

/**
 * One turn of identity's sweep: the sessions and links that have ended, and the counts nothing reads any more, which
 * would otherwise keep the address of everybody who ever signed in. Answers how many went.
 */
@Injectable()
export class SweepCredentialsUseCase {
  constructor(
    @Inject(SESSION_REPOSITORY) private readonly sessions: SessionRepository,
    @Inject(EMAIL_TOKEN_REPOSITORY) private readonly tokens: EmailTokenRepository,
    @Inject(ATTEMPT_COUNTER_REPOSITORY) private readonly attempts: AttemptCounterRepository,
    @Inject(CLOCK) private readonly clock: Clock,
  ) {}

  async execute(): Promise<number> {
    const now = this.clock.now();
    const counts = await this.attempts.deleteStartedBefore(new Date(now.getTime() - LONGEST_WINDOW_MS));
    return (await this.sessions.deleteExpired(now)) + (await this.tokens.deleteExpired(now)) + counts;
  }
}
