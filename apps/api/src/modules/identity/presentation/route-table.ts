////////////////////////////////////////////////////////////////////////////////??PACKAGES
import { ROUTES, type ApiRoute } from '@pdf-editor/contracts';
////////////////////////////////////////////////////////////////////////////////////////??

/** Fastify answers HEAD on every GET route, and the table lists only the GET. */
const keyOf = (method: string, template: string): string => `${method.toUpperCase() === 'HEAD' ? 'GET' : method.toUpperCase()} ${template}`;

/** The route table, by what a request is matched on. */
const TABLE: ReadonlyMap<string, { readonly name: string; readonly route: ApiRoute }> = new Map(
  Object.entries<ApiRoute>(ROUTES).map(([name, route]) => [keyOf(route.method, route.path), { name, route }]),
);

/**
 * The route a request reached: `method` as the request has it, and `template` as Fastify matched it, never the path the
 * caller sent. Undefined for anything the table does not list.
 */
export const routeOf = (method: string, template: string | undefined): { readonly name: string; readonly route: ApiRoute } | undefined =>
  template === undefined ? undefined : TABLE.get(keyOf(method, template));
