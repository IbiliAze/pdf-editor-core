////////////////////////////////////////////////////////////////////////////////////?TYPES
import type { UserScope } from '../../../shared/users';
////////////////////////////////////////////////////////////////////////////////////////??

/** Who a session belongs to, read again on every request. */
export interface SessionPrincipal {
  readonly scope: UserScope;
  readonly email: string;
  /** Null until they opened a link we emailed them. */
  readonly verifiedAt: Date | null;
  readonly createdAt: Date;
}

/** An account as its owner sees it. */
export interface AccountView {
  readonly email: string;
  readonly verifiedAt: Date | null;
  readonly createdAt: Date;
  readonly wantsNews: boolean;
}
