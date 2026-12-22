////////////////////////////////////////////////////////////////////////////////??PACKAGES
import { EMAIL_AGAIN_MINUTES, RESET_LINK_MINUTES, VERIFY_LINK_HOURS, type EmailTokenKind } from '@pdf-editor/contracts';
//////////////////////////////////////////////////////////////////////////////////??ERRORS
import { ForbiddenError, TooManyRequestsError, UnauthorizedError, ValidationError } from '../../../shared/errors';
////////////////////////////////////////////////////////////////////////////////////////??

const MINUTE_MS = 60_000;

// ------------------------------------------------------------------------------------------------------- the counts

/**
 * Ten wrong passwords in fifteen minutes for one email, and the next is refused unread, right or wrong, until the
 * fifteen minutes that began with the first of them are over. Ten is room for a person who mistyped; fifteen minutes is
 * what a person waits and a script cannot afford. Choosing a new password by email ends the wait.
 */
export const GUESSES = { max: 10, windowMs: 15 * MINUTE_MS } as const;

/** The same email is not sent to an account again sooner than this, whoever asks. */
export const EMAIL_AGAIN_MS = EMAIL_AGAIN_MINUTES * MINUTE_MS;

/** One counter for each route and visitor. Requests whose address is unknown share one, which errs toward refusing. */
export const routeKey = (name: string, ip: string | undefined): string => `route:${name}:${ip ?? 'unknown'}`;

/**
 * One counter for each email, named by the SHA-256 of it, so that no counter's key holds an address. An email with no
 * account is counted the same, so a refusal says nothing of which emails have one.
 */
export const signInKey = (email: string, sha256Hex: (text: string) => string): string => `login:${sha256Hex(email)}`;

/**
 * A signed-in account's password, asked for again, on a counter of its own: someone holding a stolen session cannot
 * guess at it for ever, and can lock nobody out of signing in.
 */
export const currentPasswordKey = (userId: string): string => `password:${userId}`;

export const emailKey = (which: EmailTokenKind, userId: string): string => `email:${which}:${userId}`;

/** Whole seconds until `until`, at least one: what `Retry-After` says. */
const secondsUntil = (until: Date, now: Date): number => Math.max(1, Math.ceil((until.getTime() - now.getTime()) / 1_000));

const minutesOf = (seconds: number): string => {
  const minutes = Math.ceil(seconds / 60);
  return minutes === 1 ? 'a minute' : `${minutes} minutes`;
};

export const tooManyRequests = (endsAt: Date, now: Date): TooManyRequestsError => {
  const retryAfterSeconds = secondsUntil(endsAt, now);
  return new TooManyRequestsError('rate_limited', `That is too many times in a row. Wait ${minutesOf(retryAfterSeconds)}, then try again.`, { retryAfterSeconds });
};

export const tooManyGuesses = (endsAt: Date, now: Date): TooManyRequestsError => {
  const retryAfterSeconds = secondsUntil(endsAt, now);
  return new TooManyRequestsError('rate_limited', `Too many wrong passwords. Wait ${minutesOf(retryAfterSeconds)}, or choose a new password by email.`, { retryAfterSeconds });
};

// -------------------------------------------------------------------------------------------------------- refusals

/**
 * One answer for an email with no account, for a wrong password, and for an account whose link was never opened: told
 * apart, any of the three would say whether the address has an account (docs/adrs/0008).
 */
export const signInFailed = (): UnauthorizedError =>
  new UnauthorizedError('bad_credentials', 'Email or password is incorrect. If you have just signed up, open the link we emailed you first.');

export const passwordWrong = (): UnauthorizedError => new UnauthorizedError('bad_credentials', 'That password is not right.');

export const unauthenticated = (): UnauthorizedError => new UnauthorizedError('unauthenticated', 'Sign in first.');

export const unverified = (): ForbiddenError => new ForbiddenError('unverified', 'Confirm your email address first.');

export const badLink = (kind: EmailTokenKind): ValidationError =>
  new ValidationError('bad_token', kind === 'verify' ? 'That confirmation link has expired or was already used.' : 'That reset link has expired or was already used.');

// ------------------------------------------------------------------------------------------------ sessions and links

/** The longest session token that is hashed and looked up. */
const SESSION_TOKEN_MAX_CHARS = 200;

export const looksLikeSessionToken = (candidate: string): boolean => candidate.length > 0 && candidate.length <= SESSION_TOKEN_MAX_CHARS;

/** How long a link in an email works. */
export const LINK_TTL_MS: Readonly<Record<EmailTokenKind, number>> = { verify: VERIFY_LINK_HOURS * 60 * MINUTE_MS, reset: RESET_LINK_MINUTES * MINUTE_MS };
