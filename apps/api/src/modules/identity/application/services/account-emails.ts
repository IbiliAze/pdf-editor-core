////////////////////////////////////////////////////////////////////////////////??PACKAGES
import { Inject, Injectable } from '@nestjs/common';
import type { EmailCampaign, EmailTokenKind } from '@pdf-editor/contracts';
////////////////////////////////////////////////////////////////////////////////////?INFRA
import { randomToken, sha256Hex } from '../../../../shared/crypto/secrets';
//////////////////////////////////////////////////////////////////////////////////??TOKENS
import { APP_CONFIG, CLOCK, ID_GENERATOR, MAILER } from '../../../../shared/tokens';
import { ATTEMPT_COUNTER_REPOSITORY, EMAIL_TOKEN_REPOSITORY } from '../../identity.tokens';
////////////////////////////////////////////////////////////////////////////////////?TYPES
import type { AppConfig } from '../../../../config/app-config';
import type { UserScope } from '../../../../shared/users';
////////////////////////////////////////////////////////////////////////////////////?PORTS
import type { Clock, IdGenerator, Mailer } from '../../../../shared/ports';
import type { AttemptCounterRepository, EmailTokenRepository, NewLink } from '../ports/repositories';
////////////////////////////////////////////////////////////////////////////////?USE-CASES
import { Afterwards } from './afterwards';
//////////////////////////////////////////////////////////////////////////////////??DOMAIN
import { alreadyRegisteredEmail, confirmEmail, deletedEmail, linkFor, resetEmail, welcomeEmail, type EmailContent } from '../../domain/account-emails';
import { EMAIL_AGAIN_MS, LINK_TTL_MS, emailKey } from '../../domain/credentials';
////////////////////////////////////////////////////////////////////////////////////////??

export interface Addressee {
  readonly scope: UserScope;
  readonly email: string;
}

/**
 * The emails an account is sent. One with a link makes the link first, which is waited for, and is then on its way,
 * which is not. A link that did not arrive is not kept, so asking again sends another at once.
 *
 * Nobody can fill a stranger's inbox, or end the link somebody is about to open:
 * - what is asked for by name is not sent again within two minutes, because the link that went a moment ago still works;
 * - what a sign-up sends to an address that has an account is not sent while a link to choose a new password is open.
 */
@Injectable()
export class AccountEmails {
  constructor(
    @Inject(MAILER) private readonly mailer: Mailer,
    @Inject(EMAIL_TOKEN_REPOSITORY) private readonly tokens: EmailTokenRepository,
    @Inject(ATTEMPT_COUNTER_REPOSITORY) private readonly attempts: AttemptCounterRepository,
    @Inject(Afterwards) private readonly afterwards: Afterwards,
    @Inject(ID_GENERATOR) private readonly ids: IdGenerator,
    @Inject(CLOCK) private readonly clock: Clock,
    @Inject(APP_CONFIG) private readonly config: AppConfig,
  ) {}

  confirm(to: Addressee): Promise<void> {
    return this.sendAgainLater(to, 'verify', confirmEmail);
  }

  reset(to: Addressee): Promise<void> {
    return this.sendAgainLater(to, 'reset', resetEmail);
  }

  async alreadyRegistered(to: Addressee): Promise<void> {
    const { token, row } = this.newLink('reset');
    if (await this.tokens.addUnlessLive(to.scope, row)) this.sendLink(to, 'already-registered', token, row, alreadyRegisteredEmail);
  }

  /** The link for a new password was used, so another may be asked for at once. */
  resetUsed(scope: UserScope): Promise<void> {
    return this.attempts.clear(emailKey('reset', scope.userId));
  }

  welcome({ email }: Addressee): void {
    this.send(email, 'welcome', welcomeEmail(this.config.appOrigin));
  }

  deleted({ email }: Addressee): void {
    this.send(email, 'deleted', deletedEmail());
  }

  /** The email with a link of a kind that its reader asked for: the two are called the same. */
  private async sendAgainLater(to: Addressee, kind: EmailTokenKind, write: (link: string) => EmailContent): Promise<void> {
    const { count } = await this.attempts.bump(emailKey(kind, to.scope.userId), this.clock.now(), EMAIL_AGAIN_MS);
    if (count > 1) return;
    const { token, row } = this.newLink(kind);
    await this.tokens.replace(to.scope, row);
    this.sendLink(to, kind, token, row, write);
  }

  private newLink(kind: EmailTokenKind): { readonly token: string; readonly row: NewLink } {
    const now = this.clock.now();
    const token = randomToken();
    return { token, row: { id: this.ids.next(), kind, tokenHash: sha256Hex(token), createdAt: now, expiresAt: new Date(now.getTime() + LINK_TTL_MS[kind]) } };
  }

  private sendLink({ scope, email }: Addressee, which: EmailCampaign, token: string, { kind, tokenHash, createdAt }: NewLink, write: (link: string) => EmailContent): void {
    this.send(email, which, write(linkFor(this.config.appOrigin, kind, token)), async () => {
      await this.tokens.consume(tokenHash, kind, createdAt);
      await this.attempts.clear(emailKey(kind, scope.userId));
    });
  }

  private send(to: string, which: EmailCampaign, content: EmailContent, undo?: () => Promise<void>): void {
    this.afterwards.run(`Sending the "${which}" email`, async () => {
      try {
        await this.mailer.send({ to, ...content });
      } catch (error) {
        await undo?.();
        throw error;
      }
    });
  }
}
