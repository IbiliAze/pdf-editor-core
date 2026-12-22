/**
 * An open transaction, as far as the application layer is concerned. Opaque on purpose: use cases pass it from
 * `withTransaction` straight into repository calls and never look inside. Only the Drizzle adapter knows what it really
 * is, which keeps `application/` free of any import from the ORM.
 */
export interface Tx {
  readonly __transaction: unique symbol;
}

/** Runs `fn` inside one database transaction. */
export interface UnitOfWork {
  withTransaction<T>(fn: (tx: Tx) => Promise<T>): Promise<T>;
  /**
   * The same at Postgres's `serializable`, for a rule about rows that are not there yet: a count that must still hold
   * when the row it allows goes in. A run that loses to another is run again from the start, so `fn` must do nothing
   * that a rollback does not undo.
   */
  withSerializable<T>(fn: (tx: Tx) => Promise<T>): Promise<T>;
}
