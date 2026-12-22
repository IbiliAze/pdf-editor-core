////////////////////////////////////////////////////////////////////////////////??PACKAGES
import { Inject, Injectable, type CanActivate, type ExecutionContext } from '@nestjs/common';
import { SESSION_COOKIE } from '@pdf-editor/contracts';
import type { FastifyRequest } from 'fastify';
////////////////////////////////////////////////////////////////////////////??PRESENTATION
import { routeOf } from './route-table';
import './authenticated';
//////////////////////////////////////////////////////////////////////////////////??ERRORS
import { InternalError } from '../../../shared/errors';
////////////////////////////////////////////////////////////////////////////////?USE-CASES
import { Sessions } from '../application/services/sessions';
//////////////////////////////////////////////////////////////////////////////////??DOMAIN
import { unauthenticated, unverified } from '../domain/credentials';
////////////////////////////////////////////////////////////////////////////////////////??

/**
 * Lets a session through, and on a route the table marks `confirmed` only one whose owner has confirmed the address. A
 * route the table calls public is refused as a fault, because then the table and the controller disagree.
 */
@Injectable()
export class SessionGuard implements CanActivate {
  constructor(@Inject(Sessions) private readonly sessions: Sessions) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<FastifyRequest>();
    const auth = routeOf(request.method, request.routeOptions.url)?.route.auth ?? 'public';
    if (auth === 'public') throw new InternalError('internal', 'This route is not a session route in the route table.');

    const account = await this.sessions.read(request.cookies[SESSION_COOKIE]);
    if (!account) throw unauthenticated();
    if (auth === 'confirmed' && !account.verifiedAt) throw unverified();
    request.account = account;
    return true;
  }
}
