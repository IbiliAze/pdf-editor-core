////////////////////////////////////////////////////////////////////////////////??PACKAGES
import { Inject, Injectable, Logger } from '@nestjs/common';
////////////////////////////////////////////////////////////////////////////////////?INFRA
import { faultTrace } from '../../../../shared/logging/redaction';
//////////////////////////////////////////////////////////////////////////////////??TOKENS
import { WORK_STILL_GOING } from '../../../../shared/tokens';
////////////////////////////////////////////////////////////////////////////////////?PORTS
import type { WorkStillGoing } from '../../../../shared/ports';
////////////////////////////////////////////////////////////////////////////////////////??

/**
 * Work that no answer waits for: an email, and finding out whether there is anybody to send one to. Waiting would tell
 * whoever asked how long it took, and so whether the address has an account (docs/adrs/0008). A failure is logged,
 * because nobody is left to answer. A stopping server waits for what is still going.
 */
@Injectable()
export class Afterwards {
  private readonly logger = new Logger('Afterwards');

  constructor(@Inject(WORK_STILL_GOING) private readonly going: WorkStillGoing) {}

  run(what: string, work: () => Promise<unknown>): void {
    this.going.track(work().catch((error: unknown) => this.logger.error(`${what} failed: ${faultTrace(error)}`)));
  }
}
