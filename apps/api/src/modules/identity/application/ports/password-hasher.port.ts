/** An account's password, stored as a slow hash. */
export interface PasswordHasher {
  hash(plain: string): Promise<string>;
  /** False for a wrong password and for a malformed hash. Never throws. */
  verify(plain: string, hashed: string): Promise<boolean>;
}
