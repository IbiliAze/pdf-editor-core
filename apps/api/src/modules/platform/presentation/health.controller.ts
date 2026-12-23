////////////////////////////////////////////////////////////////////////////////??PACKAGES
import { Controller, Get, Inject, Res } from '@nestjs/common';
import { ROUTES, type ResponseOf } from '@pdf-editor/contracts';
import type { FastifyReply } from 'fastify';
//////////////////////////////////////////////////////////////////////////////////??SHARED
import { mountPath } from '../../../shared/http/routes';
////////////////////////////////////////////////////////////////////////////////?USE-CASES
import { CheckHealthUseCase } from '../application/use-cases/check-health.use-case';
////////////////////////////////////////////////////////////////////////////////////////??

/** `GET /api/health`, public: a 503 while the database is down. The container is healthy all the same (`deploy/docker-healthcheck.sh`). */
@Controller()
export class HealthController {
  constructor(@Inject(CheckHealthUseCase) private readonly checkHealth: CheckHealthUseCase) {}

  @Get(mountPath(ROUTES.health))
  async health(@Res({ passthrough: true }) reply: FastifyReply): Promise<ResponseOf<'health'>> {
    const body = await this.checkHealth.execute();
    if (!body.ok) void reply.status(503);
    return body;
  }
}
