////////////////////////////////////////////////////////////////////////////////??PACKAGES
import { BadRequestException, Logger, NotFoundException, type ArgumentsHost } from '@nestjs/common';
import { z } from 'zod';
////////////////////////////////////////////////////////////////////////////////////?INFRA
import { DomainExceptionFilter, describeException, retryAfterOf } from './domain-exception.filter';
//////////////////////////////////////////////////////////////////////////////////??ERRORS
import { ForbiddenError, InternalError, TooManyRequestsError, UnavailableError, ValidationError } from '../errors';
////////////////////////////////////////////////////////////////////////////////////////??

/** A reply double with just what the filter touches. */
const fakeReply = (state: { sent?: boolean; headersSent?: boolean; writableEnded?: boolean } = {}) => {
  const reply = {
    sent: state.sent ?? false,
    raw: { headersSent: state.headersSent ?? false, writableEnded: state.writableEnded ?? false, destroy: vi.fn() },
    status: vi.fn(),
    header: vi.fn(),
    send: vi.fn(),
  };
  reply.status.mockReturnValue(reply);
  reply.header.mockReturnValue(reply);
  return reply;
};

const hostFor = (reply: unknown): ArgumentsHost => ({ switchToHttp: () => ({ getResponse: () => reply }) }) as unknown as ArgumentsHost;

describe('describeException', () => {
  it('answers a domain error with its status, reason and extra fields', () => {
    expect(describeException(new ValidationError('bad_token', 'That link has expired.', { field: 'token' }))).toEqual({
      status: 400,
      body: { field: 'token', message: 'That link has expired.', error: 'bad_token' },
    });
  });

  it('never lets an extra field overwrite the message or the reason', () => {
    const { body } = describeException(new ForbiddenError('unverified', 'Refused.', { message: 'no', error: 'no' }));
    expect(body).toMatchObject({ message: 'Refused.', error: 'unverified' });
  });

  it('answers a schema failure as invalid input, naming each path', () => {
    const result = z.object({ name: z.string(), by: z.number() }).safeParse({ by: 'x' });
    expect(result.success).toBe(false);
    const { status, body } = describeException(result.error);
    expect(status).toBe(400);
    expect(body.error).toBe('invalid');
    expect(body.message).toMatch(/^name: .+, by: .+$/);
  });

  it('leaves the name out of the sentence when one field is the matter, because the form shows it under that field', () => {
    const result = z.object({ name: z.string('Enter a name') }).safeParse({});
    expect(describeException(result.error).body).toEqual({ field: 'name', message: 'Enter a name', error: 'invalid' });
  });

  it('names the field when one field is the matter, and an option it does not know by its own name', () => {
    const schema = z.object({ margin: z.string(), viewport: z.object({ width: z.number() }).optional() }).strict();
    const fieldOf = (input: object): unknown => describeException(schema.safeParse(input).error).body.field;
    expect(fieldOf({})).toBe('margin');
    expect(fieldOf({ margin: '1', viewport: { width: 'x' } })).toBe('viewport.width');
    expect(fieldOf({ margin: '1', margn: '2' })).toBe('margn');
    expect(fieldOf({ margin: '1', a: 1, b: 2 })).toBeUndefined();
    expect(fieldOf({ margin: 1, margn: '2' })).toBeUndefined();
    // Two rules broken by one field are still one field.
    const strict = z.object({ name: z.string().min(1).regex(/^a/) });
    expect(describeException(strict.safeParse({ name: '' }).error).body.field).toBe('name');
  });

  it("answers Nest's own exceptions with their status and message, dropping a status name posing as a reason", () => {
    expect(describeException(new NotFoundException('Cannot GET /api/nope'))).toEqual({ status: 404, body: { message: 'Cannot GET /api/nope' } });
    expect(describeException(new BadRequestException(['a is wrong', 'b is wrong']))).toEqual({ status: 400, body: { message: 'a is wrong, b is wrong', error: 'invalid' } });
    expect(describeException(new BadRequestException({ message: 'Stale.', error: 'bad_token' }))).toEqual({
      status: 400,
      body: { message: 'Stale.', error: 'bad_token' },
    });
    // A response object without a readable message falls back to the exception's own.
    expect(describeException(new BadRequestException({ message: 42 }))).toEqual({ status: 400, body: { message: 'Bad Request Exception', error: 'invalid' } });
  });

  it('answers a value Postgres cannot read as invalid input', () => {
    const pg = Object.assign(new Error('invalid input syntax for type uuid: "x"'), { code: '22P02', severity: 'ERROR' });
    expect(describeException(pg)).toMatchObject({ status: 400, body: { error: 'invalid' } });
  });

  it("keeps a 4xx that Fastify raised, without repeating its message", () => {
    const tooLarge = Object.assign(new Error('Request body is too large'), { statusCode: 413 });
    expect(describeException(tooLarge)).toEqual({ status: 413, body: { message: 'Payload Too Large' } });
    expect(describeException(Object.assign(new Error('Unexpected end of JSON input'), { statusCode: 400 }))).toEqual({ status: 400, body: { message: 'Bad Request', error: 'invalid' } });
    // A 4xx with no standard name reads as a bad request.
    expect(describeException(Object.assign(new Error('odd'), { statusCode: 499 }))).toEqual({ status: 499, body: { message: 'Bad Request' } });
  });

  it('hides anything unexpected behind a plain 500', () => {
    expect(describeException(new Error('connection to 10.0.0.5 refused'))).toEqual({
      status: 500,
      body: { message: 'Something went wrong on our side.', error: 'internal' },
    });
    expect(describeException('a string thrown')).toMatchObject({ status: 500 });
  });
});

