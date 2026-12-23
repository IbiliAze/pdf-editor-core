////////////////////////////////////////////////////////////////////////////////??PACKAGES
import type { z } from 'zod';
//////////////////////////////////////////////////////////////////////////////////?SCHEMAS
import {
  DOMAIN_ERROR_STATUS, DOWNLOADS_LISTED, EIGHTMILE_HOME, EMAIL_CAMPAIGNS, EMAIL_LINK_PATHS, ERROR_REASONS, PLACEMENTS, REPORT_URL, ROUTES, SESSION_COOKIE, TASKS, TASK_PATHS, eightmileEmailUrl, eightmileUrl,
  isErrorReason, isTask, zDeleteAccount, zDownloadListQuery, zErrorBody, zRecordDownload, zResendVerification, zResetPassword, zSignIn, zSignUp, zTimestamp, zVerifyEmail, type ApiRoute,
} from './index';
////////////////////////////////////////////////////////////////////////////////////////??

const accepts = (schema: z.ZodType, value: unknown): boolean => schema.safeParse(value).success;
const messagesOf = (schema: z.ZodType, value: unknown): string[] => schema.safeParse(value).error?.issues.map(issue => issue.message) ?? [];
const routes = Object.entries(ROUTES as Record<string, ApiRoute>);

/** The schemas are the API's request contract and the forms' validation at once, so a slip here changes both. */
describe('an account', () => {
  it('has its email in one spelling, so that nobody has two', () => {
    expect(zSignIn.parse({ email: '  Ada@Example.COM ', password: 'x' }).email).toBe('ada@example.com');
    expect(messagesOf(zSignIn, { email: 'ada', password: 'x' })).toEqual(['Enter a valid email address']);
    expect(accepts(zSignIn, { email: `${'a'.repeat(250)}@b.co`, password: 'x' })).toBe(false);
  });

  it('asks 8 characters to 72 bytes of a new password', () => {
    const account = { email: 'ada@example.com', password: 'x'.repeat(8) };
    expect(accepts(zSignUp, account)).toBe(true);
    expect(messagesOf(zSignUp, { ...account, password: 'x'.repeat(7) })).toEqual(['Use at least 8 characters']);
    expect(accepts(zSignUp, { ...account, password: 'x'.repeat(72) })).toBe(true);
    // bcrypt reads 72 bytes and forgets the rest, so a longer one would be guessed by its beginning.
    expect(messagesOf(zSignUp, { ...account, password: 'x'.repeat(73) })).toHaveLength(1);
    expect(accepts(zResetPassword, { token: 'x'.repeat(43), password: 'é'.repeat(37) })).toBe(false);
    expect(accepts(zResetPassword, { token: 'x'.repeat(43), password: '🔑€é'.repeat(8) })).toBe(true);
  });

  it('still takes a password that 0.x took, to sign in or to delete the account', () => {
    expect(accepts(zSignIn, { email: 'ada@example.com', password: 'x'.repeat(200) })).toBe(true);
    expect(accepts(zDeleteAccount, { password: 'x'.repeat(200) })).toBe(true);
    expect(messagesOf(zDeleteAccount, { password: '' })).toEqual(['Enter your password']);
    expect(messagesOf(zDeleteAccount, {})).toEqual(['Enter your password']);
  });

  it('says where it came from in one line, whatever the browser sent', () => {
    const source = (value: string) => zSignUp.parse({ email: 'ada@example.com', password: 'x'.repeat(8), source: value }).source;
    expect(source('google\u0000/cpc\n')).toBe('google /cpc');
    expect(accepts(zSignUp, { email: 'ada@example.com', password: 'x'.repeat(8), source: 'x'.repeat(301) })).toBe(false);
  });

  it('may ask for its link again by its address, or by its session alone', () => {
    expect(zResendVerification.parse({})).toEqual({});
    expect(zResendVerification.parse({ email: 'Ada@Example.com' })).toEqual({ email: 'ada@example.com' });
    expect(accepts(zVerifyEmail, { token: 'short' })).toBe(false);
  });
});

describe('a download', () => {
  it('is a name, a number of pages and a size, and nothing else at all', () => {
    // The rule that outranks everything: nothing of a document reaches the server. A new field here is a decision.
    expect(Object.keys(zRecordDownload.shape)).toEqual(['filename', 'pageCount', 'byteSize']);
    expect(zRecordDownload.parse({ filename: 'invoice.pdf' })).toEqual({ filename: 'invoice.pdf', pageCount: 0, byteSize: 0 });
    expect(accepts(zRecordDownload, { filename: 'invoice.pdf', text: 'Dear' })).toBe(false);
  });

  it('keeps its name to one line of 300 characters', () => {
    expect(zRecordDownload.parse({ filename: 'a\u0000b\n.pdf' }).filename).toBe('a b .pdf');
    expect(messagesOf(zRecordDownload, { filename: ' \n ' })).toEqual(['Name the file']);
    expect(accepts(zRecordDownload, { filename: 'x'.repeat(301) })).toBe(false);
    expect(accepts(zRecordDownload, { filename: 'x', pageCount: 100_001 })).toBe(false);
    // Numbers as numbers: every editor there has been sends them so.
    for (const count of [null, true, '7', ['7'], 1.5, -1]) for (const field of ['pageCount', 'byteSize']) expect(accepts(zRecordDownload, { filename: 'x', [field]: count })).toBe(false);
    expect(accepts(zRecordDownload, { filename: 'x', byteSize: -1 })).toBe(false);
  });

  it.each([
    [undefined, DOWNLOADS_LISTED], ['junk', DOWNLOADS_LISTED], ['Infinity', DOWNLOADS_LISTED], ['5', 5], ['7.9', 7], ['0', 1], ['-3', 1], ['1000', 200],
  ])('is listed with a limit of %j as %i rows', (limit, rows) => {
    expect(zDownloadListQuery.parse(limit === undefined ? {} : { limit })).toEqual({ limit: rows });
  });
});

