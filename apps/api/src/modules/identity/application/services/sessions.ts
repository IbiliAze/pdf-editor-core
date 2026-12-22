////////////////////////////////////////////////////////////////////////////////??PACKAGES
import { Inject, Injectable } from '@nestjs/common';
////////////////////////////////////////////////////////////////////////////////////?INFRA
import { randomToken, sha256Hex } from '../../../../shared/crypto/secrets';
//////////////////////////////////////////////////////////////////////////////////??TOKENS
import { APP_CONFIG, CLOCK, ID_GENERATOR, LEAD_BOOK } from '../../../../shared/tokens';
import { SESSION_REPOSITORY } from '../../identity.tokens';
////////////////////////////////////////////////////////////////////////////////////?TYPES
import type { AppConfig } from '../../../../config/app-config';
import type { UserScope } from '../../../../shared/users';
////////////////////////////////////////////////////////////////////////////////////?PORTS
import type { Clock, IdGenerator, LeadBook, Tx } from '../../../../shared/ports';
import type { SessionRepository } from '../ports/repositories';
//////////////////////////////////////////////////////////////////////////////////??DOMAIN
import { looksLikeSessionToken } from '../../domain/credentials';
import type { AccountView, SessionPrincipal } from '../../domain/principal';
////////////////////////////////////////////////////////////////////////////////////////??

const DAY_MS = 24 * 60 * 60_000;

export interface SignedIn {
  /** For the cookie. Only its SHA-256 is kept. */
  readonly token: string;
  readonly account: AccountView;
}

type Known = Pick<SessionPrincipal, 'scope' | 'email' | 'verifiedAt' | 'createdAt'>;

/** The one maker and reader of sessions, whatever signed somebody in: a password, or a link in an email. */
@Injectable()
export class Sessions {
  constructor(
    @Inject(SESSION_REPOSITORY) private readonly sessions: SessionRepository,
    @Inject(LEAD_BOOK) private readonly leads: LeadBook,
    @Inject(ID_GENERATOR) private readonly ids: IdGenerator,
    @Inject(CLOCK) private readonly clock: Clock,
    @Inject(APP_CONFIG) private readonly config: AppConfig,
  ) {}

  async open(account: Known, tx?: Tx): Promise<SignedIn> {
    const now = this.clock.now();
    const token = randomToken();
    const expiresAt = new Date(now.getTime() + this.config.session.ttlDays * DAY_MS);
    await this.sessions.insert(account.scope, { id: this.ids.next(), tokenHash: sha256Hex(token), createdAt: now, expiresAt }, tx);
    return { token, account: await this.view(account, tx) };
  }

  /** Who a cookie belongs to. Undefined for none, one that has ended, and anything else that is not a session. */
  async read(token: string | undefined): Promise<SessionPrincipal | undefined> {
    return token && looksLikeSessionToken(token) ? this.sessions.findLiveByHash(sha256Hex(token), this.clock.now()) : undefined;
  }

  async close(token: string | undefined): Promise<void> {
    if (token && looksLikeSessionToken(token)) await this.sessions.deleteByHash(sha256Hex(token));
  }

  closeAll(scope: UserScope, tx?: Tx): Promise<void> {
    return this.sessions.deleteAll(scope, tx);
  }

  /** An account as its owner sees it, which takes in what `leads` knows of it. */
  async view({ scope, email, verifiedAt, createdAt }: Known, tx?: Tx): Promise<AccountView> {
    return { email, verifiedAt, createdAt, wantsNews: await this.leads.wantsNews(scope, tx) };
  }
}
