/**
 * The one place an HTTP status is assigned to a failure.
 *
 * Application code throws `DomainError` subclasses whose `kind` is one of these keys; the exception filter looks the
 * status up here and nowhere else. This file imports nothing, so the domain layer may depend on it.
 */
export const DOMAIN_ERROR_STATUS = {
  /** Malformed or semantically invalid input. */
  Validation: 400,
  /** No credentials, or credentials that no longer resolve to anyone. */
  Unauthorized: 401,
  /** Known, but not allowed. */
  Forbidden: 403,
  /** A limit per account or per address. */
  TooManyRequests: 429,
  /** Unexpected. The filter logs it and hides the detail. */
  Internal: 500,
  /** Something the API depends on is away: the database. */
  Unavailable: 503,
} as const;

export type DomainErrorKind = keyof typeof DOMAIN_ERROR_STATUS;

/**
 * The reasons a caller branches on, answered as `{ message, error: <reason>, ...extra }`.
 *
 * `message` is written for the person who has to fix the problem and may be reworded at any time; nothing compares it.
 * The reason is the stable half. The first six are written as 0.x wrote them, because an editor that was open before a
 * release still reads them; the others follow their spelling.
 */
export const ERROR_REASONS = [
  'invalid',
  'unauthenticated',
  'unverified',
  'bad_credentials',
  'bad_token',
  'forbidden_origin',
  'rate_limited',
  'unavailable',
  'internal',
] as const;

export type ErrorReason = (typeof ERROR_REASONS)[number];

export const isErrorReason = (value: unknown): value is ErrorReason =>
  typeof value === 'string' && (ERROR_REASONS as readonly string[]).includes(value);
