////////////////////////////////////////////////////////////////////////////////??PACKAGES
import type { EmailTokenKind } from '@pdf-editor/contracts';
////////////////////////////////////////////////////////////////////////////////////?TYPES
import type { UserScope } from '../../../../shared/users';
////////////////////////////////////////////////////////////////////////////////////?PORTS
import type { Tx } from '../../../../shared/ports';
//////////////////////////////////////////////////////////////////////////////////??DOMAIN
import type { SessionPrincipal } from '../../domain/principal';
////////////////////////////////////////////////////////////////////////////////////////??

export interface AccountRecord {
  readonly scope: UserScope;
  readonly email: string;
  readonly passwordHash: string;
  readonly verifiedAt: Date | null;
  readonly createdAt: Date;
}

export interface NewAccount {
  readonly id: string;
  readonly email: string;
  readonly passwordHash: string;
  readonly createdAt: Date;
}

export interface UserRepository {
  findByEmail(email: string, tx?: Tx): Promise<AccountRecord | undefined>;
  /** Undefined when the email has an account already, one made a moment ago by another request included. */
  insert(row: NewAccount, tx?: Tx): Promise<AccountRecord | undefined>;
  find(scope: UserScope, tx?: Tx): Promise<AccountRecord | undefined>;
  /** Locks the account's row to the end of the transaction, so nothing new can be written against it meanwhile. */
  lock(scope: UserScope, tx: Tx): Promise<AccountRecord | undefined>;
  /** Marks the address as theirs, once. Whether it was not before. */
  confirm(scope: UserScope, at: Date, tx?: Tx): Promise<boolean>;
  setPassword(scope: UserScope, passwordHash: string, tx?: Tx): Promise<void>;
  /** Its sessions and links go with it. */
  delete(scope: UserScope, tx?: Tx): Promise<void>;
}

export interface SessionRepository {
  insert(scope: UserScope, row: { readonly id: string; readonly tokenHash: string; readonly createdAt: Date; readonly expiresAt: Date }, tx?: Tx): Promise<void>;
  findLiveByHash(tokenHash: string, now: Date, tx?: Tx): Promise<SessionPrincipal | undefined>;
  deleteByHash(tokenHash: string, tx?: Tx): Promise<void>;
  deleteAll(scope: UserScope, tx?: Tx): Promise<void>;
  /** Every session past its end, whoever's it was. Answers how many. */
  deleteExpired(now: Date, tx?: Tx): Promise<number>;
}

export interface NewLink {
  readonly id: string;
  readonly kind: EmailTokenKind;
  readonly tokenHash: string;
  readonly createdAt: Date;
  readonly expiresAt: Date;
}

export interface EmailTokenRepository {
  /** Keeps a new link, in place of the account's last one of its kind: that one stops working. */
  replace(scope: UserScope, row: NewLink, tx?: Tx): Promise<void>;
  /** Keeps a new link only when the account has none of its kind that still works. Whether it did. */
  addUnlessLive(scope: UserScope, row: NewLink, tx?: Tx): Promise<boolean>;
  isLive(tokenHash: string, kind: EmailTokenKind, now: Date, tx?: Tx): Promise<boolean>;
  /** Uses a link up and answers whose it was. Of two requests with one link, one is answered. */
  consume(tokenHash: string, kind: EmailTokenKind, now: Date, tx?: Tx): Promise<UserScope | undefined>;
  deleteAll(scope: UserScope, tx?: Tx): Promise<void>;
  deleteExpired(now: Date, tx?: Tx): Promise<number>;
}

export interface AttemptCounterRepository {
  /**
   * Counts one more in one statement, so concurrent ones queue on the row and none is lost, and answers the count and
   * when it starts again at nothing. A window that has passed starts again at one.
   */
  bump(key: string, now: Date, windowMs: number): Promise<{ readonly count: number; readonly endsAt: Date }>;
  /** Takes one back, for what turned out not to have happened. */
  takeBack(key: string): Promise<void>;
  clear(key: string): Promise<void>;
  /** Deletes every count that began before then. Answers how many. */
  deleteStartedBefore(before: Date): Promise<number>;
}
