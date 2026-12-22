////////////////////////////////////////////////////////////////////////////////??PACKAGES
import { ROUTES, SESSION_COOKIE, type ApiRoute, type RouteName } from '@pdf-editor/contracts';
import { randomBytes } from 'node:crypto';
//////////////////////////////////////////////////////////////////////////////////?SUPPORT
import type { TestApp } from './app';
////////////////////////////////////////////////////////////////////////////////////////??

/** Made for each run, so that no fixture looks like a real password. */
export const PASSWORD = `pw-${randomBytes(12).toString('hex')}`;

export interface Answer<T = Record<string, unknown>> {
  readonly status: number;
  readonly body: T;
  readonly headers: Readonly<Record<string, unknown>>;
  /** The session cookie it set, as `name=value`; empty when it set one with no value, which ends the session. */
  readonly cookie: string | undefined;
}

export interface CallOptions {
  readonly query?: Record<string, string | number>;
  readonly body?: object;
  readonly headers?: Record<string, string>;
}

let visitors = 0;
/** An address nobody else has, so that one test's requests never count against another's limit. */
export const someAddress = (): string => {
  visitors += 1;
  return `198.51.${Math.floor(visitors / 250) % 250}.${(visitors % 250) + 1}`;
};

/**
 * Calls a route by its name in the route table, as whoever the headers say, from an address of its own unless they give
 * one. What it answers must fit the route's schema.
 */
export const call = async <T = Record<string, unknown>>(t: TestApp, name: RouteName, { query, body, headers }: CallOptions = {}): Promise<Answer<T>> => {
  const route: ApiRoute = ROUTES[name];
  const search = query ? `?${new URLSearchParams(Object.entries(query).map(([key, value]) => [key, String(value)]))}` : '';
  const answer = await t.app.inject({
    method: route.method.toUpperCase() as 'GET',
    url: `${route.path}${search}`,
    headers: { 'x-forwarded-for': someAddress(), ...headers },
    ...(body ? { payload: body } : {}),
  });
  if (answer.statusCode < 300) route.response.parse(answer.json());
  const cookie = answer.cookies.find(candidate => candidate.name === SESSION_COOKIE);
  return { status: answer.statusCode, body: answer.json<T>(), headers: answer.headers, cookie: cookie && (cookie.value ? `${cookie.name}=${cookie.value}` : '') };
};

export interface Person {
  readonly email: string;
  readonly cookie: string;
  /** Calls a route as this person. */
  as<T = Record<string, unknown>>(name: RouteName, options?: CallOptions): Promise<Answer<T>>;
}

export const personWith = (t: TestApp, email: string, cookie: string): Person => ({
  email,
  cookie,
  as: (name, options = {}) => call(t, name, { ...options, headers: { cookie, ...options.headers } }),
});

/** The token of the link in the last email somebody got. */
export const lastToken = (t: TestApp, email: string): string => {
  const text = t.mailer.to(email).at(-1)?.text ?? '';
  const token = /[?&]token=([\w-]+)/.exec(text)?.[1];
  if (!token) throw new Error(`the last email to ${email} has no link: ${text}`);
  return token;
};

/** Asks for an account, and waits for its email. Nobody is signed in yet. */
export const askForAccount = async (t: TestApp, email: string, extra: object = {}): Promise<Answer> => {
  const answer = await call(t, 'signUp', { body: { email, password: PASSWORD, ...extra } });
  await t.settled();
  return answer;
};

/** Signs up and opens the link, as everybody does. */
export const signUp = async (t: TestApp, email: string, extra: object = {}): Promise<Person> => {
  await askForAccount(t, email, extra);
  const answer = await call(t, 'verifyEmail', { body: { token: lastToken(t, email) } });
  if (answer.status !== 200) throw new Error(`signing ${email} up answered ${answer.status}: ${JSON.stringify(answer.body)}`);
  await t.settled();
  return personWith(t, email, answer.cookie!);
};
