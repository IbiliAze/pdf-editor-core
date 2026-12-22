////////////////////////////////////////////////////////////////////////////////??PACKAGES
import { SESSION_COOKIE } from '@pdf-editor/contracts';
////////////////////////////////////////////////////////////////////////////////////////??

export const REDACTED = '[redacted]';

interface Rule {
  pattern: RegExp;
  replace: (match: string, ...groups: string[]) => string;
}

/**
 * What the logs never print: the session cookie, the token of a link in an email, a password in an address, a bearer
 * header, somebody's email address, and the bound values drizzle appends to a failed query (`params: …`). None is logged
 * on purpose; this is the net under that rule, for an error that carries one by accident, as a mail server's refusal
 * carries the address it refused. The passwords go before the email addresses, which would take their `@` for one.
 */
const RULES: readonly Rule[] = [
  { pattern: new RegExp(`(${SESSION_COOKIE}=)[^;\\s]+`, 'g'), replace: (_match, name) => `${name}${REDACTED}` },
  { pattern: /(\bparams: ).*/g, replace: (_match, label) => `${label}${REDACTED}` },
  { pattern: /([?&]token=)[^&\s"'<]+/gi, replace: (_match, label) => `${label}${REDACTED}` },
  { pattern: /(\b(?:postgres(?:ql)?|mysql|smtps?):\/\/[^:/\s]+:)[^@\s]+(?=@)/gi, replace: (_match, user) => `${user}${REDACTED}` },
  { pattern: /(\bBearer\s+)[A-Za-z0-9._~+/=-]{16,}/gi, replace: (_match, scheme) => `${scheme}${REDACTED}` },
  { pattern: /[\w.+'-]+@(?:[a-z0-9-]+\.)+[a-z]{2,}/gi, replace: () => REDACTED },
];

/** The text with every secret-shaped part replaced by `[redacted]`. */
export const redact = (text: string): string => RULES.reduce((result, rule) => result.replace(rule.pattern, rule.replace), text);

/**
 * A failed query's text without its bound values. Drizzle writes them into the message after `params: `, and a value
 * may span lines (a name may hold one), so no pattern can be sure where they end: they are dropped whole.
 */
const withoutParams = (error: Error, text: string): string => {
  if (!('params' in error)) return text;
  const at = text.indexOf(error.message);
  const frames = at < 0 ? '' : text.slice(at + error.message.length);
  const query = 'query' in error && typeof error.query === 'string' ? error.query : '';
  return `${text.slice(0, Math.max(0, at))}Failed query: ${query}\nparams: ${REDACTED}${frames}`;
};

/** An error as one log text: its stack (or message), with a failed query's values dropped and every secret redacted. */
export const faultTrace = (error: unknown): string =>
  error instanceof Error ? redact(withoutParams(error, error.stack ?? error.message)) : redact(String(error));

/** A log argument made safe: strings and errors are redacted, anything else passes through. */
export const redactValue = (value: unknown): unknown => {
  if (typeof value === 'string') return redact(value);
  if (value instanceof Error) {
    const copy = new Error(redact(withoutParams(value, value.message)));
    copy.name = value.name;
    copy.stack = value.stack === undefined ? undefined : faultTrace(value);
    return copy;
  }
  return value;
};
