////////////////////////////////////////////////////////////////////////////////??PACKAGES
import { Catch, HttpException, Logger, type ArgumentsHost, type ExceptionFilter } from '@nestjs/common';
import { DOMAIN_ERROR_STATUS, isErrorReason, type ErrorReason } from '@pdf-editor/contracts';
import type { FastifyReply } from 'fastify';
import { STATUS_CODES } from 'node:http';
import { ZodError } from 'zod';
////////////////////////////////////////////////////////////////////////////////////?INFRA
import { faultTrace } from '../logging/redaction';
//////////////////////////////////////////////////////////////////////////////////??ERRORS
import { describePgCause, isDomainError, isInvalidInput } from '../errors';
////////////////////////////////////////////////////////////////////////////////////////??

interface ErrorPayload {
  status: number;
  body: { message: string; error?: ErrorReason } & Record<string, unknown>;
}

/**
 * The one place an error becomes an HTTP answer: `{ message, error?, ...extra }`.
 *
 * A domain error's status comes from `DOMAIN_ERROR_STATUS` and its reason is answered as `error`, which is what the UI
 * branches on. Nothing else answers an `error` that is not a reason, and nothing unexpected answers its detail: a 500
 * says only that it happened, and the log has the rest, redacted.
 */
@Catch()
export class DomainExceptionFilter implements ExceptionFilter {
  private readonly logger = new Logger('DomainExceptionFilter');

  catch(exception: unknown, host: ArgumentsHost): void {
    const reply = host.switchToHttp().getResponse<FastifyReply>();
    const { status, body } = describeException(exception);

    // A 503 is a dependency that is down (the health route says which), not a fault in the code.
    if (status >= 500 && status !== DOMAIN_ERROR_STATUS.Unavailable) {
      this.logger.error(`${faultTrace(exception)}${describePgCause(exception)}`);
    }

    if (reply.sent) return;

    // An answer already on its way is no longer Fastify's to change: writing through `reply` would be ignored and the
    // request would hang. The connection is cut, so the caller sees a broken transfer and not half an answer.
    if (reply.raw.headersSent) {
      if (!reply.raw.writableEnded) reply.raw.destroy();
      return;
    }

    const retryAfter = retryAfterOf(status, body);
    if (retryAfter !== undefined) void reply.header('Retry-After', String(retryAfter));
    void reply.status(status).send(body);
  }
}

/** A 429 that says how long to wait (`retryAfterSeconds` in its extra fields) says it in `Retry-After` too. */
export const retryAfterOf = (status: number, body: Record<string, unknown>): number | undefined => {
  const seconds = body.retryAfterSeconds;
  return status === DOMAIN_ERROR_STATUS.TooManyRequests && typeof seconds === 'number' && seconds > 0 ? Math.ceil(seconds) : undefined;
};

export const describeException = (exception: unknown): ErrorPayload => {
  // A fault says only that it happened; the log has the rest, redacted.
  if (isDomainError(exception) && exception.kind !== 'Internal') {
    return {
      status: DOMAIN_ERROR_STATUS[exception.kind],
      body: { ...exception.extra, message: exception.message, error: exception.reason },
    };
  }

  if (exception instanceof ZodError) {
    return { status: DOMAIN_ERROR_STATUS.Validation, body: { ...invalidOf(exception), error: 'invalid' } };
  }

  if (exception instanceof HttpException) {
    // Nest's own: an unknown route, a body that is not JSON or is too large. Its `error` is a status name, not a reason, and a 400 is the
    // same mistake as a body that does not fit its schema.
    const response = exception.getResponse();
    const raw = typeof response === 'string' ? response : (response as { message?: unknown }).message;
    const message = Array.isArray(raw) ? raw.join(', ') : typeof raw === 'string' ? raw : exception.message;
    const named = typeof response === 'object' ? (response as { error?: unknown }).error : undefined;
    const status = exception.getStatus();
    const reason = isErrorReason(named) ? named : status === DOMAIN_ERROR_STATUS.Validation ? 'invalid' : undefined;
    return { status, body: { message, ...(reason ? { error: reason } : {}) } };
  }

  // A value that Postgres cannot read as its column's type is bad input, not a fault.
  if (isInvalidInput(exception)) {
    return { status: DOMAIN_ERROR_STATUS.Validation, body: { message: 'A value in the request is not in the expected form.', error: 'invalid' } };
  }

  // A 4xx Fastify raised itself (a body of a type nothing reads) keeps its status. Its name is the
  // message, and a 400 is `invalid` here too.
  const clientStatus = clientErrorStatusOf(exception);
  if (clientStatus !== undefined) {
    return { status: clientStatus, body: { message: STATUS_CODES[clientStatus] ?? 'Bad Request', ...(clientStatus === DOMAIN_ERROR_STATUS.Validation ? { error: 'invalid' } : {}) } };
  }

  return { status: DOMAIN_ERROR_STATUS.Internal, body: { message: 'Something went wrong on our side.', error: 'internal' } };
};

const clientErrorStatusOf = (exception: unknown): number | undefined => {
  const status = typeof exception === 'object' && exception !== null ? (exception as { statusCode?: unknown }).statusCode : undefined;
  return typeof status === 'number' && Number.isInteger(status) && status >= 400 && status < 500 ? status : undefined;
};

/**
 * The one field a schema refused, or the one key it does not know, beside a sentence that the form can show under it.
 * With several there is no one field to name, so the message names each.
 */
const invalidOf = (error: ZodError): { field?: string; message: string } => {
  const { issues } = error;
  const fields = new Set(issues.flatMap(issue => (issue.code === 'unrecognized_keys' ? issue.keys.map(key => [...issue.path, key]) : [issue.path])).map(path => path.join('.')));
  const [only] = fields;
  return fields.size === 1 && only ? { field: only, message: issues.map(issue => issue.message).join(', ') } : { message: formatZodError(error) };
};

export const formatZodError = (error: ZodError): string =>
  error.issues
    .map(issue => {
      const path = issue.path.join('.');
      return path ? `${path}: ${issue.message}` : issue.message;
    })
    .join(', ');
