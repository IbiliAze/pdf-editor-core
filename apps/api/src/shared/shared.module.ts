////////////////////////////////////////////////////////////////////////////////??PACKAGES
import { Global, Module } from '@nestjs/common';
////////////////////////////////////////////////////////////////////////////////////?INFRA
import { mailerFor } from './mail/mailers';
//////////////////////////////////////////////////////////////////////////////////??TOKENS
import { APP_CONFIG, CLOCK, ID_GENERATOR, MAILER, WORK_STILL_GOING } from './tokens';
////////////////////////////////////////////////////////////////////////////////////?PORTS
import { InProcessWorkStillGoing, SystemClock, UuidV7Generator } from './ports';
////////////////////////////////////////////////////////////////////////////////////////??

/**
 * The kernel: time, ids, email and the work still going, as ports so that tests control them. `APP_CONFIG`, `DB` and
 * `UNIT_OF_WORK` come from their own global modules; everything else in `shared/` is plain functions and types.
 */
@Global()
@Module({
  providers: [
    { provide: CLOCK, useFactory: () => new SystemClock() },
    { provide: ID_GENERATOR, useFactory: () => new UuidV7Generator() },
    { provide: MAILER, useFactory: mailerFor, inject: [APP_CONFIG] },
    { provide: WORK_STILL_GOING, useFactory: () => new InProcessWorkStillGoing() },
  ],
  exports: [CLOCK, ID_GENERATOR, MAILER, WORK_STILL_GOING],
})
export class SharedModule {}