describe('DomainExceptionFilter', () => {
  let logged: ReturnType<typeof vi.spyOn>;
  beforeEach(() => {
    logged = vi.spyOn(Logger.prototype, 'error').mockImplementation(() => undefined);
  });

  it('sends the answer, and logs a fault with its secrets masked', () => {
    const reply = fakeReply();
    new DomainExceptionFilter().catch(new InternalError('internal', `boom Bearer ${'a'.repeat(40)}`), hostFor(reply));
    expect(reply.status).toHaveBeenCalledWith(500);
    expect(reply.send).toHaveBeenCalledWith({ message: 'Something went wrong on our side.', error: 'internal' });
    expect(logged).toHaveBeenCalledOnce();
    expect(String(logged.mock.calls[0]?.[0])).not.toContain('a'.repeat(40));
  });

  it('does not log a request the caller got wrong, nor a dependency that is down', () => {
    new DomainExceptionFilter().catch(new ForbiddenError('unverified', 'Refused.'), hostFor(fakeReply()));
    new DomainExceptionFilter().catch(new UnavailableError('unavailable', 'Down.'), hostFor(fakeReply()));
    expect(logged).not.toHaveBeenCalled();
  });

  it('leaves a reply that was already sent alone', () => {
    const reply = fakeReply({ sent: true });
    new DomainExceptionFilter().catch(new ForbiddenError('unverified', 'Refused.'), hostFor(reply));
    expect(reply.send).not.toHaveBeenCalled();
    expect(reply.raw.destroy).not.toHaveBeenCalled();
  });

  it('says how long to wait in Retry-After when a 429 knows', () => {
    const reply = fakeReply();
    new DomainExceptionFilter().catch(new TooManyRequestsError('rate_limited', 'Wait.', { retryAfterSeconds: 89.2 }), hostFor(reply));
    expect(reply.header).toHaveBeenCalledWith('Retry-After', '90');
    expect(reply.status).toHaveBeenCalledWith(429);

    const silent = fakeReply();
    new DomainExceptionFilter().catch(new ForbiddenError('unverified', 'Refused.', { retryAfterSeconds: 5 }), hostFor(silent));
    expect(silent.header).not.toHaveBeenCalled();
  });

  it('cuts off an answer already on its way instead of answering through Fastify', () => {
    const reply = fakeReply({ headersSent: true });
    new DomainExceptionFilter().catch(new Error('stream broke'), hostFor(reply));
    expect(reply.raw.destroy).toHaveBeenCalledOnce();
    expect(reply.send).not.toHaveBeenCalled();

    const ended = fakeReply({ headersSent: true, writableEnded: true });
    new DomainExceptionFilter().catch(new Error('stream broke'), hostFor(ended));
    expect(ended.raw.destroy).not.toHaveBeenCalled();
  });
});

describe('retryAfterOf', () => {
  it('reads whole seconds from a 429 only, and only a positive number', () => {
    expect(retryAfterOf(429, { retryAfterSeconds: 1 })).toBe(1);
    expect(retryAfterOf(429, { retryAfterSeconds: 0.2 })).toBe(1);
    expect(retryAfterOf(429, { retryAfterSeconds: 0 })).toBeUndefined();
    expect(retryAfterOf(429, { retryAfterSeconds: '30' })).toBeUndefined();
    expect(retryAfterOf(429, {})).toBeUndefined();
    expect(retryAfterOf(409, { retryAfterSeconds: 30 })).toBeUndefined();
  });
});
