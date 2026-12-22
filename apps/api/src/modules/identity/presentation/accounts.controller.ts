////////////////////////////////////////////////////////////////////////////////??PACKAGES
import { Body, Controller, Get, HttpCode, Inject, Post, Res, UseGuards } from '@nestjs/common';
import { ROUTES, type DeleteAccount, type ForgotPassword, type PutPreferences, type ResendVerification, type ResetPassword, type ResponseOf, type SignIn, type SignUp, type VerifyEmail } from '@pdf-editor/contracts';
import type { FastifyReply } from 'fastify';
////////////////////////////////////////////////////////////////////////////??PRESENTATION
import { CurrentAccount, SessionToken } from './authenticated';
import { clearSessionCookie, setSessionCookie } from './cookies';
import { toAccount } from './mappers';
import { SessionGuard } from './session.guard';
//////////////////////////////////////////////////////////////////////////////////??SHARED
import { mountPath } from '../../../shared/http/routes';
import { zodPipe } from '../../../shared/http/zod-validation.pipe';
//////////////////////////////////////////////////////////////////////////////////??TOKENS
import { APP_CONFIG } from '../../../shared/tokens';
////////////////////////////////////////////////////////////////////////////////////?TYPES
import type { AppConfig } from '../../../config/app-config';
////////////////////////////////////////////////////////////////////////////////?USE-CASES
import { Sessions, type SignedIn } from '../application/services/sessions';
import { DeleteAccountUseCase } from '../application/use-cases/delete-account.use-case';
import { ForgotPasswordUseCase } from '../application/use-cases/forgot-password.use-case';
import { PutPreferencesUseCase } from '../application/use-cases/put-preferences.use-case';
import { ResendVerificationUseCase } from '../application/use-cases/resend-verification.use-case';
import { ResetPasswordUseCase } from '../application/use-cases/reset-password.use-case';
import { SignInUseCase } from '../application/use-cases/sign-in.use-case';
import { SignUpUseCase } from '../application/use-cases/sign-up.use-case';
import { VerifyEmailUseCase } from '../application/use-cases/verify-email.use-case';
//////////////////////////////////////////////////////////////////////////////////??DOMAIN
import type { SessionPrincipal } from '../domain/principal';
////////////////////////////////////////////////////////////////////////////////////////??

/** Signing up, in and out, the links in emails, and what an account does to itself. */
@Controller()
export class AccountsController {
  constructor(
    @Inject(SignUpUseCase) private readonly signUp: SignUpUseCase,
    @Inject(SignInUseCase) private readonly signIn: SignInUseCase,
    @Inject(VerifyEmailUseCase) private readonly verifyEmail: VerifyEmailUseCase,
    @Inject(ResendVerificationUseCase) private readonly resendVerification: ResendVerificationUseCase,
    @Inject(ForgotPasswordUseCase) private readonly forgotPassword: ForgotPasswordUseCase,
    @Inject(ResetPasswordUseCase) private readonly resetPassword: ResetPasswordUseCase,
    @Inject(PutPreferencesUseCase) private readonly putPreferences: PutPreferencesUseCase,
    @Inject(DeleteAccountUseCase) private readonly deleteAccount: DeleteAccountUseCase,
    @Inject(Sessions) private readonly sessions: Sessions,
    @Inject(APP_CONFIG) private readonly config: AppConfig,
  ) {}

  @Post(mountPath(ROUTES.signUp))
  async create(@Body(zodPipe(ROUTES.signUp.body)) body: SignUp): Promise<ResponseOf<'signUp'>> {
    await this.signUp.execute(body);
    return { ok: true };
  }

  @Post(mountPath(ROUTES.signIn))
  @HttpCode(200)
  async open(@Body(zodPipe(ROUTES.signIn.body)) body: SignIn, @Res({ passthrough: true }) reply: FastifyReply): Promise<ResponseOf<'signIn'>> {
    return this.enter(await this.signIn.execute(body), reply);
  }

  @Post(mountPath(ROUTES.signOut))
  @HttpCode(200)
  async close(@SessionToken() token: string | undefined, @Res({ passthrough: true }) reply: FastifyReply): Promise<ResponseOf<'signOut'>> {
    await this.sessions.close(token);
    clearSessionCookie(reply, this.config.session);
    return { ok: true };
  }

  @Get(mountPath(ROUTES.getAccount))
  @UseGuards(SessionGuard)
  async me(@CurrentAccount() account: SessionPrincipal): Promise<ResponseOf<'getAccount'>> {
    return { user: toAccount(await this.sessions.view(account)) };
  }

  @Post(mountPath(ROUTES.putPreferences))
  @HttpCode(200)
  @UseGuards(SessionGuard)
  async preferences(@CurrentAccount() account: SessionPrincipal, @Body(zodPipe(ROUTES.putPreferences.body)) body: PutPreferences): Promise<ResponseOf<'putPreferences'>> {
    return { ok: true, user: toAccount(await this.putPreferences.execute(account, body)) };
  }

  @Post(mountPath(ROUTES.verifyEmail))
  @HttpCode(200)
  async verify(@Body(zodPipe(ROUTES.verifyEmail.body)) body: VerifyEmail, @Res({ passthrough: true }) reply: FastifyReply): Promise<ResponseOf<'verifyEmail'>> {
    return this.enter(await this.verifyEmail.execute(body), reply);
  }

  @Post(mountPath(ROUTES.resendVerification))
  @HttpCode(200)
  async resend(@Body(zodPipe(ROUTES.resendVerification.body)) body: ResendVerification, @SessionToken() token: string | undefined): Promise<ResponseOf<'resendVerification'>> {
    const { isVerified } = await this.resendVerification.execute(body, token);
    return isVerified ? { ok: true, alreadyVerified: true } : { ok: true };
  }

  @Post(mountPath(ROUTES.forgotPassword))
  @HttpCode(200)
  forgot(@Body(zodPipe(ROUTES.forgotPassword.body)) body: ForgotPassword): ResponseOf<'forgotPassword'> {
    this.forgotPassword.execute(body);
    return { ok: true };
  }

  @Post(mountPath(ROUTES.resetPassword))
  @HttpCode(200)
  async reset(@Body(zodPipe(ROUTES.resetPassword.body)) body: ResetPassword, @Res({ passthrough: true }) reply: FastifyReply): Promise<ResponseOf<'resetPassword'>> {
    return this.enter(await this.resetPassword.execute(body), reply);
  }

  @Post(mountPath(ROUTES.deleteAccount))
  @HttpCode(200)
  @UseGuards(SessionGuard)
  async remove(@CurrentAccount() account: SessionPrincipal, @Body(zodPipe(ROUTES.deleteAccount.body)) body: DeleteAccount, @Res({ passthrough: true }) reply: FastifyReply): Promise<ResponseOf<'deleteAccount'>> {
    await this.deleteAccount.execute(account, body);
    clearSessionCookie(reply, this.config.session);
    return { ok: true };
  }

  private enter({ token, account }: SignedIn, reply: FastifyReply): { ok: true; user: ReturnType<typeof toAccount> } {
    setSessionCookie(reply, token, this.config.session);
    return { ok: true, user: toAccount(account) };
  }
}
