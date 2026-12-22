//////////////////////////////////////////////////////////////////////////////////??CONFIG
import { ConfigError, buildAppConfig, logLevelsFor } from './app-config';
////////////////////////////////////////////////////////////////////////////////////////??

const ENV = { DATABASE_URL: 'postgres://db/test', APP_ORIGIN: 'https://pdf.test/' };

const problems = (env: NodeJS.ProcessEnv): string => {
  try {
    buildAppConfig(env);
  } catch (error) {
    if (error instanceof ConfigError) return error.message;
    throw error;
  }
  return 'none';
};

describe('buildAppConfig', () => {
  it('fills in everything that has a default', () => {
    expect(buildAppConfig(ENV)).toEqual({
      env: 'development',
      isProd: false,
      port: 5_011,
      database: { url: 'postgres://db/test' },
      appOrigin: 'https://pdf.test',
      logLevel: 'log',
      session: { ttlDays: 30, isSecure: true },
      mail: { transport: 'smtp', server: undefined, from: 'Eight Mile PDF <no-reply@eightmile.co.uk>' },
    });
  });

  it('names everything that is missing or wrong at once, and never a value', () => {
    const message = problems({ DATABASE_URL: 'mysql://root:hunter2@db/x', PORT: 'http', SESSION_TTL_DAYS: '0', MAIL_FROM: 'nobody' });
    for (const name of ['PORT', 'DATABASE_URL', 'APP_ORIGIN', 'SESSION_TTL_DAYS', 'MAIL_FROM']) expect(message).toContain(`${name}: `);
    expect(message).not.toContain('hunter2');
  });

  it('reads an empty variable as unset', () => {
    expect(buildAppConfig({ ...ENV, PORT: '', SMTP_HOST: '' })).toMatchObject({ port: 5_011, mail: { server: undefined } });
  });

  it('takes an origin and nothing longer, because the header it is compared with has no path', () => {
    expect(problems({ ...ENV, APP_ORIGIN: 'https://pdf.test/app' })).toContain('APP_ORIGIN: must be an address with no path');
    expect(problems({ ...ENV, APP_ORIGIN: 'ftp://pdf.test' })).toContain('APP_ORIGIN: ');
  });

  it('refuses in production what would leave a session, a link or a whole sign-up open to anyone, and names it with the rest', () => {
    const production = { ...ENV, NODE_ENV: 'production', SMTP_HOST: 'relay' };
    expect(problems(production)).toBe('none');
    expect(problems({ ...production, APP_ORIGIN: 'http://pdf.test' })).toContain('APP_ORIGIN: must be https in production');
    expect(problems({ ...production, SECURE_COOKIES: 'false' })).toContain('SECURE_COOKIES: ');
    expect(problems({ ...production, MAIL_TRANSPORT: 'json' })).toContain('MAIL_TRANSPORT: ');
    const several = problems({ NODE_ENV: 'production', APP_ORIGIN: 'http://pdf.test', PORT: 'http' });
    for (const name of ['PORT', 'APP_ORIGIN', 'DATABASE_URL', 'SMTP_HOST']) expect(several).toContain(`${name}: `);
  });

  it("starts with the settings 0.x's server has, once it is given a Postgres", () => {
    const before = {
      PORT: '3000', HOST: '0.0.0.0', DB_HOST: 'db', DB_PORT: '3306', DB_NAME: 'x', DB_USERNAME: 'x', DB_PASSWORD: 'x', APP_ORIGIN: 'https://pdf.test', SESSION_TTL_DAYS: '30', SECURE_COOKIES: 'true',
      TRUST_PROXY_HOPS: '2', MAIL_TRANSPORT: 'smtp', SMTP_HOST: 'relay', SMTP_PORT: '587', SMTP_SECURE: 'false', SMTP_USER: 'x', SMTP_PASS: 'x', MAIL_FROM: 'Eight Mile PDF <a@b.test>', LOG_LEVEL: 'info',
    };
    expect(buildAppConfig({ ...before, NODE_ENV: 'production', DATABASE_URL: 'postgres://db/x' })).toMatchObject({ isProd: true, logLevel: 'log' });
    expect(buildAppConfig({ ...ENV, LOG_LEVEL: 'trace' }).logLevel).toBe('verbose');
  });

  it('allows plain http, printed emails and no server on a laptop', () => {
    expect(buildAppConfig({ ...ENV, APP_ORIGIN: 'http://localhost:5010', SECURE_COOKIES: 'false', MAIL_TRANSPORT: 'json' })).toMatchObject({
      appOrigin: 'http://localhost:5010',
      session: { isSecure: false },
      mail: { transport: 'json' },
    });
  });

  it('reads the mail server, and refuses a user with no password', () => {
    const PASS = 'app'.repeat(4);
    expect(buildAppConfig({ ...ENV, SMTP_HOST: 'relay', SMTP_PORT: '465', SMTP_SECURE: 'true', SMTP_USER: 'sender', SMTP_PASS: PASS, MAIL_FROM: 'a@b.test' }).mail).toEqual({
      transport: 'smtp',
      server: { host: 'relay', port: 465, secure: true, user: 'sender', pass: PASS },
      from: 'a@b.test',
    });
    expect(problems({ ...ENV, SMTP_HOST: 'relay', SMTP_USER: 'sender' })).toContain('SMTP_PASS: ');
  });
});

describe('logLevelsFor', () => {
  it('prints a level and everything more severe', () => {
    expect(logLevelsFor('warn')).toEqual(['fatal', 'error', 'warn']);
  });
});
