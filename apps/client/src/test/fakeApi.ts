////////////////////////////////////////////////////////////////////////////////??PACKAGES
import { ROUTES, type ApiRoute, type ErrorReason, type RouteName } from '@pdf-editor/contracts';
import { vi } from 'vitest';
////////////////////////////////////////////////////////////////////////////////////////??

export interface FakeRequest {
  name: RouteName;
  method: string;
  path: string;
  params: Record<string, string>;
  query: URLSearchParams;
  headers: Record<string, string>;
  /** What was sent: JSON read back, or the `FormData` itself. */
  body: unknown;
}

export interface FakeAnswer {
  status?: number;
  body?: unknown;
  /** A file's bytes, sent as they are in place of a JSON body. */
  file?: Blob;
  /** Headers besides the content type, such as a download's `content-disposition`. */
  headers?: Record<string, string>;
}

type Handler = (request: FakeRequest) => FakeAnswer | Promise<FakeAnswer>;

const PATTERNS = (Object.keys(ROUTES) as RouteName[])
  .map(name => {
    const route = ROUTES[name];
    const keys: string[] = [];
    const source = route.path.replace(/:([A-Za-z]+)/g, (_match, key: string) => {
      keys.push(key);
      return '([^/]+)';
    });
    return { name, method: route.method, regex: new RegExp(`^${source}$`), keys };
  })
  // As Fastify does, a path with fewer `:params` wins.
  .sort((a, b) => a.keys.length - b.keys.length);

const match = (method: string, path: string): { name: RouteName; params: Record<string, string> } | null => {
  for (const pattern of PATTERNS) {
    if (pattern.method !== method) continue;
    const found = pattern.regex.exec(path);
    if (found) return { name: pattern.name, params: Object.fromEntries(pattern.keys.map((key, index) => [key, decodeURIComponent(found[index + 1] ?? '')])) };
  }
  return null;
};

/** Node's `Response` cannot read jsdom's `Blob`, which hands out its bytes in this one way. */
const bytesOf = (file: Blob): Promise<ArrayBuffer> =>
  new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result as ArrayBuffer);
    reader.onerror = () => reject(reader.error);
    reader.readAsArrayBuffer(file);
  });

const respond = async (status: number, { body, file, headers }: Pick<FakeAnswer, 'body' | 'file' | 'headers'>): Promise<Response> =>
  file
    ? new Response(await bytesOf(file), { status, headers: { 'content-type': file.type, ...headers } })
    : new Response(JSON.stringify(body ?? {}), { status, headers: { 'content-type': 'application/json', ...headers } });

/**
 * A stand-in for the API behind `fetch`, matched against the route table, so a test names a route and its answer and a
 * component that calls a path the table does not know fails loudly. A route the test gave no answer for is a 501.
 * `install()` puts it in place of the global `fetch`; `setup.ts` puts the real one back after every test.
 */
export const createFakeApi = () => {
  const handlers = new Map<RouteName, Handler>();
  const requests: FakeRequest[] = [];

  const fetchImpl = async (input: RequestInfo | URL, init: RequestInit = {}): Promise<Response> => {
    const url = new URL(String(input), 'http://pdf-editor.test');
    const method = (init.method ?? 'GET').toLowerCase();
    const found = match(method, url.pathname);
    if (!found) return respond(404, { body: { message: `No route in ROUTES for ${method.toUpperCase()} ${url.pathname}` } });
    const request: FakeRequest = {
      name: found.name,
      method,
      path: url.pathname,
      params: found.params,
      query: url.searchParams,
      headers: Object.fromEntries(new Headers(init.headers).entries()),
      body: typeof init.body === 'string' ? JSON.parse(init.body) : (init.body ?? undefined),
    };
    requests.push(request);
    const handler = handlers.get(found.name);
    if (!handler) return respond(501, { body: { message: `The test gave no answer for ${found.name}` } });
    const route: ApiRoute = ROUTES[found.name];
    const { status = route.status ?? 200, ...answer } = await handler(request);
    return respond(status, answer);
  };

  const fake = {
    fetch: vi.fn(fetchImpl),
    /** The answer for a route: a fixed one, or a function of the request. Without a status it is the route's own. */
    on(name: RouteName, answer: FakeAnswer | Handler) {
      handlers.set(name, typeof answer === 'function' ? answer : () => answer);
      return fake;
    },
    /** What the components asked for, in order; one route's requests when named. */
    requests(name?: RouteName): FakeRequest[] {
      return requests.filter(request => !name || request.name === name);
    },
    install() {
      vi.stubGlobal('fetch', fake.fetch);
      return fake;
    },
  };
  return fake;
};

export type FakeApi = ReturnType<typeof createFakeApi>;

/** An error answer in the API's shape. */
export const refusal = (status: number, error: ErrorReason, message: string, extra: Record<string, unknown> = {}): FakeAnswer => ({
  status,
  body: { message, error, ...extra },
});
