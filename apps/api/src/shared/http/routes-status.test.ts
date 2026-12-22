////////////////////////////////////////////////////////////////////////////////??PACKAGES
import { RequestMethod } from '@nestjs/common';
import { HTTP_CODE_METADATA, METHOD_METADATA, PATH_METADATA } from '@nestjs/common/constants';
import { ROUTES, type ApiRoute, type RouteName } from '@pdf-editor/contracts';
////////////////////////////////////////////////////////////////////////////??PRESENTATION
import { DownloadsController } from '../../modules/downloads/presentation/downloads.controller';
import { AccountsController } from '../../modules/identity/presentation/accounts.controller';
import { HealthController } from '../../modules/platform/presentation/health.controller';
////////////////////////////////////////////////////////////////////////////////////////??

/**
 * Each route's status in the route table is the one its handler answers, so the contract document tells a caller the
 * truth. Nest answers 201 to a POST and 200 to anything else, unless `@HttpCode` says otherwise; the table says
 * `status: 201` where the answer is that, and nothing where it is 200. Read from the handlers' own metadata, so a new
 * POST without `@HttpCode(200)` fails here until the table says 201.
 */

const CONTROLLERS = [AccountsController, DownloadsController, HealthController];

const METHODS: Partial<Record<RequestMethod, ApiRoute['method']>> = {
  [RequestMethod.GET]: 'get',
  [RequestMethod.POST]: 'post',
};

type Handler = { route: string; status: number };

const join = (...parts: (string | undefined)[]): string =>
  parts
    .map(part => (part ?? '').replace(/^\/+|\/+$/g, ''))
    .filter(Boolean)
    .join('/');

/** What each handler mounts, as `method mountPath`, and the status it answers. */
const handlers = (): Handler[] =>
  CONTROLLERS.flatMap(controller => {
    const prefix = Reflect.getMetadata(PATH_METADATA, controller) as string | undefined;
    // Descriptors, not property reads: a getter on the prototype would run against no instance.
    return Object.entries(Object.getOwnPropertyDescriptors(controller.prototype)).flatMap(([key, descriptor]) => {
      const handler: unknown = descriptor.value;
      if (typeof handler !== 'function' || key === 'constructor') return [];
      const requestMethod = Reflect.getMetadata(METHOD_METADATA, handler) as RequestMethod | undefined;
      const method = requestMethod === undefined ? undefined : METHODS[requestMethod];
      if (!method) return [];
      const code = Reflect.getMetadata(HTTP_CODE_METADATA, handler) as number | undefined;
      return [{ route: `${method} ${join(prefix, Reflect.getMetadata(PATH_METADATA, handler) as string | undefined)}`, status: code ?? (method === 'post' ? 201 : 200) }];
    });
  });

const mountKey = (route: ApiRoute): string => `${route.method} ${join(route.path.replace(/^\/api\//, ''))}`;

describe("each route's status", () => {
  const found = handlers();

  it('finds a handler for every route with an answer to describe', () => {
    const missing = (Object.keys(ROUTES) as RouteName[]).filter(name => !found.some(handler => handler.route === mountKey(ROUTES[name])));
    expect(missing).toEqual([]);
  });

  it('is the status the handler answers', () => {
    const wrong = (Object.keys(ROUTES) as RouteName[]).flatMap(name => {
      const route: ApiRoute = ROUTES[name];
      const handler = found.find(candidate => candidate.route === mountKey(route));
      if (!handler) return [];
      const listed = route.status ?? 200;
      return handler.status === listed ? [] : [`${name}: the table says ${listed}, the handler answers ${handler.status}`];
    });
    expect(wrong).toEqual([]);
  });
});
