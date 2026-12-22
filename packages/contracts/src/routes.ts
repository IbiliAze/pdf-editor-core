////////////////////////////////////////////////////////////////////////////////??PACKAGES
import type { z } from 'zod';
//////////////////////////////////////////////////////////////////////////////////?SCHEMAS
import { zAccountBody, zDeleteAccount, zForgotPassword, zPutPreferences, zResendVerification, zResendVerificationBody, zResetPassword, zSignIn, zSignUp, zSignedInBody, zVerifyEmail } from './accounts';
import { zHealthBody, zOkBody } from './common';
import { zDownloadListBody, zDownloadListQuery, zRecordDownload } from './downloads';
////////////////////////////////////////////////////////////////////////////////////////??

/** Who may call a route: anyone, a signed-in account, or one that has confirmed its email address as well. */
export type RouteAuth = 'public' | 'session' | 'confirmed';

/** How often one address may call a route: `max` times in any `minutes`. */
export interface RouteLimit {
  max: number;
  minutes: number;
}

export interface ApiRoute {
  method: 'get' | 'post';
  /** The path a client calls, `/api` prefix included. */
  path: string;
  auth: RouteAuth;
  /** The schemas the controller's pipes parse with: the same values, not copies. */
  body?: z.ZodType;
  query?: z.ZodType;
  /** What a 2xx answer carries. The e2e suites parse every answer they provoke with it. */
  response: z.ZodType;
  /** The status of that answer, when it is not 200. */
  status?: 201;
  limit?: RouteLimit;
}

const HOUR = 60;

/**
 * Every route the API mounts. `routes.e2e.test.ts` fails when a route here is not mounted, or a mounted one is not here.
 *
 * The paths and the shapes are 0.x's: an editor that was open before a release, with unsaved work in it, goes on
 * working after it.
 */
export const ROUTES = {
  health: { method: 'get', path: '/api/health', auth: 'public', response: zHealthBody },

  /** The same answer whether or not the address has an account, and no cookie: the emailed link signs its owner in. */
  signUp: { method: 'post', path: '/api/auth/signup', auth: 'public', body: zSignUp, response: zOkBody, status: 201, limit: { max: 5, minutes: HOUR } },
  /** Sets the session cookie. */
  signIn: { method: 'post', path: '/api/auth/login', auth: 'public', body: zSignIn, response: zSignedInBody, limit: { max: 10, minutes: 15 } },
  /** Public, because signing out twice is not a mistake. */
  signOut: { method: 'post', path: '/api/auth/logout', auth: 'public', response: zOkBody },
  getAccount: { method: 'get', path: '/api/auth/me', auth: 'session', response: zAccountBody },
  putPreferences: { method: 'post', path: '/api/auth/preferences', auth: 'session', body: zPutPreferences, response: zSignedInBody, limit: { max: 20, minutes: HOUR } },
  /** Sets the session cookie: following the link in another tab or on another device finishes the job there. */
  verifyEmail: { method: 'post', path: '/api/auth/verify', auth: 'public', body: zVerifyEmail, response: zSignedInBody, limit: { max: 20, minutes: HOUR } },
  resendVerification: { method: 'post', path: '/api/auth/resend-verification', auth: 'public', body: zResendVerification, response: zResendVerificationBody, limit: { max: 3, minutes: HOUR } },
  forgotPassword: { method: 'post', path: '/api/auth/forgot-password', auth: 'public', body: zForgotPassword, response: zOkBody, limit: { max: 3, minutes: HOUR } },
  /** Sets the session cookie, and every other session of the account ends. */
  resetPassword: { method: 'post', path: '/api/auth/reset-password', auth: 'public', body: zResetPassword, response: zSignedInBody, limit: { max: 10, minutes: HOUR } },
  deleteAccount: { method: 'post', path: '/api/auth/delete-account', auth: 'session', body: zDeleteAccount, response: zOkBody, limit: { max: 5, minutes: HOUR } },

  recordDownload: { method: 'post', path: '/api/downloads', auth: 'confirmed', body: zRecordDownload, response: zOkBody, status: 201, limit: { max: 120, minutes: HOUR } },
  listDownloads: { method: 'get', path: '/api/downloads', auth: 'session', query: zDownloadListQuery, response: zDownloadListBody },
} as const satisfies Record<string, ApiRoute>;

export type RouteName = keyof typeof ROUTES;

/** What a route answers, for the client's endpoints and the tests. */
export type ResponseOf<N extends RouteName> = z.infer<(typeof ROUTES)[N]['response']>;

/** What a caller sends: the body schema's input side, so a default is optional. */
export type BodyOf<N extends RouteName> = (typeof ROUTES)[N] extends { body: infer S extends z.ZodType } ? z.input<S> : never;

export type QueryOf<N extends RouteName> = (typeof ROUTES)[N] extends { query: infer S extends z.ZodType } ? z.input<S> : never;
