export interface DirectoryEntry {
  readonly id: string;
  readonly email: string;
  readonly createdAt: Date;
}

/** Who has an account, for the lists a command prints. Never a password, a session or a link. */
export interface AccountDirectory {
  /** Everyone who has opened a link we emailed, so every address is known to be its owner's. */
  listConfirmed(): Promise<DirectoryEntry[]>;
  /** Everyone who signed up at that moment or later, oldest first. */
  listSince(since: Date): Promise<DirectoryEntry[]>;
}
