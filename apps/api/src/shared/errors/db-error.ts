/** The fields of a Postgres error that are safe to log: names, never `detail`, which can carry a row's values. */
export interface PgErrorFields {
  code: string;
  table?: string;
  column?: string;
  constraint?: string;
}

export const PG_UNIQUE_VIOLATION = '23505';
export const PG_INVALID_TEXT_REPRESENTATION = '22P02';
/** A character the database cannot hold, which for UTF-8 is NUL. */
export const PG_CHARACTER_NOT_IN_REPERTOIRE = '22021';

/**
 * The driver's error, from under drizzle's "Failed query" wrapper (its `cause`), or the error itself. A Postgres error
 * carries a `severity`; a socket error's `code` (`EPIPE`) can look like a SQLSTATE, which is why `code` alone is not
 * enough.
 */
export const unwrapPgError = (error: unknown): PgErrorFields | undefined => {
  let current: unknown = error;
  for (let depth = 0; depth < 5 && current instanceof Error; depth++) {
    const fields = current as Error & Partial<PgErrorFields> & { severity?: unknown };
    if (typeof fields.code === 'string' && typeof fields.severity === 'string') {
      return { code: fields.code, table: fields.table, column: fields.column, constraint: fields.constraint };
    }
    current = current.cause;
  }
  return undefined;
};

/** True for a unique violation, of the named constraint when one is given. */
export const isUniqueViolation = (error: unknown, constraint?: string): boolean => {
  const pg = unwrapPgError(error);
  return pg?.code === PG_UNIQUE_VIOLATION && (constraint === undefined || pg.constraint === constraint);
};

/** A value Postgres cannot read as its column's type, such as an id that is not a uuid: the caller's mistake. */
export const isInvalidInput = (error: unknown): boolean => {
  const code = unwrapPgError(error)?.code;
  return code === PG_INVALID_TEXT_REPRESENTATION || code === PG_CHARACTER_NOT_IN_REPERTOIRE;
};

/** For a log line: `SQLSTATE 23505 table=users constraint=uq_users_email`. */
export const describePgCause = (error: unknown): string => {
  const pg = unwrapPgError(error);
  if (!pg) return '';
  const names = [pg.table && `table=${pg.table}`, pg.column && `column=${pg.column}`, pg.constraint && `constraint=${pg.constraint}`].filter(Boolean);
  return `\ncause: SQLSTATE ${pg.code}${names.length ? ` ${names.join(' ')}` : ''}`;
};
