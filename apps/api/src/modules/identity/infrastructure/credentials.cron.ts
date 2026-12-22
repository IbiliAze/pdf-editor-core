////////////////////////////////////////////////////////////////////////////////??PACKAGES
import { Inject, Injectable } from '@nestjs/common';
//////////////////////////////////////////////////////////////////////////////////??SHARED
import { SweepCron } from '../../../shared/sweep-cron';
////////////////////////////////////////////////////////////////////////////////?USE-CASES
import { SweepCredentialsUseCase } from '../application/use-cases/sweep-credentials.use-case';
////////////////////////////////////////////////////////////////////////////////////////??

@Injectable()
export class CredentialsCron extends SweepCron {
  constructor(@Inject(SweepCredentialsUseCase) sweep: SweepCredentialsUseCase) {
    super(sweep, {
      loggerName: 'Credentials',
      deletedLine: deleted => `Deleted ${deleted} ended sessions, old links and old counts.`,
      failedLine: 'The sweep of ended sessions, old links and old counts failed',
    });
  }
}
