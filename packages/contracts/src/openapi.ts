////////////////////////////////////////////////////////////////////////////////??PACKAGES
import { z } from 'zod';
////////////////////////////////////////////////////////////////////////////////////?TYPES
import type { ApiRoute, RouteAuth, RouteName } from './routes';
//////////////////////////////////////////////////////////////////////////////////?SCHEMAS
import * as accounts from './accounts';
import * as common from './common';
import * as downloads from './downloads';
import { ERROR_REASONS } from './errors';
import { ROUTES } from './routes';
import { SESSION_COOKIE } from './vocabulary';
////////////////////////////////////////////////////////////////////////////////////////??

/**
 * The contract document: OpenAPI 3.1, rendered from `ROUTES` and the named schemas, for the suites that cannot import
 * this package and for whoever wants to read the API in one place.
 *
 * - Every named schema export (`zAccountBody`) becomes `#/components/schemas/AccountBody`, matched by identity: where an
 *   answer holds a named schema, the document refers to it. Components are the output side, what an answer carries.
 * - A request body is written inline as its input side, so a default reads as optional. A query becomes parameters.
 * - Nothing here reads a controller: `routes.e2e.test.ts` holds `ROUTES` to what is mounted, and every e2e answer is
 *   parsed with its route's schema.
 *
 * Pure and deterministic: the same contracts give the same bytes, so a test can fail while the committed file is stale.
 */

type JsonSchema = Record<string, unknown>;

export interface OpenApiOptions {
  /** The release the document describes: the root package's version. */
  version: string;
}

/** The path of the committed document, from the repository's root. */
export const OPENAPI_DOCUMENT_PATH = 'docs/openapi.json';

const COMPONENT_PREFIX = '#/components/schemas/';

/** The modules whose named schemas are components. */
const SCHEMA_MODULES: readonly Record<string, unknown>[] = [accounts, common, downloads];

const isSchema = (value: unknown): value is z.ZodType => typeof value === 'object' && value !== null && '_zod' in value;

/** Every named schema, by its component name, in the order of the names. */
const namedSchemas = (): Map<string, z.ZodType> =>
  new Map(
    SCHEMA_MODULES.flatMap(module => Object.entries(module))
      .flatMap(([name, value]): [string, z.ZodType][] => (/^z[A-Z]/.test(name) && isSchema(value) ? [[name.slice(1), value]] : []))
      .sort(([a], [b]) => a.localeCompare(b)),
  );

/** A schema without the keys a standalone document carries, which a component inside OpenAPI must not. */
const bare = (schema: JsonSchema): JsonSchema => {
  const { $schema: _schema, $id: _id, ...rest } = schema;
  return rest;
};

const inputSchema = (schema: z.ZodType): JsonSchema => bare(z.toJSONSchema(schema, { target: 'draft-2020-12', io: 'input', unrepresentable: 'throw' }) as JsonSchema);

const components = (named: Map<string, z.ZodType>): Record<string, JsonSchema> => {
  const registry = z.registry<{ id: string }>();
  for (const [name, schema] of named) registry.add(schema, { id: name });
  const { schemas } = z.toJSONSchema(registry, { target: 'draft-2020-12', io: 'output', unrepresentable: 'throw', uri: id => `${COMPONENT_PREFIX}${id}` });
  const out: Record<string, JsonSchema> = {};
  for (const name of named.keys()) out[name] = bare(schemas[name] as JsonSchema);
  out.ErrorReason = { type: 'string', enum: [...ERROR_REASONS], description: 'The stable half of an error body: what a caller branches on.' };
  return Object.fromEntries(Object.entries(out).sort(([a], [b]) => a.localeCompare(b)));
};

/** A reference to the component a schema is, or the schema inline. */
const responseSchema = (schema: z.ZodType, names: Map<z.ZodType, string>): JsonSchema => {
  const name = names.get(schema);
  return name ? { $ref: `${COMPONENT_PREFIX}${name}` } : bare(z.toJSONSchema(schema, { target: 'draft-2020-12', io: 'output', unrepresentable: 'throw' }) as JsonSchema);
};

const queryParameters = (query: z.ZodType): JsonSchema[] => {
  const schema = inputSchema(query) as { properties?: Record<string, JsonSchema>; required?: string[] };
  return Object.entries(schema.properties ?? {}).map(([name, property]) => ({ name, in: 'query', required: (schema.required ?? []).includes(name), schema: property }));
};

const SECURITY: Record<RouteAuth, JsonSchema[]> = { public: [], session: [{ session: [] }], confirmed: [{ session: [] }] };

const operation = (name: RouteName, route: ApiRoute, names: Map<z.ZodType, string>): JsonSchema => {
  const parameters = route.query ? queryParameters(route.query) : [];
  const op: JsonSchema = { operationId: name, security: SECURITY[route.auth] };
  if (route.auth === 'confirmed') op.description = 'Only an account that has confirmed its email address may call it.';
  if (route.limit) op['x-rate-limit'] = route.limit;
  if (parameters.length > 0) op.parameters = parameters;
  if (route.body) {
    const schema = inputSchema(route.body) as { required?: string[] };
    op.requestBody = { required: (schema.required ?? []).length > 0, content: { 'application/json': { schema } } };
  }
  op.responses = {
    [String(route.status ?? 200)]: { description: 'Done.', content: { 'application/json': { schema: responseSchema(route.response, names) } } },
    default: { description: 'A failure: `{ message, error: <ErrorReason>, ... }`.', content: { 'application/json': { schema: { $ref: `${COMPONENT_PREFIX}ErrorBody` } } } },
  };
  return op;
};

/** The whole document, as `docs/openapi.json` holds it. */
export const buildOpenApi = ({ version }: OpenApiOptions): JsonSchema => {
  const named = namedSchemas();
  const names = new Map([...named].map(([name, schema]) => [schema, name] as const));
  const paths: Record<string, Record<string, JsonSchema>> = {};
  for (const [name, route] of Object.entries(ROUTES) as [RouteName, ApiRoute][]) paths[route.path] = { ...paths[route.path], [route.method]: operation(name, route, names) };
  return {
    openapi: '3.1.1',
    jsonSchemaDialect: 'https://json-schema.org/draft/2020-12/schema',
    info: { title: 'Eight Mile PDF API', version, description: 'Generated from @pdf-editor/contracts by `pnpm contracts:openapi`. Do not edit by hand.' },
    paths: Object.fromEntries(Object.entries(paths).sort(([a], [b]) => a.localeCompare(b))),
    components: {
      schemas: components(named),
      securitySchemes: { session: { type: 'apiKey', in: 'cookie', name: SESSION_COOKIE, description: 'A signed-in browser.' } },
    },
  };
};

/** The document as the committed file holds it: two-space JSON and a final newline. */
export const renderOpenApi = (options: OpenApiOptions): string => `${JSON.stringify(buildOpenApi(options), null, 2)}\n`;
