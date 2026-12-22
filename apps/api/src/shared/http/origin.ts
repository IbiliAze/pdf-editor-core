////////////////////////////////////////////////////////////////////////////////??PACKAGES
import type { FastifyRequest } from 'fastify';
//////////////////////////////////////////////////////////////////////////////////??ERRORS
import { ForbiddenError } from '../errors';
////////////////////////////////////////////////////////////////////////////////////////??

const READS: ReadonlySet<string> = new Set(['GET', 'HEAD', 'OPTIONS']);

/**
 * Refuses a write that a page of another site made. `SameSite=Lax` already keeps the cookie from it; this also refuses
 * what needs no cookie, such as signing a visitor of that page in to somebody else's account. A caller that sends no
 * `Origin` is not a page, and has no cookie but its own.
 */
export const assertOwnOrigin = ({ method, headers }: Pick<FastifyRequest, 'method' | 'headers'>, appOrigin: string): void => {
  const { origin } = headers;
  if (READS.has(method) || origin === undefined || origin === appOrigin) return;
  throw new ForbiddenError('forbidden_origin', 'This has to be done on our own site.');
};
