////////////////////////////////////////////////////////////////////////////////??PACKAGES
import { SESSION_DAYS } from '@pdf-editor/contracts';
import { z } from 'zod';
////////////////////////////////////////////////////////////////////////////////////////??

/** Most severe first: a level prints itself and everything above it. */
export const LOG_LEVELS = ['fatal', 'error', 'warn', 'log', 'debug', 'verbose'] as const;
export type AppLogLevel = (typeof LOG_LEVELS)[number];

/** What 0.x's logger, and most others, call two of them. The settings of a server that is there already say `info`. */
const OTHER_NAMES: Partial<Record<string, AppLogLevel>> = { info: 'log', trace: 'verbose' };

const whole = (min: number, max: number, fallback: number) => z.coerce.number().int().min(min).max(max).default(fallback);

const zEnv = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: whole(1, 65_535, 5_011),
  DATABASE_URL: z.string().regex(/^postgres(ql)?:\/\//, 'must be a postgres:// address'),
  APP_ORIGIN: z
    .url({ protocol: /^https?$/, error: 'must be an http(s) address' })
    .transform(address => address.replace(/\/+$/, ''))
    .refine(address => new URL(address).origin === address, 'must be an address with no path'),
  LOG_LEVEL: z.preprocess(level => OTHER_NAMES[String(level)] ?? level, z.enum(LOG_LEVELS).default('log')),

  SESSION_TTL_DAYS: whole(1, 365, SESSION_DAYS),
  SECURE_COOKIES: z.enum(['true', 'false']).default('true'),

  MAIL_TRANSPORT: z.enum(['smtp', 'json']).default('smtp'),
  SMTP_HOST: z.string().optional(),
  SMTP_PORT: whole(1, 65_535, 587),
  SMTP_SECURE: z.enum(['true', 'false']).default('false'),
  SMTP_USER: z.string().optional(),
  SMTP_PASS: z.string().optional(),
  MAIL_FROM: z
    .string()
    .refine(from => z.email().safeParse(/^[^<>]*<([^<>]+)>$/.exec(from)?.[1] ?? from).success, 'must be an email address, or a name and then the address in < >')
    .default('Eight Mile PDF <no-reply@eightmile.co.uk>'),
});

export interface AppConfig {
  env: 'development' | 'test' | 'production';
  isProd: boolean;
  port: number;
  database: { url: string };
  /** Where people reach Eight Mile PDF, with no slash after it. Links in emails are made on it, and a write from a page anywhere else is refused. */
  appOrigin: string;
  /** The most verbose level the logs print. */
  logLevel: AppLogLevel;
  session: {
    ttlDays: number;
    /** Whether the cookie travels over https alone. Off only for plain http on somebody's own machine. */
    isSecure: boolean;
  };
  mail: MailConfig;
}

export interface MailConfig {
  /** `json` prints every email instead of sending it. Refused in production. */
  transport: 'smtp' | 'json';
  /** Undefined without `SMTP_HOST`: a laptop then prints an email. Production does not start without one. */
  server: SmtpServer | undefined;
  from: string;
}

export interface SmtpServer {
  host: string;
  port: number;
  /** TLS from the first byte, as on port 465. Without it the connection is upgraded if the server offers, and with a user it must. */
  secure: boolean;
  user: string | undefined;
  pass: string | undefined;
}

/** Names the variables that are missing or wrong, never their values. */
export class ConfigError extends Error {
  constructor(problems: string[]) {
    super(`Invalid environment:\n  ${problems.join('\n  ')}`);
    this.name = 'ConfigError';
  }
}

/**
 * The API's settings, read once from the environment and injected as `APP_CONFIG`. Nothing below the config module
 * reads `process.env`. A missing or malformed variable stops the boot, naming every problem at once.
 *
 * `TEST_DATABASE_URL` is the tests' alone, and the old database's settings are the import's, so neither is read here.
 */
export const buildAppConfig = (env: NodeJS.ProcessEnv): AppConfig => {
  // An env file's `KEY=` means unset, not an empty value.
  const present = Object.fromEntries(Object.entries(env).filter(([, value]) => value !== undefined && value !== ''));
  const parsed = zEnv.safeParse(present);
  const isProd = present.NODE_ENV === 'production';
  const refused = [
    isProd && /^http:/i.test(present.APP_ORIGIN ?? '') && 'APP_ORIGIN: must be https in production',
    isProd && present.SECURE_COOKIES === 'false' && 'SECURE_COOKIES: must not be false in production',
    isProd && present.MAIL_TRANSPORT === 'json' && 'MAIL_TRANSPORT: must not be json in production, where the log would then hold links that sign people in',
    // Nobody could confirm an account, and so nobody could download, and nothing would say why.
    isProd && !present.SMTP_HOST && 'SMTP_HOST: is needed in production',
    present.SMTP_USER && !present.SMTP_PASS && 'SMTP_PASS: is needed with SMTP_USER',
  ].filter(problem => typeof problem === 'string');
  const malformed = parsed.error?.issues.map(issue => `${issue.path.join('.')}: ${issue.message}`) ?? [];
  if (!parsed.success || refused.length) throw new ConfigError([...malformed, ...refused]);

  const values = parsed.data;
  return {
    env: values.NODE_ENV,
    isProd,
    port: values.PORT,
    database: { url: values.DATABASE_URL },
    appOrigin: values.APP_ORIGIN,
    logLevel: values.LOG_LEVEL,
    session: { ttlDays: values.SESSION_TTL_DAYS, isSecure: values.SECURE_COOKIES === 'true' },
    mail: {
      transport: values.MAIL_TRANSPORT,
      server: values.SMTP_HOST ? { host: values.SMTP_HOST, port: values.SMTP_PORT, secure: values.SMTP_SECURE === 'true', user: values.SMTP_USER, pass: values.SMTP_PASS } : undefined,
      from: values.MAIL_FROM,
    },
  };
};

/** The levels a logger prints for the chosen one: it and every more severe level. */
export const logLevelsFor = (level: AppLogLevel): AppLogLevel[] => LOG_LEVELS.slice(0, LOG_LEVELS.indexOf(level) + 1);
