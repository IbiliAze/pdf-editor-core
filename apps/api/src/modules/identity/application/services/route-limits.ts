////////////////////////////////////////////////////////////////////////////////??PACKAGES
import { Inject, Injectable } from '@nestjs/common';
import type { RouteLimit } from '@pdf-editor/contracts';
//////////////////////////////////////////////////////////////////////////////////??TOKENS
import { CLOCK } from '../../../../shared/tokens';
import { ATTEMPT_COUNTER_REPOSITORY } from '../../identity.tokens';
////////////////////////////////////////////////////////////////////////////////////?PORTS
import type { Clock } from '../../../../shared/ports';
import type { AttemptCounterRepository } from '../ports/repositories';
//////////////////////////////////////////////////////////////////////////////////??DOMAIN
import { routeKey, tooManyRequests } from '../../domain/credentials';
////////////////////////////////////////////////////////////////////////////////////////??

/**
 * How often one address may call a route, as the route table says. Counted in the database and not in memory, so that a
 * new release, or a second container, does not start everybody again at nothing.
 */
@Injectable()
export class RouteLimits {
  constructor(
    @Inject(ATTEMPT_COUNTER_REPOSITORY) private readonly attempts: AttemptCounterRepository,
    @Inject(CLOCK) private readonly clock: Clock,
  ) {}

  async count(name: string, { max, minutes }: RouteLimit, ip: string | undefined): Promise<void> {
    const now = this.clock.now();
    const { count, endsAt } = await this.attempts.bump(routeKey(name, ip), now, minutes * 60_000);
    if (count > max) throw tooManyRequests(endsAt, now);
  }
}
