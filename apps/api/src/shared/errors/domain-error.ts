////////////////////////////////////////////////////////////////////////////////??PACKAGES
import type { DomainErrorKind, ErrorReason } from '@pdf-editor/contracts';
////////////////////////////////////////////////////////////////////////////////////////??

/**
 * The base of every failure application code raises.
 *
 * It does not know its HTTP status, which the exception filter looks up in `DOMAIN_ERROR_STATUS`. `message` is for the
 * person who has to fix the problem, names the limit or the field, and is compared by nothing.
 */
export abstract class DomainError extends Error {
  abstract readonly kind: DomainErrorKind;

  /** What the client branches on. */
  readonly reason: ErrorReason;

  /** Extra fields for the answer, such as `retryAfterSeconds` on a limit, or the `field` a refusal is about. */
  readonly extra: Readonly<Record<string, unknown>>;

  constructor(reason: ErrorReason, message: string, extra: Record<string, unknown> = {}) {
    super(message);
    this.name = new.target.name;
    this.reason = reason;
    this.extra = extra;
    Error.captureStackTrace?.(this, new.target);
  }
}

export const isDomainError = (error: unknown): error is DomainError => error instanceof DomainError;

/** 400: malformed or semantically invalid input. */
export class ValidationError extends DomainError {
  readonly kind = 'Validation' as const;
}

/** 401: no credentials, or credentials that no longer resolve to anyone. */
export class UnauthorizedError extends DomainError {
  readonly kind = 'Unauthorized' as const;
}

/** 403: known, but not allowed right now. */
export class ForbiddenError extends DomainError {
  readonly kind = 'Forbidden' as const;
}

/** 429: a limit per account or per address. */
export class TooManyRequestsError extends DomainError {
  readonly kind = 'TooManyRequests' as const;
}

/** 500: unexpected. The filter logs it. */
export class InternalError extends DomainError {
  readonly kind = 'Internal' as const;
}

/** 503: something the API depends on cannot take the work. Not a fault of the code, so the filter does not log it. */
export class UnavailableError extends DomainError {
  readonly kind = 'Unavailable' as const;
}
