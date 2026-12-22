////////////////////////////////////////////////////////////////////////////////??PACKAGES
import type { ExecutionContext } from '@nestjs/common';
import { ROUTE_ARGS_METADATA } from '@nestjs/common/constants';
import { SESSION_COOKIE } from '@pdf-editor/contracts';
////////////////////////////////////////////////////////////////////////////??PRESENTATION
import { CurrentAccount } from './authenticated';
import { routeOf } from './route-table';
import { SessionGuard } from './session.guard';
////////////////////////////////////////////////////////////////////////////////?USE-CASES
import type { Sessions } from '../application/services/sessions';
////////////////////////////////////////////////////////////////////////////////////////??

/** The faults `routes.e2e.test.ts` cannot cause, because the route table and the controllers agree: a wiring mistake. */

const contextOf = (request: object): ExecutionContext => ({ switchToHttp: () => ({ getRequest: () => request }) }) as unknown as ExecutionContext;

type Factory = (data: unknown, context: ExecutionContext) => unknown;
const factoryOf = (decorator: () => ParameterDecorator): Factory => {
  class Probe {
    handler(): void {}
  }
  decorator()(Probe.prototype, 'handler', 0);
  const [entry] = Object.values(Reflect.getMetadata(ROUTE_ARGS_METADATA, Probe, 'handler') as Record<string, { factory: Factory }>);
  return entry!.factory;
};

const account = { scope: { userId: '01900000-0000-7000-8000-000000000001' }, email: 'ada@example.test', verifiedAt: new Date(0), createdAt: new Date(0) };

describe('a route that forgot its guard', () => {
  it('answers 401, and does not run for nobody', () => {
    expect(() => factoryOf(CurrentAccount)(undefined, contextOf({}))).toThrow(expect.objectContaining({ reason: 'unauthenticated' }));
  });

  it('is handed who the guard found', () => {
    expect(factoryOf(CurrentAccount)(undefined, contextOf({ account }))).toBe(account);
  });
});

describe('SessionGuard', () => {
  const read = vi.fn();
  const guard = new SessionGuard({ read } as unknown as Sessions);

  it.each([['no such template', '/api/not-in-the-table'], ['no template at all', undefined], ['a public route', '/api/health']])('refuses as a fault, to a good session too: %s', async (_label, url) => {
    read.mockResolvedValue(account);
    const asked = { method: 'GET', cookies: { [SESSION_COOKIE]: 'token' }, routeOptions: { url } };
    await expect(guard.canActivate(contextOf(asked))).rejects.toMatchObject({ reason: 'internal' });
    expect(asked).not.toHaveProperty('account');
  });
});

it('finds a route by what Fastify matched, a HEAD as its GET, and nothing it does not list', () => {
  expect(routeOf('GET', '/api/auth/me')?.name).toBe('getAccount');
  expect(routeOf('head', '/api/auth/me')?.name).toBe('getAccount');
  expect(routeOf('DELETE', '/api/auth/me')).toBeUndefined();
});
