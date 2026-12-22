////////////////////////////////////////////////////////////////////////////////??PACKAGES
import { Inject, Injectable } from '@nestjs/common';
import type { HealthBody } from '@pdf-editor/contracts';
////////////////////////////////////////////////////////////////////////////////////?INFRA
import { APP_VERSION } from '../../../../version';
//////////////////////////////////////////////////////////////////////////////////??TOKENS
import { DATABASE_PROBE } from '../../platform.tokens';
////////////////////////////////////////////////////////////////////////////////////?PORTS
import type { DatabaseProbe } from '../ports/database-probe.port';
////////////////////////////////////////////////////////////////////////////////////////??

/** What the container's health check reads: can this container serve? And which version is answering. */
@Injectable()
export class CheckHealthUseCase {
  constructor(@Inject(DATABASE_PROBE) private readonly probe: DatabaseProbe) {}

  async execute(): Promise<HealthBody> {
    const isReachable = await this.probe.isReachable();
    return { ok: isReachable, database: isReachable ? 'ok' : 'down', version: APP_VERSION, uptimeSeconds: Math.round(process.uptime()) };
  }
}
