////////////////////////////////////////////////////////////////////////////////??PACKAGES
import { SESSION_COOKIE } from '@pdf-editor/contracts';
import type { FastifyReply } from 'fastify';
////////////////////////////////////////////////////////////////////////////////////?TYPES
import type { AppConfig } from '../../../config/app-config';
////////////////////////////////////////////////////////////////////////////////////////??

type SessionConfig = AppConfig['session'];

/**
 * httpOnly, so no script on the page can read it. `SameSite=Lax`, so another site can bring somebody here signed in and
 * can post nothing in their name; a link in an email is another site too. `Secure` everywhere but on a laptop.
 */
const options = ({ isSecure }: SessionConfig) => ({ httpOnly: true, secure: isSecure, sameSite: 'lax', path: '/' }) as const;

export const setSessionCookie = (reply: FastifyReply, token: string, config: SessionConfig): void => {
  void reply.setCookie(SESSION_COOKIE, token, { ...options(config), maxAge: config.ttlDays * 24 * 60 * 60 });
};

export const clearSessionCookie = (reply: FastifyReply, config: SessionConfig): void => {
  void reply.clearCookie(SESSION_COOKIE, options(config));
};
