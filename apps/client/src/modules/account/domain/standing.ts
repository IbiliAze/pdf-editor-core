////////////////////////////////////////////////////////////////////////////////??PACKAGES
import type { Account } from '@pdf-editor/contracts';
////////////////////////////////////////////////////////////////////////////////////////??

/**
 * Where the person at this browser stands: `unknown` until the server has been asked, `away` when it does not answer,
 * `none` without an account, `unconfirmed` until the link in the email has been followed.
 */
export type Standing = 'unknown' | 'away' | 'none' | 'unconfirmed' | 'confirmed';

export interface AccountAnswer {
  account?: Account;
  /** The status of a refusal, and 0 when nothing answered. */
  refusedWith?: number;
}

/** A server that is broken is no more use than one that cannot be reached, and neither says that nobody is signed in. */
const isAway = (status: number): boolean => status === 0 || status >= 500;

export const standingOf = ({ account, refusedWith }: AccountAnswer): Standing => {
  if (refusedWith !== undefined) return isAway(refusedWith) ? 'away' : 'none';
  if (!account) return 'unknown';
  return account.verified ? 'confirmed' : 'unconfirmed';
};

/**
 * Whether a download may go ahead. An account is asked for as a matter of business and not of security: the file is made
 * in the browser, so nobody can be kept from it. That is also why nobody is held up while the server is away.
 */
export const mayDownload = (standing: Standing): boolean => standing === 'confirmed' || standing === 'away';
