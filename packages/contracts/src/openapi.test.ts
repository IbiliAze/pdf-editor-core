////////////////////////////////////////////////////////////////////////////////??PACKAGES
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
//////////////////////////////////////////////////////////////////////////////////?SCHEMAS
import { OPENAPI_DOCUMENT_PATH, buildOpenApi, renderOpenApi } from './openapi';
import { ROUTES, type ApiRoute, type RouteName } from './routes';
////////////////////////////////////////////////////////////////////////////////////////??

const ROOT = join(__dirname, '..', '..', '..');
const VERSION = (JSON.parse(readFileSync(join(ROOT, 'package.json'), 'utf8')) as { version: string }).version;

type Operation = {
  operationId: string;
  security: object[];
  description?: string;
  'x-rate-limit'?: object;
  parameters?: { name: string; required: boolean }[];
  requestBody?: { required: boolean; content: Record<string, { schema: { required?: string[]; properties: Record<string, object> } }> };
  responses: Record<string, { content?: Record<string, { schema: { $ref?: string } }> }>;
};
type Doc = { paths: Record<string, Record<string, Operation>>; components: { schemas: Record<string, unknown> } };

const doc = buildOpenApi({ version: VERSION }) as unknown as Doc;
const operations = Object.entries(doc.paths).flatMap(([path, methods]) => Object.entries(methods).map(([method, op]) => ({ path, method, op })));

/** Every `$ref` anywhere under a value. */
const refsIn = (value: unknown): string[] => {
  if (Array.isArray(value)) return value.flatMap(refsIn);
  if (typeof value !== 'object' || value === null) return [];
  return Object.entries(value).flatMap(([key, inner]) => (key === '$ref' && typeof inner === 'string' ? [inner] : refsIn(inner)));
};

describe('the contract document', () => {
  it('is committed as generated: run `pnpm contracts:openapi` after changing a schema or a route', () => {
    expect(readFileSync(join(ROOT, OPENAPI_DOCUMENT_PATH), 'utf8')).toBe(renderOpenApi({ version: VERSION }));
  });

  it('describes every route in ROUTES once, under its name, method and path, with its own status and limit', () => {
    expect(operations.map(({ path, method, op }) => `${op.operationId} ${method} ${path}`).sort()).toEqual((Object.keys(ROUTES) as RouteName[]).map(name => `${name} ${ROUTES[name].method} ${ROUTES[name].path}`).sort());
    for (const { op } of operations) {
      const route: ApiRoute = ROUTES[op.operationId as RouteName];
      expect(Object.keys(op.responses).sort(), op.operationId).toEqual([String(route.status ?? 200), 'default']);
      expect(op['x-rate-limit'], op.operationId).toEqual(route.limit);
      expect(op.security, op.operationId).toEqual(route.auth === 'public' ? [] : [{ session: [] }]);
    }
  });

  it('names every answer, and resolves every reference to a component it holds', () => {
    for (const { op } of operations) for (const answer of Object.values(op.responses)) expect(answer.content?.['application/json']?.schema.$ref, op.operationId).toBeDefined();
    expect(refsIn(doc).filter(ref => !(ref.replace('#/components/schemas/', '') in doc.components.schemas))).toEqual([]);
  });

  it('says what may be left out: a default, and a body with nothing required in it', () => {
    expect(doc.paths['/api/downloads']?.post?.requestBody?.content['application/json']?.schema.required).toEqual(['filename']);
    expect(doc.paths['/api/auth/resend-verification']?.post?.requestBody?.required).toBe(false);
    expect(doc.paths['/api/downloads']?.get?.parameters).toEqual([expect.objectContaining({ name: 'limit', in: 'query', required: false })]);
  });
});
