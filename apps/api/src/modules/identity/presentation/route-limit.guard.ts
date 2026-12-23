////////////////////////////////////////////////////////////////////////////////??PACKAGES
import { Inject, Injectable, type CanActivate, type ExecutionContext } from '@nestjs/common';
import type { FastifyRequest } from 'fastify';
////////////////////////////////////////////////////////////////////////////??PRESENTATION
import { routeOf } from './route-table';
//////////////////////////////////////////////////////////////////////////////////??SHARED
import { clientIpOf } from '../../../shared/http/client-ip';
////////////////////////////////////////////////////////////////////////////////?USE-CASES
import { RouteLimits } from '../application/services/route-limits';
////////////////////////////////////////////////////////////////////////////////////////??

/**
 * Holds every route to the limit the route table gives it, by the visitor's address. It stands before every other guard
 * and before the body is looked at, so a request is counted whatever comes of it. Only a body that is no JSON, or too
 * large, is refused before that, and costs nothing.
 */
@Injectable()
export class RouteLimitGuard implements CanActivate {
  constructor(@Inject(RouteLimits) private readonly limits: RouteLimits) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<FastifyRequest>();
    const found = routeOf(request.method, request.routeOptions.url);
    if (found?.route.limit) await this.limits.count(found.name, found.route.limit, clientIpOf(request));
    return true;
  }
}
