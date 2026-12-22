////////////////////////////////////////////////////////////////////////////////////?TYPES
import type { UserScope } from '../users';
////////////////////////////////////////////////////////////////////////////////////?PORTS
import type { Tx } from './unit-of-work';
////////////////////////////////////////////////////////////////////////////////////////??

/**
 * What an account has said about news from Eight Mile, for the context that signs people up and shows them their
 * settings. Consent has rules of its own, so the rows are `leads`'s and are reached only through here.
 */
export interface LeadBook {
  /** A new account: whether it asked for news, and where it came from. In the sign-up's own transaction. */
  open(scope: UserScope, lead: { readonly wantsNews: boolean; readonly source: string | null; readonly at: Date }, tx: Tx): Promise<void>;
  wantsNews(scope: UserScope, tx?: Tx): Promise<boolean>;
  /** Yes is kept with when it was given. No forgets that it ever was. */
  setWantsNews(scope: UserScope, wantsNews: boolean, at: Date, tx?: Tx): Promise<void>;
}
