////////////////////////////////////////////////////////////////////////////////??PACKAGES
import type { BaseQueryFn } from '@reduxjs/toolkit/query/react';
import { isErrorReason, type ApiRoute, type ErrorReason } from '@pdf-editor/contracts';
////////////////////////////////////////////////////////////////////////////////////////??

/** What every endpoint asks for: a route from `ROUTES`. */
export interface ApiRequest {
  url: string;
  method: 'GET' | 'POST';
  /** Sent as JSON. */
  body?: unknown;
}

/** Every failure, as a component sees it. */
export interface ApiError {
  /** The HTTP status, or 0 when the server could not be reached. */
  status: number;
  /** The stable reason to branch on, when the API gave one. */
  reason: ErrorReason | null;
  /** A sentence for a person, as the API wrote it. */
  message: string;
}

/** The request for a route in the table: its method and path come from there, never from a component. */
export const request = (route: ApiRoute, body?: unknown): ApiRequest => ({ url: route.path, method: route.method === 'get' ? 'GET' : 'POST', body });

/** Narrows whatever a hook's `error` holds to an `ApiError`, or null for an error that never reached the API. */
export const apiError = (error: unknown): ApiError | null =>
  typeof error === 'object' && error !== null && 'status' in error && typeof error.status === 'number' && 'message' in error ? (error as ApiError) : null;

/** What a call that never reached the server comes back as. */
export const UNREACHABLE: ApiError = { status: 0, reason: null, message: 'The server cannot be reached. Check the connection and try again.' };

const parseJson = (text: string): unknown => {
  try {
    return JSON.parse(text);
  } catch {
    return undefined;
  }
};

/** A refusal's answer as an `ApiError`: the reason and sentence the API gave, or a plain one when it gave none. */
export const failureOf = (status: number, text: string): ApiError => {
  const { error, message } = (parseJson(text) ?? {}) as { error?: unknown; message?: unknown };
  const plain = status === 429 ? 'Too many attempts. Wait a few minutes and try again.' : 'Something went wrong. Try again in a moment.';
  return { status, reason: isErrorReason(error) ? error : null, message: typeof message === 'string' ? message : plain };
};

/**
 * `fetch` to this origin, with the session cookie, which no script can read. Not RTK's `fetchBaseQuery`, which builds a
 * `Request` from the relative address and so runs only in a browser.
 */
export const baseQuery: BaseQueryFn<ApiRequest, unknown, ApiError> = async ({ url, method, body }, { signal }) => {
  const isJson = body !== undefined;
  try {
    const res = await fetch(url, {
      method,
      credentials: 'same-origin',
      headers: isJson ? { accept: 'application/json', 'content-type': 'application/json' } : { accept: 'application/json' },
      body: isJson ? JSON.stringify(body) : undefined,
      signal,
    });
    const text = await res.text();
    return res.ok ? { data: parseJson(text) ?? {} } : { error: failureOf(res.status, text) };
  } catch {
    return { error: UNREACHABLE };
  }
};
