////////////////////////////////////////////////////////////////////////////////??PACKAGES
import { DrizzleQueryError } from 'drizzle-orm/errors';
////////////////////////////////////////////////////////////////////////////////////?INFRA
import { RedactingLogger } from './redacting-logger';
import { REDACTED, faultTrace, redact, redactValue } from './redaction';
////////////////////////////////////////////////////////////////////////////////////////??

/** Somebody's email address: what an error is most likely to carry, and what no log may keep. */
const ADA = 'ada.lovelace+pdf@example.test';
/** Assembled at run time, so no leak scanner mistakes a fixture for a real secret. */
const BEARER = 'Bearer ' + 'abcDEF123ghiJKL456mnoPQR789stuVWX';

describe('redact', () => {
  it('masks a bearer header and a password in an address, and says whose database it is', () => {
    const out = redact(`auth="${BEARER}" db=postgres://pdf_editor:${'hunter'}2@db:5432/pdf_editor old=mysql://root:${'hunter'}2@db.example.test/x`);
    expect(out).toBe(`auth="Bearer ${REDACTED}" db=postgres://pdf_editor:${REDACTED}@db:5432/pdf_editor old=mysql://root:${REDACTED}@db.example.test/x`);
  });

  it("masks an email address in a mail server's refusal, and leaves a package's version alone", () => {
    expect(redact(`550 5.1.1 <${ADA}>: Recipient address rejected`)).toBe(`550 5.1.1 <${REDACTED}>: Recipient address rejected`);
    const frame = 'at run (/app/node_modules/.pnpm/nodemailer@10.6.10/node_modules/nodemailer/lib/mailer.js:1:1)';
    expect(redact(frame)).toBe(frame);
  });

  it("masks the token of a link in an email, which is all it takes to sign in", () => {
    const token = 'q7F2'.repeat(10);
    expect(redact(`GET /app/verify?token=${token} 200`)).toBe(`GET /app/verify?token=${REDACTED} 200`);
    expect(redact(`<a href="https://pdf.test/app/reset?a=1&token=${token}">`)).toBe(`<a href="https://pdf.test/app/reset?a=1&token=${REDACTED}">`);
  });

  it("masks the session cookie's value and keeps its name", () => {
    expect(redact('cookie: em_session=abc123def456; Path=/')).toBe(`cookie: em_session=${REDACTED}; Path=/`);
  });

  it("masks the values drizzle appends to a failed query, and keeps the query", () => {
    const message = 'Failed query: insert into users (name) values ($1)\nparams: the private text of a row';
    expect(redact(message)).toBe(`Failed query: insert into users (name) values ($1)\nparams: ${REDACTED}`);
  });

  it('drops a failed query\'s values whole, however many lines a message body spans', () => {
    const error = new DrizzleQueryError('insert into users (name) values ($1)', ['first line\nthe unspoken second line\n    at not a frame'], new Error('statement timeout'));
    const trace = faultTrace(error);
    expect(trace).toContain('Failed query: insert into users (name) values ($1)');
    expect(trace).toContain(`params: ${REDACTED}`);
    expect(trace).not.toMatch(/first line|unspoken second line|not a frame/);
    // The frames still say where it failed.
    expect(trace).toMatch(/\n\s+at /);
    expect((redactValue(error) as Error).message).not.toMatch(/unspoken/);
    expect((redactValue(error) as Error).stack).not.toMatch(/unspoken/);
  });

  it('drops the values of an error that carries params but no query text, and whose stack does not repeat its message', () => {
    const error = Object.assign(new Error('the private message text'), { params: ['the private value'], query: 42 });
    error.stack = 'a stack written elsewhere';
    const trace = faultTrace(error);
    expect(trace).toBe(`Failed query: \nparams: ${REDACTED}`);
    expect(trace).not.toMatch(/private/);
  });

  it('traces an error without a stack by its message', () => {
    const error = new Error(`no such person ${ADA}`);
    error.stack = undefined;
    expect(faultTrace(error)).toBe(`no such person ${REDACTED}`);
    expect((redactValue(error) as Error).stack).toBeUndefined();
    expect((redactValue(error) as Error).message).toBe(`no such person ${REDACTED}`);
  });

  it('traces anything thrown, an error or not', () => {
    expect(faultTrace(new Error(`no such person ${ADA}`))).toMatch(/^Error: no such person \[redacted\]\n/);
    expect(faultTrace('plain')).toBe('plain');
  });

  it('leaves ordinary text alone', () => {
    const line = 'Deleted 3 ended sessions';
    expect(redact(line)).toBe(line);
  });
});

describe('redactValue', () => {
  it('redacts an error’s message and stack, keeping its name', () => {
    const error = new TypeError(`no such person ${ADA}`);
    const safe = redactValue(error) as Error;
    expect(safe.name).toBe('TypeError');
    expect(safe.message).toBe(`no such person ${REDACTED}`);
    expect(safe.stack).not.toContain(ADA);
  });

  it('passes other values through', () => {
    const value = { count: 3 };
    expect(redactValue(value)).toBe(value);
    expect(redactValue(undefined)).toBeUndefined();
  });
});

describe('RedactingLogger', () => {
  it('redacts every level before it writes', () => {
    const out = vi.spyOn(process.stdout, 'write').mockImplementation(() => true);
    const err = vi.spyOn(process.stderr, 'write').mockImplementation(() => true);
    const logger = new RedactingLogger('Test', { logLevels: ['fatal', 'error', 'warn', 'log', 'debug', 'verbose'] });

    logger.log(`log ${ADA}`);
    logger.warn(`warn ${ADA}`);
    logger.debug(`debug ${ADA}`);
    logger.verbose(`verbose ${ADA}`);
    logger.error(`error ${ADA}`, `stack with ${ADA}`);
    logger.fatal(`fatal ${ADA}`);

    const written = [...out.mock.calls, ...err.mock.calls].map(([chunk]) => String(chunk)).join('');
    out.mockRestore();
    err.mockRestore();
    for (const level of ['log', 'warn', 'debug', 'verbose', 'error', 'fatal']) expect(written).toContain(`${level} ${REDACTED}`);
    expect(written).toContain(`stack with ${REDACTED}`);
    expect(written).not.toContain(ADA);
  });
});

describe('RedactingLogger in production', () => {
  let written: string[];

  beforeEach(() => {
    written = [];
    for (const stream of [process.stdout, process.stderr]) {
      vi.spyOn(stream, 'write').mockImplementation(chunk => {
        written.push(String(chunk));
        return true;
      });
    }
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  const json = () => new RedactingLogger('Test', { json: true, logLevels: ['fatal', 'error', 'warn', 'log', 'debug', 'verbose'] });
  const lastLine = () => JSON.parse(written.at(-1) ?? '{}') as Record<string, unknown>;

  it('writes one JSON object per line, with the message text untouched and still redacted', () => {
    json().log(`Listening on port 5000. ${ADA}`);

    expect(written.at(-1)?.trimEnd().includes('\n')).toBe(false);
    expect(lastLine()).toMatchObject({ message: `Listening on port 5000. ${REDACTED}`, context: 'Test' });
    expect(written.join('')).not.toContain(ADA);
  });

  it.each([
    ['log', 'info'],
    ['verbose', 'debug'],
    ['debug', 'debug'],
    ['warn', 'warn'],
    ['error', 'error'],
    ['fatal', 'fatal'],
  ] as const)('writes %s as level %s, a name a log collector knows', (method, level) => {
    json()[method]('a message');

    expect(lastLine().level).toBe(level);
  });
});
