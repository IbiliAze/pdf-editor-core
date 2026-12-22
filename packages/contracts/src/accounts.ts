////////////////////////////////////////////////////////////////////////////////??PACKAGES
import { z } from 'zod';
//////////////////////////////////////////////////////////////////////////////////?SCHEMAS
import { lineOf, zTimestamp } from './common';
import { EMAIL_MAX_CHARS, EMAIL_TOKEN_MAX_CHARS, EMAIL_TOKEN_MIN_CHARS, NEW_PASSWORD_MAX_BYTES, PASSWORD_MAX_CHARS, PASSWORD_MIN_CHARS, SIGNUP_SOURCE_MAX_CHARS } from './limits';
////////////////////////////////////////////////////////////////////////////////////////??

/** Trimmed and lower-cased before it is checked, so it is stored and compared in one spelling. */
export const zEmail = z.string('Enter your email address').trim().toLowerCase().max(EMAIL_MAX_CHARS, 'That email address is too long').pipe(z.email('Enter a valid email address'));

/** Counted by hand: neither Node's way nor the browser's belongs in this package. */
const utf8Bytes = (text: string): number =>
  Array.from(text, character => character.codePointAt(0)!).reduce((bytes, point) => bytes + (point < 0x80 ? 1 : point < 0x800 ? 2 : point < 0x10000 ? 3 : 4), 0);

const TOO_LONG = `Use at most ${NEW_PASSWORD_MAX_BYTES} characters, and fewer if some are accented or emoji`;
const zNewPassword = z
  .string('Choose a password')
  .min(PASSWORD_MIN_CHARS, `Use at least ${PASSWORD_MIN_CHARS} characters`)
  .max(NEW_PASSWORD_MAX_BYTES, { error: TOO_LONG, abort: true })
  .refine(password => utf8Bytes(password) <= NEW_PASSWORD_MAX_BYTES, TOO_LONG);

/** A password someone already has: any length up to the most one can be, so an old one is wrong and never malformed. */
const zPresentedPassword = z.string('Enter your password').min(1, 'Enter your password').max(PASSWORD_MAX_CHARS, 'That password is too long');

/** The token of a link in an email. */
const zEmailToken = z.string('That link is not complete').min(EMAIL_TOKEN_MIN_CHARS, 'That link is not complete').max(EMAIL_TOKEN_MAX_CHARS, 'That link is not one of ours');

export const zSignUp = z.strictObject({
  email: zEmail,
  password: zNewPassword,
  marketingOptIn: z.boolean().optional(),
  /** Where the visitor came from: the campaign in the address they arrived on. Never anything about a document. */
  source: lineOf(SIGNUP_SOURCE_MAX_CHARS).optional(),
});
export type SignUp = z.infer<typeof zSignUp>;

export const zSignIn = z.strictObject({ email: zEmail, password: zPresentedPassword });
export type SignIn = z.infer<typeof zSignIn>;

export const zPutPreferences = z.strictObject({ marketingOptIn: z.boolean('Say yes or no to news') });
export type PutPreferences = z.infer<typeof zPutPreferences>;

export const zVerifyEmail = z.strictObject({ token: zEmailToken });
export type VerifyEmail = z.infer<typeof zVerifyEmail>;

/** Somebody who is signed in need not say who they are. Anybody else gives the address they signed up with. */
export const zResendVerification = z.strictObject({ email: zEmail.optional() });
export type ResendVerification = z.infer<typeof zResendVerification>;

export const zForgotPassword = z.strictObject({ email: zEmail });
export type ForgotPassword = z.infer<typeof zForgotPassword>;

export const zResetPassword = z.strictObject({ token: zEmailToken, password: zNewPassword });
export type ResetPassword = z.infer<typeof zResetPassword>;

/** The password is asked for again though the session is good, so that a borrowed laptop cannot close an account. */
export const zDeleteAccount = z.strictObject({ password: zPresentedPassword });
export type DeleteAccount = z.infer<typeof zDeleteAccount>;

/** The signed-in account, as it sees itself. */
export const zAccount = z.object({ email: z.string(), verified: z.boolean(), createdAt: zTimestamp, marketingOptIn: z.boolean() });
export type Account = z.infer<typeof zAccount>;

export const zAccountBody = z.object({ user: zAccount });
export type AccountBody = z.infer<typeof zAccountBody>;

/** An answer that also set the session cookie, or changed the account. */
export const zSignedInBody = z.object({ ok: z.literal(true), user: zAccount });
export type SignedInBody = z.infer<typeof zSignedInBody>;

/** `alreadyVerified` is said only to the account itself, never to somebody who typed its address. */
export const zResendVerificationBody = z.object({ ok: z.literal(true), alreadyVerified: z.literal(true).optional() });
export type ResendVerificationBody = z.infer<typeof zResendVerificationBody>;
