////////////////////////////////////////////////////////////////////////////////??PACKAGES
import { createParamDecorator, type ExecutionContext } from '@nestjs/common';
import { SESSION_COOKIE } from '@pdf-editor/contracts';
import type { FastifyRequest } from 'fastify';
//////////////////////////////////////////////////////////////////////////////////??DOMAIN
import { unauthenticated } from '../domain/credentials';
import type { SessionPrincipal } from '../domain/principal';
////////////////////////////////////////////////////////////////////////////////////////??

declare module 'fastify' {
  interface FastifyRequest {
    /** Set by `SessionGuard`, from the session cookie. */
    account?: SessionPrincipal;
  }
}

export type { SessionPrincipal };

const requestOf = (context: ExecutionContext): FastifyRequest => context.switchToHttp().getRequest<FastifyRequest>();

/** The account `SessionGuard` attached. A route without the guard answers 401 instead of running for nobody. */
export const CurrentAccount = createParamDecorator((_data: unknown, context: ExecutionContext): SessionPrincipal => {
  const { account } = requestOf(context);
  if (!account) throw unauthenticated();
  return account;
});

/** The cookie as it came, for the two public routes that do more for somebody who has one. */
export const SessionToken = createParamDecorator((_data: unknown, context: ExecutionContext): string | undefined => requestOf(context).cookies[SESSION_COOKIE]);
