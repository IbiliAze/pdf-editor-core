////////////////////////////////////////////////////////////////////////////////??PACKAGES
import { Module } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
////////////////////////////////////////////////////////////////////////////////////?INFRA
import { BcryptPasswordHasher, bcryptCostFor } from './infrastructure/bcrypt-password-hasher';
import { CredentialsCron } from './infrastructure/credentials.cron';
import { DrizzleAttemptCounterRepository } from './infrastructure/drizzle-attempt-counter.repository';
import { DrizzleEmailTokenRepository } from './infrastructure/drizzle-email-token.repository';
import { DrizzleSessionRepository } from './infrastructure/drizzle-session.repository';
import { DrizzleUserRepository } from './infrastructure/drizzle-user.repository';
////////////////////////////////////////////////////////////////////////////??PRESENTATION
import { AccountsController } from './presentation/accounts.controller';
import { RouteLimitGuard } from './presentation/route-limit.guard';
import { SessionGuard } from './presentation/session.guard';
//////////////////////////////////////////////////////////////////////////////////??TOKENS
import { APP_CONFIG } from '../../shared/tokens';
import { ACCOUNT_DIRECTORY, ATTEMPT_COUNTER_REPOSITORY, EMAIL_TOKEN_REPOSITORY, PASSWORD_HASHER, SESSION_REPOSITORY, USER_REPOSITORY } from './identity.tokens';
////////////////////////////////////////////////////////////////////////////////////?TYPES
import type { AppConfig } from '../../config/app-config';
////////////////////////////////////////////////////////////////////////////////?USE-CASES
import { AccountEmails } from './application/services/account-emails';
import { Afterwards } from './application/services/afterwards';
import { RouteLimits } from './application/services/route-limits';
import { Sessions } from './application/services/sessions';
import { WrongPasswords } from './application/services/wrong-passwords';
import { DeleteAccountUseCase } from './application/use-cases/delete-account.use-case';
import { ForgotPasswordUseCase } from './application/use-cases/forgot-password.use-case';
import { ListNewAccountsUseCase } from './application/use-cases/list-new-accounts.use-case';
import { PutPreferencesUseCase } from './application/use-cases/put-preferences.use-case';
import { ResendVerificationUseCase } from './application/use-cases/resend-verification.use-case';
import { ResetPasswordUseCase } from './application/use-cases/reset-password.use-case';
import { SignInUseCase } from './application/use-cases/sign-in.use-case';
import { SignUpUseCase } from './application/use-cases/sign-up.use-case';
import { SweepCredentialsUseCase } from './application/use-cases/sweep-credentials.use-case';
import { VerifyEmailUseCase } from './application/use-cases/verify-email.use-case';
////////////////////////////////////////////////////////////////////////////////////////??

/** Who somebody is: accounts, sessions, the links in emails, and what is counted to be limited. */
@Module({
  controllers: [AccountsController],
  providers: [
    { provide: USER_REPOSITORY, useClass: DrizzleUserRepository },
    { provide: ACCOUNT_DIRECTORY, useExisting: USER_REPOSITORY },
    { provide: SESSION_REPOSITORY, useClass: DrizzleSessionRepository },
    { provide: EMAIL_TOKEN_REPOSITORY, useClass: DrizzleEmailTokenRepository },
    { provide: ATTEMPT_COUNTER_REPOSITORY, useClass: DrizzleAttemptCounterRepository },
    { provide: PASSWORD_HASHER, useFactory: (config: AppConfig) => new BcryptPasswordHasher(bcryptCostFor(config.env)), inject: [APP_CONFIG] },
    // Every route of the API, whichever context mounts it.
    { provide: APP_GUARD, useClass: RouteLimitGuard },
    SessionGuard,
    CredentialsCron,
    Afterwards,
    AccountEmails,
    RouteLimits,
    Sessions,
    WrongPasswords,
    SignUpUseCase,
    SignInUseCase,
    VerifyEmailUseCase,
    ResendVerificationUseCase,
    ForgotPasswordUseCase,
    ResetPasswordUseCase,
    PutPreferencesUseCase,
    DeleteAccountUseCase,
    ListNewAccountsUseCase,
    SweepCredentialsUseCase,
  ],
  exports: [SessionGuard, Sessions, ACCOUNT_DIRECTORY],
})
export class IdentityModule {}
