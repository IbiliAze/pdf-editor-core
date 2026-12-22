////////////////////////////////////////////////////////////////////////////////??PACKAGES
import type { Account } from '@pdf-editor/contracts';
//////////////////////////////////////////////////////////////////////////////////??SHARED
import { wireTime } from '../../../shared/http/serialize';
//////////////////////////////////////////////////////////////////////////////////??DOMAIN
import type { AccountView } from '../domain/principal';
////////////////////////////////////////////////////////////////////////////////////////??

/** The account as it sees itself. Neither its id nor the password's hash has a way out. */
export const toAccount = ({ email, verifiedAt, createdAt, wantsNews }: AccountView): Account => ({
  email,
  verified: verifiedAt !== null,
  createdAt: wireTime(createdAt),
  marketingOptIn: wantsNews,
});
