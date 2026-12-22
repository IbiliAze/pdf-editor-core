////////////////////////////////////////////////////////////////////////////////??PACKAGES
import { DOMAIN_ERROR_STATUS } from '@pdf-editor/contracts';
//////////////////////////////////////////////////////////////////////////////////??ERRORS
import { ForbiddenError, InternalError, TooManyRequestsError, UnauthorizedError, UnavailableError, ValidationError, describePgCause, isDomainError, isInvalidInput, isUniqueViolation, unwrapPgError } from '.';
////////////////////////////////////////////////////////////////////////////////////////??

/** What node-postgres throws: an Error with the server's fields on it. */
const pgError = (fields: Record<string, string>): Error => Object.assign(new Error('duplicate key value violates unique constraint'), { severity: 'ERROR', ...fields });

describe('DomainError', () => {
  it('has a class for every kind the contracts give a status', () => {
    const errors = [ValidationError, UnauthorizedError, ForbiddenError, TooManyRequestsError, InternalError, UnavailableError].map(Kind => new Kind('internal', 'x'));
    expect(errors.map(error => error.kind).sort()).toEqual(Object.keys(DOMAIN_ERROR_STATUS).sort());
  });

  it('carries its reason, message, extra fields and own name', () => {
    const error = new ValidationError('bad_token', 'That link has expired.', { field: 'token' });
    expect(error).toMatchObject({ reason: 'bad_token', message: 'That link has expired.', extra: { field: 'token' }, name: 'ValidationError' });
    expect(isDomainError(error)).toBe(true);
    expect(isDomainError(new Error('plain'))).toBe(false);
  });
});

describe('Postgres errors', () => {
  it('finds the driver error under a wrapper', () => {
    const wrapped = new Error('Failed query: insert into users', { cause: pgError({ code: '23505', table: 'users', constraint: 'uq_users_email' }) });
    expect(unwrapPgError(wrapped)).toEqual({ code: '23505', table: 'users', column: undefined, constraint: 'uq_users_email' });
    expect(isUniqueViolation(wrapped)).toBe(true);
    expect(isUniqueViolation(wrapped, 'uq_users_email')).toBe(true);
    expect(isUniqueViolation(wrapped, 'another')).toBe(false);
    expect(describePgCause(wrapped)).toBe('\ncause: SQLSTATE 23505 table=users constraint=uq_users_email');
  });

  it('does not mistake a socket error for a Postgres one', () => {
    const socket = Object.assign(new Error('write EPIPE'), { code: 'EPIPE' });
    expect(unwrapPgError(socket)).toBeUndefined();
    expect(describePgCause(socket)).toBe('');
    expect(describePgCause('not even an error')).toBe('');
  });

  it('recognises a value of the wrong type as the caller’s mistake', () => {
    expect(isInvalidInput(pgError({ code: '22P02' }))).toBe(true);
    // A NUL, which no text in Postgres can hold.
    expect(isInvalidInput(pgError({ code: '22021' }))).toBe(true);
    expect(isInvalidInput(pgError({ code: '23505' }))).toBe(false);
    expect(describePgCause(pgError({ code: '22P02' }))).toBe('\ncause: SQLSTATE 22P02');
    expect(describePgCause(pgError({ code: '23502', table: 'users', column: 'name' }))).toBe('\ncause: SQLSTATE 23502 table=users column=name');
  });
});
