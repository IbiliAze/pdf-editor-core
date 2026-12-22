/**
 * The account a call acts for: the first parameter of every port method that reads or writes an account's rows. One is
 * made only from a credential (a session, a password, a link in an email) and by signing up, which `modules/users.test.ts`
 * holds. Everything else passes along the one it was handed. A request never names it.
 */
export interface UserScope {
  readonly userId: string;
}
