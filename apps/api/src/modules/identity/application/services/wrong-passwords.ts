////////////////////////////////////////////////////////////////////////////////??PACKAGES
import { Inject, Injectable } from '@nestjs/common';
////////////////////////////////////////////////////////////////////////////////////?INFRA
import { sha256Hex } from '../../../../shared/crypto/secrets';
//////////////////////////////////////////////////////////////////////////////////??TOKENS
import { ATTEMPT_COUNTER_REPOSITORY } from '../../identity.tokens';
////////////////////////////////////////////////////////////////////////////////////?TYPES
import type { UserScope } from '../../../../shared/users';
////////////////////////////////////////////////////////////////////////////////////?PORTS
import type { AttemptCounterRepository } from '../ports/repositories';
//////////////////////////////////////////////////////////////////////////////////??DOMAIN
import { GUESSES, currentPasswordKey, signInKey, tooManyGuesses } from '../../domain/credentials';
////////////////////////////////////////////////////////////////////////////////////////??

/**
 * Counts every guess at a password before it is compared, each by one committed increment whose result decides: a guess
 * counted past the tenth is refused uncompared, so however many are sent at once, ten are compared in a window. A right
 * password clears the count. How often one address may ask is the route's own limit (`RouteLimits`).
 */
@Injectable()
export class WrongPasswords {
  constructor(@Inject(ATTEMPT_COUNTER_REPOSITORY) private readonly attempts: AttemptCounterRepository) {}

  /** A sign-in's password, counted against the email, whether or not it has an account. */
  checkSignIn(email: string, now: Date, isRight: () => Promise<boolean>): Promise<boolean> {
    return this.check(signInKey(email, sha256Hex), now, isRight);
  }

  /** The password a signed-in account is asked for again. */
  checkCurrent(scope: UserScope, now: Date, isRight: () => Promise<boolean>): Promise<boolean> {
    return this.check(currentPasswordKey(scope.userId), now, isRight);
  }

  /** The address is shown to be theirs and the password is new, so what was guessed before means nothing. */
  forget(email: string): Promise<void> {
    return this.attempts.clear(signInKey(email, sha256Hex));
  }

  private async check(key: string, now: Date, isRight: () => Promise<boolean>): Promise<boolean> {
    const { count, endsAt } = await this.attempts.bump(key, now, GUESSES.windowMs);
    if (count > GUESSES.max) throw tooManyGuesses(endsAt, now);
    let right: boolean;
    try {
      right = await isRight();
    } catch (error) {
      // Too busy to compare it: nothing was learnt, and somebody with the right password must not be shut out for trying.
      await this.attempts.takeBack(key);
      throw error;
    }
    if (right) await this.attempts.clear(key);
    return right;
  }
}