describe('every request', () => {
  it('refuses a field it does not know, so a misspelt one is an error and not one that silently does nothing', () => {
    const loose = routes
      .flatMap(([name, route]) => [route.body, route.query].filter(schema => schema !== undefined).map(schema => ({ name, schema })))
      .filter(({ schema }) => !(schema.safeParse({ marketingOptin: true }).error?.issues ?? []).some(issue => issue.code === 'unrecognized_keys'))
      .map(({ name }) => name);
    expect(loose).toEqual([]);
  });
});

describe('errors', () => {
  it('has a status for each kind and tells a reason from any other text', () => {
    expect(DOMAIN_ERROR_STATUS).toEqual({ Validation: 400, Unauthorized: 401, Forbidden: 403, TooManyRequests: 429, Internal: 500, Unavailable: 503 });
    expect(new Set(ERROR_REASONS).size).toBe(ERROR_REASONS.length);
    expect(isErrorReason('bad_token')).toBe(true);
    expect(isErrorReason('Bad Request')).toBe(false);
    expect(isErrorReason(undefined)).toBe(false);
  });

  it('keeps the reasons that an editor opened before 1.0.0 reads', () => {
    expect(ERROR_REASONS.slice(0, 6)).toEqual(['invalid', 'unauthenticated', 'unverified', 'bad_credentials', 'bad_token', 'forbidden_origin']);
  });

  it('lets a refusal carry more than its message', () => {
    expect(zErrorBody.parse({ message: 'Wait.', error: 'rate_limited', retryAfterSeconds: 60 })).toEqual({ message: 'Wait.', error: 'rate_limited', retryAfterSeconds: 60 });
  });
});

describe('the route table', () => {
  it('keeps the paths of 0.x', () => {
    expect(routes.map(([, route]) => `${route.method} ${route.path}`)).toEqual([
      'get /api/health', 'post /api/auth/signup', 'post /api/auth/login', 'post /api/auth/logout', 'get /api/auth/me', 'post /api/auth/preferences', 'post /api/auth/verify',
      'post /api/auth/resend-verification', 'post /api/auth/forgot-password', 'post /api/auth/reset-password', 'post /api/auth/delete-account', 'post /api/downloads', 'get /api/downloads',
    ]);
  });

  it('opens these routes to anyone, and no other', () => {
    expect(routes.filter(([, route]) => route.auth === 'public').map(([name]) => name)).toEqual(['health', 'signUp', 'signIn', 'signOut', 'verifyEmail', 'resendVerification', 'forgotPassword', 'resetPassword']);
    expect(routes.filter(([, route]) => route.auth === 'confirmed').map(([name]) => name)).toEqual(['recordDownload']);
  });

  it('limits every route that takes a body', () => {
    expect(routes.filter(([, route]) => route.body && !route.limit).map(([name]) => name)).toEqual([]);
    expect(routes.flatMap(([name, { limit }]) => (limit ? [`${name} ${limit.max}/${limit.minutes}`] : []))).toEqual([
      'signUp 5/60', 'signIn 10/15', 'putPreferences 20/60', 'verifyEmail 20/60', 'resendVerification 3/60', 'forgotPassword 3/60', 'resetPassword 10/60', 'deleteAccount 5/60', 'recordDownload 120/60',
    ]);
  });
});

describe('the words other things quote', () => {
  it('are these', () => {
    expect(SESSION_COOKIE).toBe('em_session');
    expect(EMAIL_LINK_PATHS).toEqual({ verify: '/app/verify', reset: '/app/reset' });
    expect(accepts(zTimestamp, '2026-12-22 09:30:00')).toBe(true);
    expect(accepts(zTimestamp, '2026-12-22T09:30:00Z')).toBe(false);
  });

  it('give every task a page of its own', () => {
    expect(Object.keys(TASK_PATHS)).toEqual([...TASKS]);
    expect(new Set(Object.values(TASK_PATHS)).size).toBe(TASKS.length);
    expect([isTask('redact'), isTask('constructor'), isTask(undefined)]).toEqual([true, false, false]);
  });

  it('leads whoever has a problem or an idea to the form, and tells GitHub nothing about them or their document', () => {
    expect(REPORT_URL).toBe('https://github.com/IbiliAze/pdf-editor-core/issues/new/choose');
    expect(new URL(REPORT_URL).search).toBe('');
  });

  it('tag every link to eightmile.co.uk with where it stood', () => {
    expect(eightmileUrl('help')).toBe('https://eightmile.co.uk/saas?utm_source=pdf-editor&utm_medium=app&utm_campaign=help');
    expect(eightmileUrl('brand', EIGHTMILE_HOME)).toBe('https://eightmile.co.uk?utm_source=pdf-editor&utm_medium=app&utm_campaign=brand');
    expect(eightmileEmailUrl('welcome')).toBe('https://eightmile.co.uk/saas?utm_source=pdf-editor&utm_medium=email&utm_campaign=welcome');
    const all = [...PLACEMENTS.map(placement => eightmileUrl(placement)), ...EMAIL_CAMPAIGNS.map(eightmileEmailUrl)];
    expect(new Set(all).size).toBe(all.length);
  });
});
